package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.unit.IntRect
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.Join
import app.brushflow.editor.Tool
import app.brushflow.editor.more
import app.brushflow.editor.showsTools
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** The panels of the selecting, retouching and smudging tools, and those tools under a finger. */
class ToolPanelTest {
    init {
        loadEngine()
    }

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, photo: Boolean = true, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {}, memory = { 1181116006L to 4294967296L })
        onStage(wide, high, density, { BrushFlowTheme(false) { EditorScreen(e, nowhere) } }) {
            run(100)
            if (photo) e.open("/tmp/art/lake.png", "Lake at sunset").join() else e.create("Test", 700, 500)
            until("a picture") { e.picture != null && e.pages.shownFactor > 0 }
            run(300)
            play(e)
        }
    }

    private suspend fun Stage.settle(e: Editor) {
        run(250)
        e.run {}.join()
        run(250)
    }

    /** A place of the picture on the stage of a tablet lying down. */
    private fun Editor.on(x: Float, y: Float) = view.toScreen(Offset(x, y)) + Offset(122f, 86f)

    private fun Editor.seen(x: Int, y: Int): List<Int> {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, x / 1024, y / 1024, 1024, IntRect(0, 0, 1024, 1024), out)
        return List(4) { out[(y % 1024 * 1024 + x % 1024) * 4 + it].toInt() and 255 }
    }

    private val Editor.box get() = picture!!.selectionBounds!!

    @Test
    fun tapsMakeAnOutline() = editing(photo = false) { e ->
        e.pick(Tool.PolygonalLasso)
        for ((x, y) in listOf(100f to 100f, 500f to 100f, 500f to 400f, 100f to 400f)) e.on(x, y).let { tap(it.x, it.y); run(350) }
        assertEquals(4, e.corners.size)
        shot("polygon-lasso")
        e.on(102f, 102f).let { tap(it.x, it.y) }
        settle(e)
        assertTrue(e.corners.isEmpty())
        for ((want, got) in listOf(100.0, 100.0, 400.0, 300.0).zip(e.box)) assertTrue(abs(want - got) < 6, "${e.box}")
    }

    @Test
    fun theWandTakesMoreWhileTheFingerSlides() = editing { e ->
        e.pick(Tool.MagicWand)
        e.set { copy(tolerance = 1f) }
        val at = e.on(900f, 250f)
        tap(at.x, at.y)
        settle(e)
        val small = e.box
        val steps = e.picture!!.history.size
        drag(at, at + Offset(220f, 0f))
        settle(e)
        assertTrue(e.now.tolerance > 40f, "${e.now.tolerance}")
        assertTrue(e.box[3] > small[3] * 1.2, "$small ${e.box}")
        assertEquals(steps + 1, e.picture!!.history.size)
    }

    @Test
    fun aRestingFingerMakesTheOutlineClean() = editing(photo = false) { e ->
        e.snapsOutline = true
        e.pick(Tool.Lasso)
        val c = e.on(350f, 250f)
        val round = (0..40).map { i -> (i / 40f * 2 * PI).toFloat().let { c + Offset(cos(it), sin(it)) * (150f + if (i % 2 == 0) 4 else -4) } }
        drag(round, steps = 2, ms = 700, lift = false)
        run(900)
        shot("lasso-snapped")
        touch(PointerEventType.Release, round.last() to false)
        settle(e)
        assertTrue(abs(e.box[2] - e.box[3]) < 4, "${e.box}")
    }

    @Test
    fun aPatchAndAMovedThingFollowTheFinger() = editing { e ->
        e.pick(Tool.Patch)
        // Around the sun, then dragged to the plain sky.
        val c = e.on(1945f, 630f)
        val r = 75f
        drag((0..24).map { i -> (i / 24f * 2 * PI).toFloat().let { c + Offset(cos(it), sin(it)) * r } }, steps = 2, ms = 400)
        settle(e)
        assertTrue(e.picture!!.hasSelection)
        val sun = e.seen(1945, 630)
        shot("patch-before")
        drag(c, c + Offset(-250f, -40f), lift = false)
        run(100)
        shot("patch-carried")
        touch(PointerEventType.Release, c + Offset(-250f, -40f) to false)
        until("the patch") { e.picture!!.history.last() != "Lasso" }
        settle(e)
        assertNotEquals(sun, e.seen(1945, 630))
        assertEquals(Offset.Zero, e.carry)
        shot("patch-done")
    }

    @Test
    fun aBrushFromTheLibrarySmudges() = editing { e ->
        e.pick(Tool.Smudge)
        // Across the edge between the sky and the lit band.
        val a = e.on(600f, 700f)
        val b = e.on(600f, 1000f)
        val before = e.seen(600, 1000)
        e.set { copy(size = 200f, strength = 90f) }
        drag(a, b)
        settle(e)
        val plain = e.seen(600, 960)
        assertEquals("Smudge Tool", e.picture!!.history.last().let { if (it.startsWith("Smudge")) "Smudge Tool" else it })
        e.undo()
        settle(e)
        e.pickColour(Color.Red)
        e.set { copy(brush = app.brushflow.editor.BrushShelves.first().second.first { it.name == "Oil bristle" }.preset, load = 0f, wet = 80f) }
        drag(a, b)
        settle(e)
        shot("smudge-bristle")
        assertTrue("Mixer" in e.picture!!.history.last(), e.picture!!.history.last())
        val clean = e.seen(600, 960)
        assertTrue(clean[0] - clean[1] < 120, "no red without paint on the brush: $clean, plain $plain, before $before")
        e.undo()
        settle(e)
        e.set { copy(load = 90f) }
        drag(a, b)
        settle(e)
        val loaded = e.seen(600, 960)
        assertTrue(loaded[0] - loaded[1] > clean[0] - clean[1] + 25, "$loaded after $clean")
    }

    @Test
    fun aCloneThatIsNotAlignedStartsAgain() = editing { e ->
        e.pick(Tool.CloneStamp)
        e.more("aligned", JsonPrimitive(false))
        e.set { copy(size = 120f, hardness = 100f) }
        e.on(1945f, 630f).let { tap(it.x, it.y) }
        settle(e)
        val sun = e.seen(1945, 630)
        for (x in listOf(500f, 1000f)) {
            e.on(x, 200f).let { drag(it, it + Offset(2f, 0f), steps = 3) }
            settle(e)
            assertEquals(sun, e.seen(x.toInt(), 200), "at $x")
        }
    }

    @Test
    fun panelsLeaveForTheLayersAndComeBack() = editing { e ->
        e.pick(Tool.Lasso)
        assertTrue(e.showsTools)
        run(100)
        tap(975f, 120f)
        run(200)
        assertFalse(e.showsTools)
        e.pick(Tool.CloneStamp)
        assertTrue(e.showsTools)
        e.pick(Tool.Brush)
        assertFalse(e.showsTools)
        e.join = Join.New
    }

    @Test
    fun screens() = editing(density = 2f) { e ->
        for ((t, name) in listOf(Tool.Lasso to "E20Select", Tool.CloneStamp to "E30Heal", Tool.Smudge to "E31Tone", Tool.SpotHealing to "tools-spot", Tool.Patch to "tools-patch", Tool.Dodge to "tools-dodge", Tool.MagicWand to "tools-wand")) {
            e.pick(t)
            run(300)
            shot(name)
        }
    }

    @Test
    fun uprightScreens() = editing(800, 1280, 2f) { e ->
        for ((t, name) in listOf(Tool.Lasso to "G07Select", Tool.CloneStamp to "tools-clone-up", Tool.Smudge to "tools-smudge-up")) {
            e.pick(t)
            run(300)
            shot(name)
        }
    }
}
