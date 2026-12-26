package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.Joins
import app.brushflow.editor.Makes
import app.brushflow.editor.ShapeTask
import app.brushflow.editor.Tool
import app.brushflow.editor.on
import app.brushflow.editor.word
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/** Shapes, the pens, and points under a finger. */
class ShapeTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {})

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

    private fun Stage.at(e: Editor, x: Float, y: Float) = Offset(if (wide > high) 122f else 24f, 86f) + e.view.toScreen(Offset(x, y)) / density
    private suspend fun Stage.tapAt(e: Editor, x: Float, y: Float) = at(e, x, y).let { tap(it.x, it.y) }
    private fun Editor.info() = engine.command("shape.info").jsonObject
    private val Editor.hands get() = task as ShapeTask

    @Test
    fun aDragDrawsAShapeAndItsCornerResizesIt() = editing { e ->
        e.pick(Tool.Rectangle)
        settle(e)
        val steps = e.picture!!.history.size
        drag(at(e, 100f, 100f), at(e, 300f, 200f), ms = 300)
        settle(e)
        assertEquals(2, e.picture!!.layers.size)
        assertEquals("Shape", e.picture!!.active!!.kind)
        drag(at(e, 300f, 200f), at(e, 500f, 350f), ms = 300)
        settle(e)
        assertEquals(2, e.picture!!.layers.size)
        assertEquals(steps + 2, e.picture!!.history.size)
        assertTrue(e.engine.colourAt(450, 320)!! and 0xFFFFFF != 0xFFFFFF)
        e.hands.corner(40f)
        e.hands.stroke(true) { put("width", 6) }
        settle(e)
        assertTrue("40" in e.info()["live"].toString())
        assertEquals("rect", e.info()["live"]!!.jsonObject.word("kind").removePrefix("rounded").lowercase())
        assertTrue(e.info()["stroke"] is JsonObject)
    }

    @Test
    fun aSecondShapeCutsAHole() = editing { e ->
        e.pick(Tool.Ellipse)
        settle(e)
        e.shape.fill = JsonPrimitive("#ff0000")
        drag(at(e, 100f, 50f), at(e, 400f, 350f), ms = 300)
        settle(e)
        e.shape.joins = Joins.Subtract
        drag(at(e, 200f, 150f), at(e, 300f, 250f), ms = 300)
        settle(e)
        assertEquals(2, e.picture!!.layers.size)
        assertEquals(0xFFFFFF, e.engine.colourAt(250, 200)!! and 0xFFFFFF)
        assertEquals(0xFF0000, e.engine.colourAt(130, 200)!! and 0xFFFFFF)
    }

    @Test
    fun thePenDrawsAndItsPointsMove() = editing { e ->
        e.pick(Tool.Pen)
        settle(e)
        tapAt(e, 100f, 100f)
        tapAt(e, 400f, 100f)
        tapAt(e, 450f, 380f)
        // Undo takes back a point while the line is open.
        e.undo()
        assertEquals(2, e.hands.draft.size)
        drag(at(e, 400f, 300f), at(e, 300f, 380f), ms = 200)
        assertTrue(e.hands.draft.last().smooth)
        tapAt(e, 100f, 100f)
        settle(e)
        assertEquals("Shape", e.picture!!.active!!.kind)
        assertEquals(3, e.hands.hand!!.outline[0].knots.size)
        val steps = e.picture!!.history.size

        e.pick(Tool.DirectSelection)
        settle(e)
        drag(at(e, 100f, 100f), at(e, 40f, 40f), ms = 300)
        settle(e)
        assertEquals(steps + 1, e.picture!!.history.size)
        assertEquals(40f, e.hands.hand!!.outline[0].knots[0].at.x, 2f)

        e.pick(Tool.AddAnchorPoint)
        settle(e)
        val a = e.hands.hand!!.outline[0].let { (it.knots[0].at + it.knots[1].at) / 2f }
        tapAt(e, a.x, a.y)
        settle(e)
        assertEquals(4, e.hands.hand!!.outline[0].knots.size)
        e.pick(Tool.DeleteAnchorPoint)
        settle(e)
        tapAt(e, a.x, a.y)
        settle(e)
        assertEquals(3, e.hands.hand!!.outline[0].knots.size)
        e.pick(Tool.ConvertPoint)
        settle(e)
        tapAt(e, 400f, 300f)
        settle(e)
        assertEquals(e.hands.hand!!.outline[0].knots[2].at, e.hands.hand!!.outline[0].knots[2].after)
        e.pick(Tool.PathSelection)
        settle(e)
        val x = e.hands.hand!!.outline[0].knots[1].at.x
        drag(at(e, 300f, 150f), at(e, 330f, 150f), ms = 200)
        settle(e)
        assertEquals(x + 30, e.hands.hand!!.outline[0].knots[1].at.x, 2f)
    }

    @Test
    fun aPathBecomesASelectionOrAStroke() = editing { e ->
        e.shape.makes = Makes.Path
        e.pick(Tool.FreeformPen)
        settle(e)
        val round = (0..40).map { i -> val a = i / 40.0 * 2 * Math.PI; at(e, 300f + 120 * Math.cos(a).toFloat(), 200f + 120 * Math.sin(a).toFloat()) }
        drag(round, steps = 2, ms = 600)
        settle(e)
        assertEquals("work", e.hands.hand!!.name)
        assertTrue(e.hands.hand!!.outline[0].closed)
        assertTrue(e.hands.hand!!.outline[0].knots.size < 16)
        e.set(Tool.Brush) { copy(size = 20f, opacity = 100f) }
        e.shape.taper = false
        e.hands.strokePath()
        settle(e)
        assertTrue(e.engine.colourAt(420, 200)!! and 0xFFFFFF != 0xFFFFFF)
        assertEquals(0xFFFFFF, e.engine.colourAt(300, 200)!! and 0xFFFFFF)
        e.hands.select()
        settle(e)
        assertTrue(e.picture!!.hasSelection)
    }

    @Test
    fun pixelsAndLibraryShapes() = editing { e ->
        e.pick(Tool.CustomShape)
        settle(e)
        until("the library") { e.shapes.isNotEmpty() }
        drag(at(e, 100f, 50f), at(e, 300f, 250f), ms = 300)
        settle(e)
        assertEquals("Shape", e.picture!!.active!!.kind)
        e.undo()
        settle(e)
        e.shape.makes = Makes.Pixels
        e.shape.fill = JsonPrimitive("#00ff00")
        e.pick(Tool.Star)
        settle(e)
        drag(at(e, 100f, 50f), at(e, 400f, 350f), ms = 300)
        settle(e)
        assertEquals(1, e.picture!!.layers.size)
        assertEquals(0x00FF00, e.engine.colourAt(250, 200)!! and 0xFFFFFF)
    }

    @Test
    fun beside() {
        for ((name, light, upright) in listOf(Triple("E35Shape", false, false), Triple("E35Shape-light", true, false), Triple("E35Shape-upright", false, true)))
            editing(if (upright) 800 else 1280, if (upright) 1280 else 800, 2f, light) { e ->
                e.open("/tmp/art/lake.png", "Lake at sunset.png").join()
                until("the picture") { e.picture?.width == 3000 && e.pages.shownFactor > 0 }
                e.pick(Tool.Pen)
                settle(e)
                e.hands.fill(JsonPrimitive("#f0603f"))
                e.hands.stroke(true) { put("width", 12) }
                tapAt(e, 1750f, 1380f)
                drag(at(e, 2500f, 880f), at(e, 2820f, 1030f), ms = 200)
                tapAt(e, 2670f, 1460f)
                tapAt(e, 1750f, 1380f)
                settle(e)
                e.pick(Tool.DirectSelection)
                settle(e)
                tapAt(e, 2500f, 880f)
                e.pick(Tool.Pen)
                settle(e)
                tapAt(e, 2500f, 880f)
                settle(e)
                shot(name)
                e.pick(Tool.CustomShape)
                settle(e)
                shot("$name-custom")
            }
    }
}
