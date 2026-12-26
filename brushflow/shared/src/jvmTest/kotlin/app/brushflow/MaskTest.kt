package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.GridTask
import app.brushflow.editor.PerspectiveCropTask
import app.brushflow.editor.RefineTask
import app.brushflow.editor.Tool
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.add
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** Masks, better edges, slices and the crop in perspective. */
class MaskTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {}, memory = { 1181116006L to 4294967296L })

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, light: Boolean = false, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        onStage(wide, high, density, { BrushFlowTheme(light) { EditorScreen(e, nowhere) } }) {
            run(100)
            e.create("Test", 600, 400)
            until("a new picture") { e.picture != null && e.pages.shownFactor > 0 }
            play(e)
        }
    }

    private suspend fun Stage.settle(e: Editor) {
        run(250)
        e.run {}.join()
        run(250)
    }

    private fun Editor.on(x: Float, y: Float) = Offset(122f, 86f) + view.toScreen(Offset(x, y))

    /** What a page of the picture shows at a place, the channels' eyes included. */
    private fun Editor.seen(x: Int, y: Int): List<Int> {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, 0, 0, 1024, androidx.compose.ui.unit.IntRect(0, 0, 1024, 1024), out)
        return List(4) { out[(y * 1024 + x) * 4 + it].toInt() and 255 }
    }

    /** A red box from 200, 100 to 400, 300 on its own layer. */
    private suspend fun Stage.box(e: Editor) {
        e.command("layer.new.layer")
        e.command("select.rect") { put("x", 200); put("y", 100); put("width", 200); put("height", 200) }
        e.command("edit.fill") { put("color", "#ff0000") }
        e.command("select.deselect")
        settle(e)
    }

    private val red = listOf(255, 0, 0, 255)
    private val white = listOf(255, 255, 255, 255)

    @Test
    fun strokesGoToTheMask() = editing { e ->
        box(e)
        e.command("layer.layerMask.revealAll")
        settle(e)
        assertEquals("layerMask", e.picture!!.channels.target.kind)
        e.pick(Tool.Brush)
        e.set(Tool.Brush) { copy(size = 60f, opacity = 100f) }
        e.paintsIn = false
        drag(e.on(250f, 200f), e.on(350f, 200f))
        settle(e)
        shot("mask-layer")
        assertEquals(white, e.seen(300, 200))
        e.paintsIn = true
        drag(e.on(250f, 200f), e.on(350f, 200f))
        settle(e)
        assertEquals(red, e.seen(300, 200))
        // Back on the layer the colour is painted.
        e.maskInHand(e.picture!!.activeLayer!!, false)
        settle(e)
        drag(e.on(250f, 200f), e.on(350f, 200f))
        settle(e)
        assertNotEquals(red, e.seen(300, 200))
    }

    @Test
    fun edgesGetBetter() = editing { e ->
        box(e)
        e.command("select.rect") { put("x", 200); put("y", 100); put("width", 200); put("height", 200) }
        settle(e)
        e.start(RefineTask(e))
        settle(e)
        shot("refine")
        assertNotEquals(white, e.seen(50, 50))
        val t = e.task as RefineTask
        t.set { copy(feather = 10f) }
        settle(e)
        shot("refine-feather")
        // A stroke of the quick selection takes a part of the paper in.
        drag(e.on(60f, 60f), e.on(120f, 340f))
        settle(e)
        shot("refine-quick")
        assertTrue(e.picture!!.selectionBounds!![0] < 100)
        e.undo()
        settle(e)
        assertTrue(e.picture!!.selectionBounds!![0] > 100)
        t.set { copy(output = "layerMask") }
        e.finishTask()
        settle(e)
        assertEquals(white, e.seen(50, 50))
        assertTrue(e.picture!!.active!!.hasMask)
    }

    @Test
    fun slicesAreCutAndMoved() = editing { e ->
        e.pick(Tool.Slice)
        settle(e)
        drag(e.on(200f, 100f), e.on(400f, 300f))
        settle(e)
        suspend fun mine() = e.ask { e.engine.command("slice.list") }!!.jsonObject["slices"]!!.jsonArray.map { it.jsonObject }.filter { it["origin"].toString() == "\"user\"" }
        assertEquals("[200,100,200,200]", mine().single()["rect"].toString())
        shot("slice")
        drag(e.on(400f, 300f), e.on(500f, 350f))
        settle(e)
        assertEquals("[200,100,300,250]", mine().single()["rect"].toString())
        e.pick(Tool.SliceSelect)
        settle(e)
        drag(e.on(300f, 200f), e.on(250f, 180f))
        settle(e)
        assertEquals("[150,80,300,250]", mine().single()["rect"].toString())
        shot("slice-select")
        e.undo()
        settle(e)
        assertEquals("[200,100,300,250]", mine().single()["rect"].toString())
    }

    @Test
    fun theCropSetsPerspectiveStraight() = editing { e ->
        box(e)
        e.pick(Tool.PerspectiveCrop)
        settle(e)
        drag(e.on(200f, 100f), e.on(400f, 300f))
        settle(e)
        drag(e.on(200f, 100f), e.on(230f, 120f))
        settle(e)
        shot("percrop")
        assertTrue(e.task is PerspectiveCropTask)
        e.finishTask()
        settle(e)
        assertTrue(e.picture!!.width in 150..230, "${e.picture!!.width}")
        assertEquals(red, e.seen(3, 3))
        assertEquals(red, e.seen(100, 100))
    }

    @Test
    fun wallsCarryTheStamp() = editing { e ->
        box(e)
        e.start(GridTask(e))
        settle(e)
        val t = e.task as GridTask
        for (p in listOf(e.on(100f, 60f), e.on(500f, 20f), e.on(500f, 380f), e.on(100f, 330f))) tap(p.x, p.y)
        settle(e)
        assertEquals(1, t.now.walls.size)
        assertTrue(t.now.walls[0].good)
        shot("grid-plane")
        // Copies the corner of the box to the right.
        t.works("Stamp")
        e.set(Tool.CloneStamp) { copy(size = 60f, hardness = 100f, opacity = 100f) }
        tap(e.on(230f, 200f).x, e.on(230f, 200f).y)
        drag(e.on(440f, 200f), e.on(470f, 200f))
        settle(e)
        shot("grid-stamp")
        assertEquals(red, e.seen(450, 200))
        t.works("Measure")
        drag(e.on(150f, 150f), e.on(450f, 250f))
        settle(e)
        shot("grid-measure")
        t.works("Brush")
        e.set(Tool.Brush) { copy(size = 40f, opacity = 100f) }
        drag(e.on(130f, 300f), e.on(480f, 340f))
        settle(e)
        shot("grid-brush")
        assertNotEquals(white, e.seen(300, 320))
        t.works("Create plane")
        drag(e.on(100f, 195f), e.on(30f, 190f))
        settle(e)
        shot("grid-torn")
        assertEquals(2, t.now.walls.size)
        e.finishTask()
    }

    @Test
    fun screens() {
        for ((name, size, light) in listOf(Triple("dark", 1280 to 800, false), Triple("light", 1280 to 800, true), Triple("tall", 800 to 1280, false))) editing(size.first, size.second, 2f, light) { e ->
            box(e)
            e.command("select.rect") { put("x", 200); put("y", 100); put("width", 200); put("height", 200) }
            settle(e)
            e.start(RefineTask(e))
            settle(e)
            shot("mask-$name-refine")
            e.cancelTask()
            e.pick(Tool.Brush)
            e.command("select.editInQuickMaskMode")
            settle(e)
            shot("mask-$name-quick")
            e.command("select.editInQuickMaskMode")
            e.pick(Tool.Slice)
            e.command("slice.new") { putJsonArray("rect") { add(200); add(133); add(200); add(267) } }
            settle(e)
            tap(100f, 100f)
            e.pick(Tool.SliceSelect)
            settle(e)
            (e.task as app.brushflow.editor.SliceTask).down(e, e.view.toScreen(Offset(300f, 300f)), 30f)
            settle(e)
            shot("mask-$name-slice")
            e.pick(Tool.PerspectiveCrop)
            settle(e)
            shot("mask-$name-crop")
        }
    }
}
