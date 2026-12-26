package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.unit.IntRect
import app.brushflow.editor.ApplyImageTask
import app.brushflow.editor.CalculationsTask
import app.brushflow.editor.CropTask
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.FilterTask
import app.brushflow.editor.PanelTab
import app.brushflow.editor.Tool
import app.brushflow.editor.newFrame
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Where the painting features meet the picture editing ones: dropped colours, borrowed brushes, a reference to fill by. */
class BlendTest {
    init {
        loadEngine()
    }

    private val corner = Offset(122f, 86f)

    private fun editing(photo: Boolean = false, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        onStage(1280, 800, 1f, { BrushFlowTheme(false) { EditorScreen(e, EditorLinks({}, {}, {}, {}, {}, {}, {})) } }) {
            run(100)
            if (photo) e.open("/tmp/art/lake.png", "Lake at sunset").join() else e.create("Test", 600, 400)
            until("a picture") { e.picture != null && e.pages.shownFactor > 0 }
            run(300)
            play(e)
        }
    }

    private suspend fun Stage.settle(e: Editor) {
        run(200)
        e.run {}.join()
        run(200)
    }

    private fun Editor.on(x: Float, y: Float) = corner + view.toScreen(Offset(x, y))

    private fun Editor.seen(x: Int, y: Int): Color {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, x / 1024, y / 1024, 1024, IntRect(0, 0, 1024, 1024), out)
        val at = (y % 1024 * 1024 + x % 1024) * 4
        return Color(out[at].toInt() and 255, out[at + 1].toInt() and 255, out[at + 2].toInt() and 255)
    }

    private fun near(a: Color, b: Color) = abs(a.red - b.red) + abs(a.green - b.green) + abs(a.blue - b.blue) < .05f

    private fun Editor.box(id: String, x: Int, y: Int, w: Int, h: Int, colour: String) = command(id) {
        put("kind", "rectangle")
        putJsonArray("rect") { listOf(x, y, w, h).forEach { add(it) } }
        put("fill", colour)
    }

    /** The first colour in the bar below. */
    private val swatch = Offset(725f, 743f)

    @Test
    fun aColourDropsOnThePictureAShapeAndALayer() = editing { e ->
        val red = Color(0xFFCC2020)
        val blue = Color(0xFF2050CC)
        e.pickColour(red)
        run(200)
        drag(swatch, e.on(100f, 300f), lift = false)
        run(100)
        assertEquals("Fill here", e.drop.words)
        shot("drop-picture")
        touch(PointerEventType.Release, e.on(100f, 300f) to false)
        settle(e)
        assertTrue(near(red, e.seen(100, 300)), "${e.seen(100, 300)}")

        e.box("shape.create", 200, 100, 200, 100, "#ffffff")
        settle(e)
        e.pickColour(blue)
        run(200)
        drag(swatch, e.on(300f, 150f))
        settle(e)
        assertEquals("Shape", e.picture!!.active!!.kind)
        assertTrue(near(blue, e.seen(300, 150)) && near(red, e.seen(100, 300)), "${e.seen(300, 150)} ${e.seen(100, 300)} ${e.note}")

        // On the row of the lowest layer.
        val low = e.picture!!.layers.last()
        val row = e.drop.rows.getValue(low.id).center
        drag(swatch, row, lift = false)
        run(100)
        assertEquals("Fill ${low.name}", e.drop.words)
        shot("drop-layer")
        touch(PointerEventType.Release, row to false)
        settle(e)
        assertTrue(near(blue, e.seen(100, 300)), "${e.seen(100, 300)} ${e.note}")
        assertNull(e.drop.colour)
    }

    @Test
    fun aFingerSlidesInTheQuickRing() = editing { e ->
        val middle = Offset(522f, 393f)
        drag(middle, middle, ms = 700, lift = false)
        assertNotNull(e.ring)
        // To "New layer", down to the right.
        for (i in 1..10) { touch(PointerEventType.Move, middle + Offset(74f, 74f) * (i / 10f) to true); run(20) }
        shot("ring-slide")
        assertNotNull(e.spoke)
        touch(PointerEventType.Release, middle + Offset(74f, 74f) to false)
        until("a new layer") { e.picture!!.layers.size == 2 }
        assertNull(e.ring)
        assertNull(e.spoke)
    }

    @Test
    fun theReferenceSaysWhereAFillStops() = editing { e ->
        // Lines on one layer, colour on another.
        e.command("layer.new.layer")
        e.pick(Tool.Pencil)
        e.set { copy(size = 8f, opacity = 100f) }
        settle(e)
        drag(e.on(300f, 0f), e.on(300f, 399f))
        settle(e)
        val lines = e.picture!!.activeLayer!!
        e.reference = lines
        e.command("layer.new.layer")
        settle(e)
        val steps = e.picture!!.history.size
        val green = Color(0xFF20A040)
        e.pickColour(green)
        e.pick(Tool.PaintBucket)
        run(100)
        e.on(100f, 200f).let { tap(it.x, it.y) }
        settle(e)
        assertTrue(near(green, e.seen(100, 200)), "${e.note}")
        assertTrue(near(Color.White, e.seen(500, 200)))
        assertEquals(steps + 1, e.picture!!.history.size)
        assertEquals(false, e.picture!!.hasSelection)
        assertTrue(e.picture!!.activeLayer != lines)
        e.undo()
        settle(e)
        assertTrue(near(Color.White, e.seen(100, 200)))
    }

    @Test
    fun retouchingToolsBorrowABrush() = editing(photo = true) { e ->
        val kind = app.brushflow.editor.BrushShelves.flatMap { it.second }.first { it.name == "Spatter" || it.name == "Chalk" }
        for (t in listOf(Tool.Blur, Tool.Dodge, Tool.CloneStamp, Tool.HealingBrush, Tool.SpotHealing)) {
            e.pick(t)
            e.useBrush(kind)
            assertEquals(t, e.tool)
            settle(e)
            e.set { copy(size = 260f, strength = 100f) }
            if (t == Tool.CloneStamp || t == Tool.HealingBrush) e.on(700f, 1500f).let { tap(it.x, it.y) }
            settle(e)
            val steps = e.picture!!.history.size
            drag(e.on(900f, 600f), e.on(2100f, 700f), lift = false)
            run(300)
            shot("borrow-${t.name}-while")
            touch(PointerEventType.Release, e.on(2100f, 700f) to false)
            settle(e)
            shot("borrow-${t.name}")
            assertEquals(steps + 1, e.picture!!.history.size, "${t.label}: ${e.note}")
            e.undo()
            settle(e)
        }
        e.pick(Tool.CloneStamp)
        e.toolsOpen = true
        run(300)
        shot("borrow-panel")
        e.toolsOpen = false
        e.tab = PanelTab.Brushes
        run(300)
        shot("borrow-library")
        // The same brush again brings the round tip back.
        e.useBrush(kind)
        assertNull(e.now.brush)
        assertNotNull(e.of(Tool.Blur).brush)
    }

    @Test
    fun aCropCatchesOnAGuideAndAFrameIsAdded() = editing { e ->
        e.rulers.set { copy(lines = true) }
        e.rulers.add(true, 450.0)
        settle(e)
        val t = CropTask(e)
        e.start(t)
        run(200)
        t.follows = true
        drag(e.on(600f, 200f), e.on(455f, 200f))
        run(100)
        shot("crop-guide")
        e.finishTask()
        settle(e)
        assertEquals(450, e.picture!!.width)
        e.newFrame()
        settle(e)
        assertTrue(e.reel.on)
        assertTrue(e.picture!!.layers.size == 2)
    }

    @Test
    fun aPhotoIsTheSourceForAnotherPicture() = editing(photo = true) { e ->
        val before = e.seen(300, 300)
        val tasks = listOf(
            Triple("apply", ApplyImageTask(e), Offset(1095f, 170f)), Triple("calculate", CalculationsTask(e), Offset(1020f, 420f)),
            Triple("match", FilterTask(e, "Match Colour", "image.adjustments.matchColor", emptyList()), Offset(1095f, 222f)),
        )
        for ((name, task, picker) in tasks) {
            e.start(task)
            settle(e)
            e.receive("/tmp/art/lighthouse.png", name != "match") {}
            settle(e)
            assertEquals(1, e.guest?.document, e.note.orEmpty())
            assertEquals("Lake at sunset", e.picture!!.name)
            shot("guest-$name")
            tap(picker.x, picker.y)
            run(300)
            // The second line of the list: the photo that came in.
            if (name != "calculate") {
                tap(picker.x, picker.y + 67)
                settle(e)
                assertTrue(before != e.seen(300, 300), "$name ${e.note}")
            }
            shot("guest-$name-open")
            e.cancelTask()
            settle(e)
            assertNull(e.guest)
            assertEquals(before, e.seen(300, 300))
        }
    }
}
