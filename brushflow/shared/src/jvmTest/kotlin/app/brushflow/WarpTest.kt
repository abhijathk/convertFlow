package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Cut
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.PlaneTask
import app.brushflow.editor.PuppetTask
import app.brushflow.editor.WarpTask
import app.brushflow.editor.perspectiveWarp
import app.brushflow.editor.puppet
import app.brushflow.editor.transform
import app.brushflow.editor.warp
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.add
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** Bending a layer with a net, with pins and with planes. */
class WarpTest {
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
    fun theNetFollowsTheFinger() = editing { e ->
        box(e)
        e.warp()
        settle(e)
        // The corner goes out, and the picture with it.
        drag(e.on(200f, 100f), e.on(120f, 40f))
        settle(e)
        shot("warp-corner")
        assertEquals(red, e.seen(150, 70))
        val w = e.task as WarpTask
        assertTrue((w.now.points[0] - Offset(120f, 40f)).getDistance() < 2)
        e.undo()
        settle(e)
        assertEquals(white, e.seen(150, 70))
        // A split, then the new point in the middle.
        e.finishTask()
        e.warp(Cut.Both)
        settle(e)
        tap(e.on(300f, 200f).x, e.on(300f, 200f).y)
        settle(e)
        assertEquals(7, (e.task as WarpTask).now.across)
        drag(e.on(300f, 200f), e.on(340f, 230f))
        settle(e)
        shot("warp-split")
        e.cancelTask()
        settle(e)
        assertEquals(red, e.seen(300, 200))
        assertEquals(white, e.seen(150, 70))
    }

    @Test
    fun everyShapeBends() = editing { e ->
        box(e)
        e.warp()
        settle(e)
        val w = e.task as WarpTask
        for (s in listOf("arc", "flag", "twist", "cylinder")) {
            w.pose(s)
            settle(e)
            shot("warp-$s")
            assertEquals(s, w.now.style)
            assertEquals(null, e.note)
        }
        e.finishTask()
        settle(e)
        e.undo()
        settle(e)
        assertEquals(red, e.seen(205, 105))
    }

    @Test
    fun pinsHoldAndPull() = editing { e ->
        box(e)
        e.puppet()
        settle(e)
        for ((x, y) in listOf(220f to 280f, 380f to 280f)) tap(e.on(x, y).x, e.on(x, y).y).also { settle(e) }
        val t = e.task as PuppetTask
        assertEquals(2, t.now.all.size)
        drag(e.on(300f, 110f), e.on(300f, 60f), ms = 500)
        settle(e)
        shot("puppet")
        assertEquals(3, t.now.all.size)
        assertEquals(red, e.seen(300, 80))
        e.finishTask()
        settle(e)
        e.undo()
        settle(e)
        assertEquals(white, e.seen(300, 80))
    }

    @Test
    fun planesMoveTheView() = editing { e ->
        box(e)
        e.perspectiveWarp()
        settle(e)
        shot("planes-lay")
        val t = e.task as PlaneTask
        val c = t.now[0].from.b
        tap(e.on(c.x, c.y).x, e.on(c.x, c.y).y)
        t.warping()
        settle(e)
        drag(e.on(c.x, c.y), e.on(c.x + 40, c.y - 60))
        settle(e)
        shot("planes-warp")
        assertNotEquals(t.now[0].from, t.now[0].to)
        e.finishTask()
        settle(e)
        assertTrue(e.picture!!.active!!.bounds[1] < 100)
    }

    @Test
    fun screens() {
        for ((name, wide, high, light) in listOf(Quad("dark", 1280, 800, false), Quad("light", 1280, 800, true), Quad("tall", 800, 1280, false))) editing(wide, high, 2f, light) { e ->
            box(e)
            e.transform("scale")
            settle(e)
            shot("bend-$name-transform")
            e.warp()
            settle(e)
            shot("bend-$name-warp")
            e.puppet()
            settle(e)
            shot("bend-$name-puppet")
            e.perspectiveWarp()
            settle(e)
            shot("bend-$name-planes")
        }
    }

    private data class Quad(val name: String, val wide: Int, val high: Int, val light: Boolean)
}
