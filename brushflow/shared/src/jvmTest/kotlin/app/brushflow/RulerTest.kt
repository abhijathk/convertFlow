package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEventType
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.GuideAt
import app.brushflow.editor.RulerUnit
import app.brushflow.editor.Tool
import app.brushflow.editor.lengthOf
import app.brushflow.editor.steps
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import java.io.File
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Rulers and guides under a pretend finger. The picture area is 800 × 614 at (122, 86). */
class RulerTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {})
    private val corner = Offset(122f, 86f)

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, light: Boolean = false, on: Boolean = true, play: suspend Stage.(Editor) -> Unit) =
        RustEngine().use { engine ->
            val e = Editor(engine, uiScope)
            onStage(wide, high, density, { BrushFlowTheme(light) { EditorScreen(e, nowhere) } }) {
                run(100)
                e.create("Test", 600, 400)
                until("a new picture") { e.picture != null && e.pages.shownFactor > 0 }
                if (on) e.rulers.toggle(true)
                run(50)
                play(e)
            }
        }

    private fun Editor.vertical() = picture!!.guides.vertical.map { it.at }
    private fun Editor.horizontal() = picture!!.guides.horizontal.map { it.at }
    private fun Editor.steps() = picture!!.history.size
    private fun Editor.on(x: Float, y: Float) = corner + view.toScreen(Offset(x, y))
    private suspend fun Stage.settle(e: Editor) = run(150).also { until("quiet") { e.rulers.drag == null } }

    @Test
    fun rulersAreOffAtFirstAndTheEdgeStillPaints() = editing(on = false) { e ->
        assertFalse(e.rulers.choice.rulers || e.rulers.choice.lines || e.rulers.choice.snap)
        e.set { copy(size = 60f, opacity = 100f, smoothing = 0f) }
        // Zoomed in, so the picture lies under where the rulers would be.
        e.zoomTo(4f)
        drag(corner + Offset(10f, 200f), corner + Offset(300f, 200f))
        until("a stroke") { e.picture!!.canUndo }
        assertTrue(e.vertical().isEmpty() && e.horizontal().isEmpty())
    }

    @Test
    fun eachRulerMakesBothKindsAndNoToolPaints() = editing { e ->
        e.rulers.set { copy(snap = false) }
        for (t in listOf(Tool.Brush, Tool.Eraser, Tool.Smudge, Tool.CloneStamp, Tool.PaintBucket, Tool.Lasso, Tool.Gradient, Tool.Move, Tool.Hand, Tool.Symmetry)) {
            e.pick(t)
            run(60)
            val before = e.steps()
            val v = e.vertical().size
            val h = e.horizontal().size
            drag(corner + Offset(400f, 10f), corner + Offset(410f, 250f))
            until("$t: from the top") { e.horizontal().size == h + 1 }
            drag(corner + Offset(10f, 300f), corner + Offset(330f, 310f))
            until("$t: from the left") { e.vertical().size == v + 1 }
            drag(corner + Offset(200f, 14f), corner + Offset(520f, 20f))
            until("$t: along the top") { e.vertical().size == v + 2 }
            assertEquals(before + 3, e.steps(), "$t: one step a guide and nothing painted")
            repeat(3) { e.undo() }
            until("$t: undone") { e.vertical().size == v && e.horizontal().size == h }
        }
    }

    @Test
    fun aTabMovesItsGuideAndTheRulerTakesItBack() = editing { e ->
        e.rulers.set { copy(snap = false) }
        e.rulers.add(true, 150.0)
        until("a guide") { e.vertical() == listOf(150.0) }
        val tab = corner + e.rulers.tabOf(GuideAt(true, 150.0), 28f)
        drag(tab, Offset(e.on(420f, 0f).x, 400f))
        until("moved") { abs(e.vertical().single() - 420) < 2 }
        e.undo()
        until("one step back") { e.vertical() == listOf(150.0) }
        // Back to the ruler that lies along it.
        drag(tab, corner + Offset(12f, 200f))
        until("removed") { e.vertical().isEmpty() }
        e.undo()
        until("there again") { e.vertical() == listOf(150.0) }
        e.rulers.lock(GuideAt(true, 150.0))
        drag(tab, Offset(e.on(420f, 0f).x, 400f))
        settle(e)
        assertEquals(listOf(150.0), e.vertical(), "a locked guide stays")
        assertNotNull(e.note)
        tap(tab.x, tab.y)
        assertNotNull(e.rulers.open)
    }

    @Test
    fun strokesNeverMoveGuides() = editing { e ->
        e.rulers.add("Ten", (1..10).map { GuideAt(true, it * 50.0) })
        until("ten guides") { e.vertical().size == 10 }
        for (t in listOf(Tool.Brush, Tool.Pencil, Tool.MixerBrush, Tool.Eraser, Tool.Smudge)) {
            e.pick(t)
            e.set { copy(size = 20f) }
            val before = e.steps()
            drag(e.on(60f, 200f), e.on(560f, 210f))
            until("$t: a stroke") { e.steps() > before }
            assertEquals((1..10).map { it * 50.0 }, e.vertical(), "$t")
        }
        e.pick(Tool.Move)
        drag(e.on(100f, 200f), e.on(125f, 200f))
        until("Move takes the line") { 100.0 !in e.vertical() }
    }

    @Test
    fun guidesCatchInTheAgreedOrderAndLetGoAtTwelve() = editing { e ->
        val r = e.rulers
        for (zoom in listOf(.1f, 1f, 8f)) {
            e.view = e.view.copy(scale = zoom)
            fun at(away: Float) = 300.0 + away / zoom
            assertEquals("Centre", r.caught(true, at(7.5f), null, null, 28f, 1f)?.label, "$zoom")
            assertTrue(r.caught(true, at(8.5f), null, null, 28f, 1f)?.label != "Centre", "$zoom")
            val centre = r.caught(true, at(0f), null, null, 28f, 1f)
            assertEquals("Centre", r.caught(true, at(11.5f), centre, null, 28f, 1f)?.label, "$zoom")
            assertTrue(r.caught(true, at(12.5f), centre, null, 28f, 1f)?.label != "Centre", "$zoom")
        }
        e.view = e.view.copy(scale = 1f)
        r.add(true, 303.0)
        until("a guide by the centre") { e.vertical().size == 1 }
        assertEquals("Guide", r.caught(true, 301.0, null, null, 28f, 1f)?.label, "another guide comes before the centre")
        r.set { copy(snap = false) }
        assertNull(r.caught(true, 300.0, null, null, 28f, 1f))
    }

    @Test
    fun aGuideLandsUnderTheFingerInATurnedView() = editing { e ->
        e.rulers.set { copy(snap = false) }
        for (turn in listOf(0f, 20f, 90f, 180f, -90f)) {
            e.fit()
            e.view = e.view.copy(turn = turn, flipped = turn == 20f)
            run(40)
            val to = corner + Offset(430f, 330f)
            drag(corner + Offset(400f, 10f), to)
            until("a guide at $turn") { e.vertical().size + e.horizontal().size == 1 }
            val p = e.view.toPicture(to - corner)
            val exact = e.vertical().singleOrNull()?.let { abs(it - p.x) } ?: abs(e.horizontal().single() - p.y)
            assertTrue(exact < .6, "$turn: $exact away")
            assertEquals(turn == 90f || turn == -90f, e.vertical().size == 1, "it lies like the ruler at $turn")
            e.undo()
            until("undone") { e.vertical().size + e.horizontal().size == 0 }
        }
    }

    @Test
    fun aSecondFingerMakesItTenTimesSlower() = editing { e ->
        e.rulers.set { copy(snap = false) }
        val from = corner + Offset(400f, 10f)
        val rest = corner + Offset(700f, 500f)
        drag(from, corner + Offset(400f, 200f), lift = false)
        val at = e.rulers.drag!!.at
        touch(PointerEventType.Press, corner + Offset(400f, 200f) to true, rest to true)
        for (i in 1..10) {
            touch(PointerEventType.Move, corner + Offset(400f, 200f + i * 10) to true, rest to true)
            run(8)
        }
        assertEquals(10.0, (e.rulers.drag!!.at - at) * e.view.scale, .7)
        touch(PointerEventType.Release, corner + Offset(400f, 300f) to false, rest to true)
        touch(PointerEventType.Release, rest to false)
        until("placed") { e.horizontal().size == 1 }
    }

    @Test
    fun mirrorCopyRepeatAndSelectBetweenAreOneStepEach() = editing { e ->
        val r = e.rulers
        r.add(true, 100.0)
        until("one") { e.vertical().size == 1 }
        val g = r.guides.single()
        for ((what, act) in listOf<Pair<List<Double>, () -> Unit>>(
            listOf(100.0, 500.0) to { r.mirror(g) }, listOf(100.0, 150.0) to { r.copy(g, 50.0) }, listOf(100.0, 250.0, 400.0, 550.0) to { r.repeat(g, 150.0) },
        )) {
            val before = e.steps()
            act()
            until("$what") { e.vertical().sorted() == what }
            assertEquals(before + 1, e.steps())
            e.undo()
            until("undone") { e.vertical() == listOf(100.0) }
        }
        r.selectBetween(g)
        until("a selection") { e.picture!!.hasSelection }
        assertEquals(listOf(100.0, 0.0, 500.0, 400.0), e.picture!!.selectionBounds)
    }

    @Test
    fun typedPlacesAreRead() {
        fun px(t: String, u: RulerUnit = RulerUnit.Px) = lengthOf(t, u, 254.0, 6000.0)?.let { Math.round(it * 1000) / 1000.0 }
        assertEquals(3000.0, px("3000"))
        assertEquals(12.5, px("12,5 px"))
        assertEquals(200.0, px("20 mm"))
        assertEquals(200.0, px("2cm"))
        assertEquals(254.0, px("1 in"))
        assertEquals(254.0, px("72pt"))
        assertEquals(3000.0, px("50%"))
        assertEquals(2000.0, px("1/3"))
        assertEquals(1500.0, px("6000/4"))
        assertEquals(2950.0, px("50% - 50px"))
        assertEquals(300.0, px("1 cm + 20 mm"))
        assertEquals(100.0, px("(5 + 5)", RulerUnit.Mm))
        assertEquals(600.0, px("2 * 3 cm"))
        for (wrong in listOf("", "abc", "12 apples", "5 mm * 3 mm", "1/0", "3 +", "(3")) assertNull(px(wrong), wrong)
    }

    @Test
    fun rulerNumbersStandAtLeastFortyApart() {
        for (u in RulerUnit.entries) for (n in -30..60) {
            val dp = Math.pow(1.35, n.toDouble()) / 10
            val (step, parts) = steps(u, dp)
            assertTrue(step * dp >= 39.99 || u == RulerUnit.Px && step == 1.0 || step == 1.0, "$u at $dp: $step")
            assertTrue(parts >= 1)
            if (u == RulerUnit.Px) assertEquals(step, Math.rint(step), "whole pixels")
        }
    }

    @Test
    fun boards() {
        System.getProperty("shots").ifEmpty { return }
        val lake = File("/tmp/art/lake.png").takeIf { it.exists() } ?: return
        suspend fun Stage.open(e: Editor) {
            e.open(lake.path, "Lake poster.png")
            until("the lake") { e.picture?.width != 600 }
            run(200)
            until("all pages") { e.pages.shownFactor == e.view.factor }
        }
        fun Editor.part(x: Double) = picture!!.width * x
        editing(density = 2f, on = false) { e ->
            open(e)
            e.pick(Tool.Symmetry); run(200); shot("E46RulerOff")
            val r = e.rulers
            r.toggle(true)
            r.add(true, e.part(.05)); r.add(false, e.picture!!.height * .925); run(200)
            r.lock(r.guides.first { !it.vertical })
            drag(corner + Offset(10f, 440f), corner + Offset(401f, 440f), lift = false); run(100); shot("E47GuideDrag")
            touch(PointerEventType.Release, corner + Offset(401f, 440f) to false); run(200)
            r.open = r.guides.last { it.vertical }; run(300); shot("E48GuideEdit"); r.open = null
            r.cornerOpen = true; r.set { copy(unit = RulerUnit.Mm) }; run(300); shot("E4BRulerUnits"); r.cornerOpen = false; r.set { copy(unit = RulerUnit.Px) }
            e.start(app.brushflow.editor.ColumnsTask(e)); run(400); shot("E49GuideColumns"); until("tried") { r.preview.size > 8 }; shot("E49GuideColumns"); e.cancelTask()
            e.pick(Tool.Brush); e.view = e.view.copy(turn = 24f); run(200); shot("RulerTurned")
        }
        editing(density = 2f, light = true) { e ->
            open(e)
            e.pick(Tool.Symmetry); e.rulers.add(true, e.part(.05)); run(200)
            drag(corner + Offset(10f, 440f), corner + Offset(401f, 440f), lift = false); run(100); shot("HE47GuideDrag")
        }
        editing(wide = 800, high = 1280, density = 2f) { e ->
            open(e)
            e.pick(Tool.Symmetry); e.rulers.add(true, e.part(.05)); run(200)
            drag(Offset(34f, 400f), Offset(400f, 560f), lift = false); run(100); shot("G17Rulers")
        }
    }
}
