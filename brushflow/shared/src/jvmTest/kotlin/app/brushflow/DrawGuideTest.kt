package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import app.brushflow.editor.DrawGuide
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.GuideKind
import app.brushflow.editor.GuideShape
import app.brushflow.editor.Mirror
import app.brushflow.editor.Spot
import app.brushflow.editor.Tool
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Grids, perspective and symmetry: their lines and what they do to a stroke. */
class DrawGuideTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {})
    private val corner = Offset(122f, 86f)
    private val size = Size(600f, 400f)

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, light: Boolean = false, w: Int = 600, h: Int = 400, play: suspend Stage.(Editor) -> Unit) =
        RustEngine().use { engine ->
            val e = Editor(engine, uiScope)
            onStage(wide, high, density, { BrushFlowTheme(light) { EditorScreen(e, nowhere) } }) {
                run(100)
                e.create("Test", w, h)
                until("a new picture") { e.picture != null && e.pages.shownFactor > 0 }
                e.command("layer.new.layer")
                until("a layer") { e.picture!!.layers.size == 2 }
                e.set(Tool.Brush) { copy(size = 6f, opacity = 100f, smoothing = 0f) }
                play(e)
            }
        }

    private fun Editor.on(x: Float, y: Float) = corner + view.toScreen(Offset(x, y))

    /** Left, top, right and bottom of what is painted. */
    private suspend fun Stage.painted(e: Editor): List<Double> {
        until("paint") { (e.picture!!.active!!.bounds.getOrNull(2) ?: 0.0) > 0 }
        run(100)
        return e.picture!!.active!!.bounds.let { listOf(it[0], it[1], it[0] + it[2], it[1] + it[3]) }
    }

    private fun near(want: List<Double>, got: List<Double>, by: Double = 2.5) = assertTrue(want.zip(got).all { (a, b) -> abs(a - b) <= by }, "wanted $want, got $got")

    @Test
    fun crossingsLieOnTheLines() {
        fun away(p: Offset, l: Pair<Offset, Offset>): Float {
            val d = l.second - l.first
            return abs((p.x - l.first.x) * d.y - (p.y - l.first.y) * d.x) / hypot(d.x, d.y)
        }
        for (g in listOf(DrawGuide(GuideKind.Grid, 50f), DrawGuide(GuideKind.Isometric, 50f), DrawGuide(GuideKind.Isometric, 40f, turn = 17f), DrawGuide(GuideKind.Perspective), DrawGuide(GuideKind.Perspective, points = DrawGuide.Three))) {
            val s = GuideShape(g, size)
            val lines = s.lines()
            assertTrue(lines.size in 8..200, "${g.kind}: ${lines.size}")
            for (l in lines) for (p in l.toList()) assertTrue(p.x in -.1f..600.1f && p.y in -.1f..400.1f, "$p")
            for (p in listOf(Offset(203f, 141f), Offset(410f, 288f), Offset(333f, 60f))) {
                val c = s.crossing(p)
                assertTrue(lines.count { away(c, it) < .6f } >= 2, "${g.kind}: $c is not where two lines cross")
            }
        }
        // A crossing is the nearest there is.
        assertEquals(Offset(350f, 150f), GuideShape(DrawGuide(GuideKind.Grid, 50f), size).crossing(Offset(328f, 170f)))
    }

    @Test
    fun aShakyLineRunsStraight() = editing { e ->
        e.guide.set { copy(kind = GuideKind.Grid, size = 50f) }
        drag(listOf(e.on(100f, 120f), e.on(200f, 126f), e.on(300f, 112f), e.on(420f, 124f)))
        near(listOf(97.0, 117.0, 423.0, 123.0), painted(e))
        e.undo(); run(200)
        // To the nearest crossing at both ends.
        e.guide.set { copy(snap = true) }
        drag(e.on(108f, 141f), e.on(411f, 160f))
        near(listOf(97.0, 147.0, 403.0, 153.0), painted(e))
        e.undo(); run(200)
        // Towards the vanishing point in the middle.
        e.guide.set { copy(kind = GuideKind.Perspective, points = listOf(Spot(.5f, .5f)), snap = false) }
        drag(e.on(100f, 100f), e.on(210f, 140f))
        painted(e).let { b -> assertEquals(.5, (b[3] - b[1] - 6) / (b[2] - b[0] - 6), .04) }
        e.undo(); run(200)
        // A tool that isn't steered goes its own way, and so does everything once the guide is away.
        e.guide.toggle(GuideKind.Perspective)
        assertNull(e.guide.now.kind)
        drag(listOf(e.on(100f, 120f), e.on(200f, 160f), e.on(300f, 100f)))
        painted(e).let { b -> assertTrue(b[3] - b[1] > 50) }
    }

    @Test
    fun strokesAreRepeated() = editing { e ->
        for ((m, want) in listOf(
            Mirror.Vertical to listOf(97.0, 97.0, 503.0, 103.0), Mirror.Horizontal to listOf(97.0, 97.0, 153.0, 303.0), Mirror.Quadrant to listOf(97.0, 97.0, 503.0, 303.0),
        )) {
            e.guide.set { copy(kind = GuideKind.Symmetry, mirror = m) }
            drag(e.on(100f, 100f), e.on(150f, 100f))
            near(want, painted(e))
            e.undo()
            until("undone") { (e.picture!!.active!!.bounds.getOrNull(2) ?: 0.0) == 0.0 }
        }
        // Undo keeps the symmetry, and a curved one works too.
        e.guide.set { copy(mirror = Mirror.Wave) }
        drag(e.on(100f, 100f), e.on(150f, 100f))
        painted(e).let { b -> assertTrue(b[2] > 400, "$b") }
        e.undo(); run(200)
        e.guide.set { copy(assist = false) }
        drag(e.on(100f, 100f), e.on(150f, 100f))
        near(listOf(97.0, 97.0, 153.0, 103.0), painted(e))
    }

    @Test
    fun handlesMoveTheGuideAndDoNotPaint() = editing { e ->
        e.guide.set { copy(kind = GuideKind.Symmetry) }
        e.pick(Tool.Symmetry)
        run(200)
        drag(e.on(300f, 200f), e.on(200f, 150f))
        run(200)
        assertEquals(1 / 3f, e.guide.now.centre.x, .01f)
        assertEquals(.375f, e.guide.now.centre.y, .01f)
        assertEquals(0.0, e.picture!!.active!!.bounds.getOrNull(2) ?: 0.0)
        // Beside the handles the brush paints, repeated around the new middle.
        drag(e.on(60f, 300f), e.on(100f, 300f))
        near(listOf(57.0, 297.0, 343.0, 303.0), painted(e))
        e.pick(Tool.Ruler)
        run(100)
        drag(e.on(100f, 100f), e.on(400f, 100f))
        until("a measure") { e.measure != null }
        assertEquals(300f, e.measure!!.let { (a, b) -> (b - a).getDistance() }, 1f)
    }

    @Test
    fun boards() {
        System.getProperty("shots").ifEmpty { return }
        for (light in listOf(false, true)) editing(density = 2f, light = light, w = 3000, h = 2000) { e ->
            val h = if (light) "H" else ""
            e.pick(Tool.Perspective); e.guide.set { copy(kind = GuideKind.Perspective) }; run(300); shot("${h}S09Guides")
            e.pick(Tool.Isometric); e.guide.set { copy(kind = GuideKind.Isometric) }; run(300); shot("${h}E45Isometric")
            e.pick(Tool.Symmetry); e.guide.set { copy(kind = GuideKind.Symmetry, mirror = Mirror.Radial) }
            e.set(Tool.Brush) { copy(size = 24f, opacity = 100f) }
            run(200)
            drag(listOf(e.on(1500f, 850f), e.on(1360f, 600f), e.on(1500f, 300f)).map { corner + (it - corner) / 2f })
            run(400); shot("${h}E44Symmetry")
        }
        editing(wide = 800, high = 1280, density = 2f, w = 3000, h = 2000) { e ->
            e.pick(Tool.Perspective); e.guide.set { copy(kind = GuideKind.Perspective) }; run(300); shot("GuidesUpright")
            assertNotNull(e.guide.shape)
        }
    }
}
