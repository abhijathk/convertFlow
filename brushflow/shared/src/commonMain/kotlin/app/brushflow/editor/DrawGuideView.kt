package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.brushflow.icons.Ground
import app.brushflow.icons.ToolIcon
import app.brushflow.icons.ToolIcons
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalFont
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Swatch
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.style
import app.brushflow.ui.tap
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.roundToInt

// --- on the picture ---

private val Accent = Color(0xFFFFC53D)
private val Dark = Color(0xFF292D37)

/** The lines of the drawing guide, and its handles while Guides is in hand. */
@Composable
fun DrawGuideView(e: Editor) {
    val texts = rememberTextMeasurer(8)
    val style = style(13, Strong).copy(fontFamily = LocalFont.current, color = Dark)
    val line = e.measure
    if (e.guide.now.kind == null && line == null || e.picture == null) return
    Canvas(Modifier.fillMaxSize()) {
        val g = e.guide.now
        val s = e.guide.shape ?: return@Canvas
        if (g.kind != null && !e.focus) {
            val v = e.view
            // Lines closer than 6 on the screen would only be a tint, so then every second, fourth … is drawn.
            var every = 1
            while (every < 4096 && g.size * every * v.scale < 6.dp.toPx()) every *= 2
            val colour = (colourOf(g.colour) ?: Color(0xFFB06F00)).copy(alpha = g.look.opacity / 100)
            val wide = g.look.thickness.dp.toPx()
            val dash = if (g.kind == GuideKind.Symmetry && g.mirror != Mirror.Wave) PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 5.dp.toPx())) else null
            val ends = s.lines(every).flatMap { (a, b) -> listOf(v.toScreen(a), v.toScreen(b)) }
            drawPoints(ends, PointMode.Lines, colour, wide, if (g.mirror == Mirror.Wave) StrokeCap.Round else StrokeCap.Butt, dash)
            s.horizon()?.let { (a, b) -> drawLine(colour, v.toScreen(a), v.toScreen(b), wide * 1.75f) }
        }
        if (e.tool.group == Group.Guides && !e.focus) for (h in handles(e)) {
            drawCircle(Color.Black.copy(alpha = .3f), 12.dp.toPx(), h.at + Offset(0f, 1.dp.toPx()))
            drawCircle(if (h.off) Dark else Accent, 11.dp.toPx(), h.at)
            drawCircle(if (h.off) Accent else Color(0xFFFDF6E6), 11.dp.toPx(), h.at, style = Stroke(2.5.dp.toPx()))
        }
        if (line != null && e.tool.group == Group.Guides) {
            val (a, b) = line.first to line.second
            val from = e.view.toScreen(a)
            val to = e.view.toScreen(b)
            drawLine(Dark.copy(alpha = .7f), from, to, 4.5.dp.toPx(), StrokeCap.Round)
            drawLine(Accent, from, to, 2.5.dp.toPx(), StrokeCap.Round)
            for (p in listOf(from, to)) {
                drawCircle(Dark.copy(alpha = .7f), 7.dp.toPx(), p)
                drawCircle(Accent, 5.5.dp.toPx(), p)
            }
            val t = texts.measure(e.rulers.distanceText(true, (b - a).getDistance().toDouble()) + " · ${degrees(a, b)}", style)
            pill(t, (from + to) / 2f - Offset(0f, 26.dp.toPx()), Accent, 9.dp.toPx(), 4.dp.toPx(), 11.dp.toPx())
        }
    }
}

/** The angle of a line as people read it: counter-clockwise from the right. */
internal fun angleOf(a: Offset, b: Offset) = (atan2(a.y - b.y, b.x - a.x) * 180 / PI).toFloat()
private fun degrees(a: Offset, b: Offset) = "${number(angleOf(a, b)).toString().removeSuffix(".0").replace('-', '−')}°"

/** Something of the guide a finger can drag. [off] is one whose real place is beyond the screen: it waits at the edge. */
class GuideHandle(val at: Offset, val off: Boolean, val point: Int)

private const val CENTRE = -1
private const val TURN = -2

fun DrawScope.handles(e: Editor) = handles(e, 1.dp.toPx())

private fun handles(e: Editor, dp: Float): List<GuideHandle> {
    val g = e.guide.now
    val s = e.guide.shape ?: return emptyList()
    val v = e.view
    fun one(p: Offset, i: Int): GuideHandle {
        val at = v.toScreen(p)
        val edge = (if (e.rulers.shown) 48 else 34) * dp
        val inside = Offset(at.x.coerceIn(edge, maxOf(edge, v.screen.width - 34 * dp)), at.y.coerceIn(edge, maxOf(edge, v.screen.height - 34 * dp)))
        return GuideHandle(inside, inside != at, i)
    }
    return when (g.kind) {
        null -> emptyList()
        GuideKind.Perspective -> s.points.mapIndexed { i, p -> one(p, i) }
        else -> {
            val c = one(s.centre, CENTRE)
            val up = GuideShape.way(g.turn - 90) * (84 * dp / v.scale)
            listOf(c) + if (c.off) emptyList() else listOf(GuideHandle(v.toScreen(s.centre + up), false, TURN))
        }
    }
}

/** Takes a touch on a handle of the drawing guide. */
internal suspend fun AwaitPointerEventScope.guideTouch(e: Editor, first: PointerInputChange): Boolean {
    if (e.tool.group != Group.Guides || e.tool == Tool.Ruler || e.task != null) return false
    val dp = 1.dp.toPx()
    val h = handles(e, dp).filter { (it.at - first.position).getDistance() < 24 * dp }.minByOrNull { (it.at - first.position).getDistance() } ?: return false
    first.consume()
    val s = e.guide.shape ?: return false
    val size = s.size
    val from = if (h.point >= 0) s.points[h.point] else s.centre
    val began = e.view.toPicture(first.position)
    while (true) {
        val c = awaitPointerEvent().changes.firstOrNull { it.id == first.id } ?: break
        c.consume()
        if (!c.pressed) break
        val now = e.view.toPicture(c.position)
        if (h.point == TURN) {
            val a = GuideShape.angle(now - from) + 90
            val near = (a / 15).roundToInt() * 15f
            val to = if (abs(a - near) < 3) near else a.roundToInt().toFloat()
            e.guide.set { copy(turn = ((to % 360) + 540) % 360 - 180) }
            continue
        }
        var p = from + now - began
        val near = 8 * dp / e.view.scale
        fun on(v: Float, to: List<Float>) = to.firstOrNull { abs(it - v) < near } ?: v
        if (h.point == CENTRE) p = Offset(on(p.x, listOf(size.width / 2)), on(p.y, listOf(size.height / 2)))
        else {
            // Two points of one house lie at eye level. The other one brings its level along.
            val level = s.points.filterIndexed { i, _ -> i != h.point && i < 2 && h.point < 2 }.map { it.y }
            p = Offset(on(p.x, listOf(size.width / 2)), on(p.y, level + size.height / 2))
        }
        val spot = Spot(p.x / size.width, p.y / size.height)
        e.guide.set { if (h.point == CENTRE) copy(centre = spot) else copy(points = points.mapIndexed { i, o -> if (i == h.point) spot else o }) }
    }
    return true
}

// --- the panel ---

/** The four drawing guides as buttons. The lit one is shown; a tap on it puts it away. */
@Composable
internal fun GuideKinds(e: Editor, all: List<GuideKind> = GuideKind.entries) = Grid(all, 2) { k, m ->
    Choice(k.label, m, on = e.guide.now.kind == k) {
        e.guide.toggle(k)
        e.pick(when (k) {
            GuideKind.Grid -> Tool.Grid2d
            GuideKind.Isometric -> Tool.Isometric
            GuideKind.Perspective -> Tool.Perspective
            GuideKind.Symmetry -> Tool.Symmetry
        })
    }
}

/** The settings of the drawing guide that is shown. */
@Composable
internal fun GuideSettings(e: Editor) {
    val d = e.guide
    val g = d.now
    @Composable
    fun lines() {
        ValueSlider("Line opacity", g.look.opacity, 5f..100f) { v -> d.look { copy(opacity = v.roundToInt().toFloat()) } }
        ValueSlider("Line thickness", g.look.thickness, 1f..6f, text = { "${number(it).toString().removeSuffix(".0")} px" }) { v -> d.look { copy(thickness = (v * 2).roundToInt() / 2f) } }
    }
    @Composable
    fun colours() {
        Heading("Line colour")
        Grid(listOf("Amber" to "#b06f00", "Blue" to "#24365e", "Teal" to "#2f8f94", "Red" to "#e0483e"), 4) { (name, hex), m ->
            Row(m, Arrangement.Start) { Swatch(colourOf(hex)!!, g.colour == hex, name) { d.set { copy(colour = hex) } } }
        }
    }
    when (g.kind) {
        GuideKind.Symmetry -> {
            Heading("Kind")
            Grid(Mirror.entries, 2) { k, m -> Choice(k.label, m, on = g.mirror == k) { d.set { copy(mirror = k) } } }
            val shape = d.shape
            g.mirror.parts?.let { r ->
                ValueSlider("Segments", shape?.count?.toFloat() ?: 2f, r.first.toFloat()..r.last.toFloat(), text = { it.roundToInt().toString() }) { v -> d.set { copy(parts = v.roundToInt()) } }
            }
            ValueSlider("Turn", g.turn, -180f..180f, text = { "${it.roundToInt()}°".replace('-', '−') }) { v -> d.set { copy(turn = v.roundToInt().toFloat()) } }
            if (g.mirror.parts != null) Toggle("Mirror each part", g.mirror == Mirror.Mandala) { on -> d.set { copy(mirror = if (on) Mirror.Mandala else Mirror.Radial) } }
            Toggle("Assisted drawing", g.assist) { on -> d.set { copy(assist = on) } }
            Heading("Centre")
            Place(e)
            Heading("Lines")
            lines()
            colours()
        }
        GuideKind.Perspective -> {
            Heading("Perspective")
            Grid(listOf("1 point" to DrawGuide.One, "2 points" to DrawGuide.Two, "3 points" to DrawGuide.Three), 3) { (name, p), m ->
                Choice(name, m, on = g.points.size == p.size) { if (g.points.size != p.size) d.set { copy(points = p) } }
            }
            lines()
            Heading("Assist")
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Choice("Follow guide", Modifier.weight(1f), on = g.assist) { d.set { copy(assist = !assist) } }
                Choice("Snap to grid", Modifier.weight(1f), on = g.snap) { d.set { copy(snap = !snap) } }
            }
            Steers(e)
            colours()
        }
        GuideKind.Grid, GuideKind.Isometric -> {
            ValueSlider("Grid size", g.size, 8f..1000f, curve = 2.6f, text = { "${it.roundToInt()} px" }) { v -> d.set { copy(size = v.roundToInt().toFloat()) } }
            lines()
            Toggle("Assisted drawing", g.assist) { on -> d.set { copy(assist = on) } }
            Toggle("Snap to grid", g.snap) { on -> d.set { copy(snap = on) } }
            Measuring(e)
            Steers(e)
            ValueSlider("Turn", g.turn, -90f..90f, text = { "${it.roundToInt()}°".replace('-', '−') }) { v -> d.set { copy(turn = v.roundToInt().toFloat()) } }
            colours()
        }
        null -> Unit
    }
}

@Composable
private fun Place(e: Editor) = Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
    val g = e.guide.now
    NumberField("X", g.centre.x * 100, Modifier.weight(1f), "%") { v -> e.guide.set { copy(centre = centre.copy(x = v / 100)) } }
    NumberField("Y", g.centre.y * 100, Modifier.weight(1f), "%") { v -> e.guide.set { copy(centre = centre.copy(y = v / 100)) } }
}

/** Which tools follow the guide. */
@Composable
private fun Steers(e: Editor) {
    Heading("Guides steer")
    val p = LocalPalette.current
    val g = e.guide.now
    val icons = mapOf(Steered.Brush to ToolIcons.Brush, Steered.Erase to ToolIcons.Erase, Steered.Select to ToolIcons.Select, Steered.Shape to ToolIcons.Shape, Steered.Mask to ToolIcons.Mask)
    Grid(Steered.entries, 5, 4.dp) { s, m ->
        val on = s in g.steers
        val ink = if (on) p.onAccent else p.text
        Column(
            m.height(58.dp).clip(RoundedCornerShape(14.dp)).background(if (on) p.accent else p.control)
                .tap(s.label) { e.guide.set { copy(steers = if (on) steers - s else steers + s) } }.semantics { selected = on }.padding(top = 6.dp),
            Arrangement.spacedBy(3.dp), Alignment.CenterHorizontally,
        ) {
            ToolIcon(icons.getValue(s), ink, 25.dp, ground = if (on) Ground.Active else Ground.Panel)
            Label(s.label, size = 12, weight = FontWeight.SemiBold, colour = ink)
        }
    }
}

/** A line laid on the picture to measure with. */
@Composable
internal fun Measuring(e: Editor) {
    Heading("Ruler")
    val line = e.measure
    if (line != null) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        val (a, b) = line
        val long = (b - a).getDistance()
        PlaceField(e, "Measure", e.rulers.distanceText(true, long.toDouble()), Modifier.weight(1f)) { t ->
            val to = e.rulers.distance(true, t)?.takeIf { it > 0 }?.toFloat()
            if (to != null && long > 0) e.measured(a, a + (b - a) * (to / long))
            to != null
        }
        NumberField("Angle", angleOf(a, b), Modifier.weight(1f), "°") { v -> e.measured(a, a + GuideShape.way(-v) * long) }
    }
    Grid(listOf("Ruler Tool", "Straighten to ruler", "Record Measurements", "Clear ruler"), 2) { name, m ->
        Choice(name, m, on = name == "Ruler Tool" && e.tool == Tool.Ruler, enabled = name == "Ruler Tool" || line != null) {
            when (name) {
                "Ruler Tool" -> { e.pick(Tool.Ruler); e.say("Drag from one place to another") }
                "Straighten to ruler" -> { e.command("image.analysis.straightenLayer"); e.clearMeasure() }
                "Record Measurements" -> { e.command("image.analysis.recordMeasurements"); e.say("Recorded in the Measurement Log") }
                else -> e.clearMeasure()
            }
        }
    }
}
