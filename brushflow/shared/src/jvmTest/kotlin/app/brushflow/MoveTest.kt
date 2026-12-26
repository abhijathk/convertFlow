package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEventType
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.Neighbour
import app.brushflow.editor.SmartGuides
import app.brushflow.editor.Tool
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.add
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The Move tool: what a layer lines up with, and one step in the history however long the finger moves. */
class MoveTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {})
    private val corner = Offset(122f, 86f)

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        onStage(wide, high, density, { BrushFlowTheme(false) { EditorScreen(e, nowhere) } }) {
            run(100)
            e.create("Test", 600, 400)
            until("a new picture") { e.picture != null && e.pages.shownFactor > 0 }
            play(e)
        }
    }

    private suspend fun Stage.box(e: Editor, x: Double, y: Double, w: Double, h: Double, colour: String = "#fdf6e6") {
        val n = e.picture!!.layers.size
        e.command("shape.create") {
            putJsonArray("rect") { add(x); add(y); add(w); add(h) }
            put("kind", "rect")
            put("fill", colour)
        }
        until("a box") { e.picture!!.layers.size == n + 1 }
    }

    private fun Editor.place() = picture!!.active!!.bounds.take(2)
    private fun Editor.on(x: Double, y: Double) = view.toScreen(Offset(x.toFloat(), y.toFloat()))

    @Test
    fun equalGapsComeBeforeEdges() {
        fun n(a: Int, b: Int, name: String = "") = Neighbour(name, a.toFloat(), b.toFloat(), 0f, 50f)
        val others = listOf(n(100, 150, "A"), n(180, 230, "B"))
        fun first(a: Int, b: Int) = SmartGuides.fits(n(a, b), others, emptyList(), 1000f, 400f, 8f).firstOrNull()
        // 30 between A and B, so 30 after B, and 30 before A.
        first(263, 313)!!.let { assertEquals("Equal gaps", it.label); assertEquals(-3f, it.shift); assertEquals(listOf(30f, 30f), it.gaps.map { g -> g.to - g.from }) }
        first(18, 68)!!.let { assertEquals("Equal gaps", it.label); assertEquals(2f, it.shift) }
        // Something small goes in the middle of two.
        first(159, 169)!!.let { assertEquals("Equal gaps", it.label); assertEquals(1f, it.shift) }
        // Far from the row there are no gaps to share, but edges still meet.
        val away = Neighbour("", 178f, 208f, 200f, 260f)
        SmartGuides.fits(away, others, emptyList(), 1000f, 400f, 8f).first().let { assertEquals("B edge", it.label); assertEquals(2f, it.shift) }
        assertNull(first(420, 470))
        assertEquals(230f to 420f, SmartGuides.nearest(n(420, 470), others, emptyList(), 1000f))
        assertEquals(470f to 500f, SmartGuides.nearest(n(420, 470), others, listOf(500f), 1000f))
    }

    @Test
    fun aLongDragIsOneStepAndLandsOnTheSpot() = editing { e ->
        box(e, 50.0, 100.0, 80.0, 60.0)
        box(e, 170.0, 100.0, 80.0, 60.0)
        box(e, 400.0, 250.0, 80.0, 60.0, "#ffc53d")
        e.pick(Tool.Move)
        run(100)
        val steps = e.picture!!.history.size
        val a = corner + e.on(440.0, 280.0)
        // Two pixels beside equal gaps of 40 and level with the others.
        val b = corner + e.on(332.0, 128.0)
        drag(a, b, lift = false)
        until("held on both axes") { e.move.shown?.let { it.x != null && it.y != null } == true }
        assertEquals("Equal gaps", e.move.shown!!.x!!.label)
        touch(PointerEventType.Release, b to false)
        until("placed") { e.place() == listOf(290.0, 100.0) }
        run(200)
        assertEquals(steps + 1, e.picture!!.history.size)
        assertNull(e.move.shown)
        e.undo()
        until("back") { e.place() == listOf(400.0, 250.0) }

        // Free lets it lie anywhere, once.
        e.move.free = true
        drag(a, b)
        until("where the finger left it") { e.place().let { kotlin.math.abs(it[0] - 292) <= 1 && kotlin.math.abs(it[1] - 98) <= 1 } }
        assertFalse(e.move.free)
        e.undo()
        until("back again") { e.place() == listOf(400.0, 250.0) }

        // There and back again is nothing at all.
        drag(listOf(a, b, a))
        run(300)
        assertEquals(listOf(400.0, 250.0), e.place())
        assertEquals(steps, e.picture!!.history.size)

        // A second finger takes it back.
        fingers(a to a + Offset(60f, 0f), a + Offset(0f, 90f) to a + Offset(60f, 90f))
        run(200)
        assertEquals(listOf(400.0, 250.0), e.place())
        e.fit()

        e.move.place(true, 12.0)
        until("typed") { e.place()[0] == 12.0 }
        tap(corner.x + e.on(90.0, 130.0).x, corner.y + e.on(90.0, 130.0).y)
        until("a tap picks the layer under it") { e.place() == listOf(50.0, 100.0) }
        assertTrue(e.picture!!.canUndo)
    }

    @Test
    fun boards() {
        System.getProperty("shots").ifEmpty { return }
        val lake = File("/tmp/art/lake.png").takeIf { it.exists() } ?: return
        for ((name, wide, high) in listOf(Triple("E4AGuideSmart", 1280, 800), Triple("E4AUpright", 800, 1280))) editing(wide, high, 2f) { e ->
            e.open(lake.path, "Lake poster.png")
            until("the lake") { e.picture?.width != 600 }
            val k = e.picture!!.width / 6000.0
            for ((x, y, c) in listOf(Triple(750.0, 2417.0, "#fdfaf0"), Triple(2458.0, 2417.0, "#fdfaf0"), Triple(4600.0, 1300.0, "#ffc53d"))) box(e, x * k, y * k, 1083 * k, 917 * k, c)
            e.pick(Tool.Symmetry)
            e.rulers.toggle(true)
            e.rulers.add(false, 3700 * k)
            run(300)
            e.pick(Tool.Move)
            run(300)
            val origin = if (wide > high) corner else Offset(24f, 86f)
            val a = origin + e.on(5140 * k, 1750 * k) / 2f
            val b = origin + e.on((5140 - 425) * k, (1750 + 1112) * k) / 2f
            drag(a, b, lift = false)
            run(400)
            shot(name)
            assertNotNull(e.move.shown)
            touch(PointerEventType.Release, b to false)
            run(200)
        }
    }
}
