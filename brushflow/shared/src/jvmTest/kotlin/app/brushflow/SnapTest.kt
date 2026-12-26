package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEventType
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.KeepAs
import app.brushflow.editor.Tool
import app.brushflow.editor.recognise
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Holding still at the end of a stroke. */
class SnapTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {})

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        onStage(wide, high, density, { BrushFlowTheme(false) { EditorScreen(e, nowhere) } }) {
            run(100)
            e.create("Test", 600, 400)
            until("a new picture") { e.picture != null && e.pages.shownFactor > 0 }
            e.set(Tool.Brush) { copy(size = 12f, opacity = 100f, smoothing = 0f) }
            play(e)
        }
    }

    private suspend fun Stage.settle(e: Editor) {
        run(250)
        e.run {}.join()
        run(250)
    }

    /** A shaky hand: slow waves and a little noise, [by] of the size. */
    private fun shaky(p: List<Offset>, seed: Int, by: Float = 5f): List<Offset> {
        val r = Random(seed)
        val a = r.nextFloat() * 6
        val b = r.nextFloat() * 6
        return p.mapIndexed { i, o ->
            val t = i / p.size.toFloat() * 2 * PI.toFloat()
            o + Offset(by * sin(2 * t + a) + r.nextFloat() - .5f, by * cos(3 * t + b) + r.nextFloat() - .5f)
        }
    }

    private fun along(c: List<Offset>) = c.zipWithNext { a, b -> List(30) { a + (b - a) * (it / 30f) } }.flatten() + c.last()
    private fun round(rx: Float, ry: Float, turn: Float = 0f, end: Float = 1f) = (0..90).map {
        val t = it / 90f * 2 * PI.toFloat() * end + 1
        val x = rx * cos(t)
        val y = ry * sin(t)
        Offset(300 + x * cos(turn) - y * sin(turn), 300 + x * sin(turn) + y * cos(turn))
    }

    @Test
    fun knowsWhatWasMeant() {
        val wrong = mutableListOf<String>()
        for (seed in 1..20) {
            fun ask(name: String, p: List<Offset>) {
                val got = recognise(shaky(p, seed))?.name
                if (got != name) wrong += "$name $seed: $got"
            }
            ask("Line", along(listOf(Offset(100f, 100f), Offset(400f, 200f))))
            ask("Circle", round(110f, 108f))
            ask("Circle", round(110f, 105f, end = .95f))
            ask("Circle", round(110f, 105f, end = 1.05f))
            ask("Ellipse", round(150f, 90f))
            ask("Ellipse", round(150f, 70f, turn = .6f))
            ask("Triangle", along(listOf(Offset(100f, 300f), Offset(230f, 80f), Offset(380f, 310f), Offset(105f, 304f))))
            ask("Rectangle", along(listOf(Offset(100f, 100f), Offset(400f, 104f), Offset(396f, 280f), Offset(98f, 276f), Offset(102f, 104f))))
            ask("Square", along(listOf(Offset(100f, 100f), Offset(300f, 104f), Offset(296f, 302f), Offset(98f, 298f), Offset(102f, 104f))))
            // Begun in the middle of a side.
            ask("Rectangle", along(listOf(Offset(250f, 100f), Offset(400f, 100f), Offset(400f, 280f), Offset(100f, 280f), Offset(100f, 100f), Offset(244f, 102f))))
            ask("Polygon", (0..5).map { val t = it / 5f * 2 * PI.toFloat(); Offset(300 + 130 * sin(t), 300 - 130 * cos(t)) }.let { along(it) })
            ask("Straight lines", along(listOf(Offset(100f, 300f), Offset(200f, 100f), Offset(300f, 300f), Offset(420f, 120f))))
        }
        println("wrong: ${wrong.size} of 240 $wrong")
        assertTrue(wrong.size <= 12, "$wrong")
        // Marks that are no shape stay marks.
        assertNull(recognise((0..200).map { Offset(100 + it * 2f, 200 + 60 * sin(it / 12f)) })?.let { it.name + it.knobs })
        assertNull(recognise(listOf(Offset(10f, 10f), Offset(13f, 12f))))
        assertNull(recognise((0..300).map { val t = it / 25f; Offset(300 + 12 * t * cos(t), 300 + 12 * t * sin(t)) }))
    }

    @Test
    fun aHeldCircleBecomesCleanAndCanBeKeptThreeWays() = editing { e ->
        val points = shaky(round(110f, 106f, end = .97f).map { it - Offset(0f, 100f) }, 3, 4f).map { Offset(122f, 86f) + e.view.toScreen(it) }
        drag(points, steps = 1, ms = 500, lift = false)
        run(300)
        assertNull(e.snapped)
        run(600)
        val s = assertNotNull(e.snapped)
        assertEquals("Circle", s.found.name)
        touch(PointerEventType.Release, points.last() to false)
        settle(e)
        // Paint, in the layer it was painted on.
        assertEquals(1, e.picture!!.layers.size)
        assertTrue((e.engine.colourAt(410, 200)!! and 0xFFFFFF) != 0xFFFFFF)
        s.keep(KeepAs.Shape)
        settle(e)
        assertEquals("Shape", e.picture!!.active!!.kind)
        assertEquals("Circle", e.picture!!.active!!.name)
        s.clean(false)
        settle(e)
        assertEquals("Drawn shape", e.picture!!.active!!.name)
        s.keep(KeepAs.Selection)
        settle(e)
        assertTrue(e.picture!!.hasSelection)
        assertEquals(1, e.picture!!.layers.size)
        // One step back is the whole stroke.
        s.keep(KeepAs.Paint)
        settle(e)
        e.undo()
        settle(e)
        assertTrue(!e.picture!!.canUndo)
    }

    @Test
    fun theHeldShapeFollowsTheFinger() = editing { e ->
        val o = Offset(122f, 86f)
        val a = o + e.view.toScreen(Offset(100f, 100f))
        val b = o + e.view.toScreen(Offset(300f, 104f))
        drag(a, b, ms = 200, lift = false)
        run(800)
        assertEquals("Line", assertNotNull(e.snapped).found.name)
        val c = o + e.view.toScreen(Offset(300f, 300f))
        for (i in 1..10) { touch(PointerEventType.Move, b + (c - b) * (i / 10f) to true); run(16) }
        touch(PointerEventType.Release, c to false)
        settle(e)
        assertTrue((e.engine.colourAt(200, 200)!! and 0xFFFFFF) != 0xFFFFFF)
        assertEquals(0xFFFFFF, e.engine.colourAt(200, 102)!! and 0xFFFFFF)
    }

    @Test
    fun beside() = editing(density = 2f) { e ->
        e.shape.keepAs = KeepAs.Shape
        val points = round(110f, 106f, end = .97f).map { it - Offset(0f, 100f) }.map { Offset(122f, 86f) + e.view.toScreen(it) / 2f }
        drag(points, steps = 1, ms = 500, lift = false)
        run(900)
        touch(PointerEventType.Release, points.last() to false)
        settle(e)
        shot("S08Snap")
    }
}
