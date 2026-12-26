package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.brushflow.ui.LocalFont
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.style
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Something on the picture that a moved layer can line up with, from [start] to [end] on one axis and [low] to [high] across it. */
data class Neighbour(val name: String, val start: Float, val end: Float, val low: Float, val high: Float) {
    val middle get() = (start + end) / 2
}

/** Equal gaps next to a moved layer: each from its first to its second place along the axis, [across] on the other one. */
data class Gap(val from: Float, val to: Float, val across: Float)

/** Why a layer stays where it is on one axis. [shift] brings it there. */
data class Fit(val shift: Float, val label: String, val line: Line? = null, val gaps: List<Gap> = emptyList()) {
    /** A place on the axis and what it runs along on the other one. */
    data class Line(val at: Float, val low: Float, val high: Float)
}

/** Finds what a box can line up with on one axis. */
object SmartGuides {
    /** All fits within [near] of where the box is, the closest first. Of equally close ones, the more telling is first. */
    fun fits(box: Neighbour, others: List<Neighbour>, guides: List<Float>, whole: Float, across: Float, near: Float): List<Fit> = buildList {
        val mine = listOf(box.start, box.middle, box.end)
        gaps(box, others)?.let { all -> addAll(all.filter { abs(it.shift) <= near }) }
        for (g in guides) for (m in mine) if (abs(g - m) <= near) add(Fit(g - m, "Guide"))
        fun meet(at: Float, m: Float, name: String, low: Float, high: Float) {
            if (abs(at - m) <= near) add(Fit(at - m, name, Fit.Line(at, min(low, box.low), max(high, box.high))))
        }
        meet(whole / 2, box.middle, "Centre", 0f, across)
        meet(0f, box.start, "Edge", 0f, across)
        meet(whole, box.end, "Edge", 0f, across)
        for (o in others) {
            for (at in listOf(o.start, o.end)) for (m in listOf(box.start, box.end)) meet(at, m, "${o.name} edge", o.low, o.high)
            meet(o.middle, box.middle, "${o.name} centre", o.low, o.high)
        }
    }.withIndex().sortedWith(compareBy({ abs(it.value.shift).roundToInt() }, { it.index })).map { it.value }

    /** Places where the gaps to the neighbours in the same row are the same. */
    private fun gaps(box: Neighbour, others: List<Neighbour>): List<Fit>? {
        val row = others.filter { it.low < box.high && it.high > box.low }.sortedBy { it.start }
        if (row.size < 2) return null
        val size = box.end - box.start
        fun level(vararg all: Neighbour) = (max(box.low, all.maxOf { it.low }) + min(box.high, all.minOf { it.high })) / 2
        val out = ArrayList<Fit>()
        for ((a, b) in row.zipWithNext()) {
            val gap = b.start - a.end
            if (gap <= 0) continue
            val y = level(a, b)
            fun fit(start: Float, vararg g: Gap) = out.add(Fit(start - box.start, "Equal gaps", gaps = g.toList()))
            // After both, before both, and in the middle of the two.
            if (row.none { it !== b && it.start < b.end + gap + size && it.end > b.end }) fit(b.end + gap, Gap(a.end, b.start, y), Gap(b.end, b.end + gap, y))
            if (row.none { it !== a && it.end > a.start - gap - size && it.start < a.start }) fit(a.start - gap - size, Gap(a.start - gap, a.start, y), Gap(a.end, b.start, y))
            if (gap > size) ((gap - size) / 2).let { g -> fit(a.end + g, Gap(a.end, a.end + g, y), Gap(b.start - g, b.start, y)) }
        }
        return out
    }

    /** From the box to the nearest thing beside it on this axis: a guide, a layer in the same row or the picture's edge. */
    fun nearest(box: Neighbour, others: List<Neighbour>, guides: List<Float>, whole: Float): Pair<Float, Float>? {
        val row = others.filter { it.low < box.high && it.high > box.low }
        val before = (guides + row.map { it.end } + 0f).filter { it < box.start }.maxOrNull()?.let { it to box.start }
        val after = (guides + row.map { it.start } + whole).filter { it > box.end }.minOrNull()?.let { box.end to it }
        return listOfNotNull(before, after).minByOrNull { it.second - it.first }
    }
}

/** A layer under the finger of the Move tool. */
class LayerMove(private val e: Editor) {
    /** What is shown while it moves: the box in the picture, what holds it on each axis and the finger on the screen. */
    class Shown(val box: Rect, val x: Fit?, val y: Fit?, val toX: Pair<Float, Float>?, val toY: Pair<Float, Float>?)

    var shown by mutableStateOf<Shown?>(null)
        private set

    /** Lining up with other things, as chosen. [free] turns it off for one move. */
    var snap by mutableStateOf(true)
    var free by mutableStateOf(false)
    var buzz: () -> Unit = {}

    private var box: Rect? = null
    private var others = emptyList<Pair<String, Rect>>()
    private var began = false
    private var last = 0 to 0
    private var held: Pair<Fit?, Fit?> = null to null

    /** What moves now: the selected layers, or the part of them that is selected. */
    fun boxNow(): Rect? {
        val p = e.picture ?: return null
        val all = p.layers.filter { it.selected || it.id == p.activeLayer }.mapNotNull { rectOf(it.bounds) }
        if (all.isEmpty()) return null
        val whole = Rect(all.minOf { it.left }, all.minOf { it.top }, all.maxOf { it.right }, all.maxOf { it.bottom })
        return p.selectionBounds?.takeIf { p.hasSelection }?.let(::rectOf)?.intersect(whole)?.takeIf { it.width > 0 && it.height > 0 } ?: whole
    }

    fun down() {
        val p = e.picture ?: return
        box = boxNow()
        others = p.layers.filter { it.visible && !it.selected && it.id != p.activeLayer && it.kind != "Group" && it.adjustment == null }
            .mapNotNull { l -> rectOf(l.bounds)?.takeIf { it.left > 0 || it.top > 0 || it.right < p.width || it.bottom < p.height }?.let { l.name to it } }
        began = false
        last = 0 to 0
        held = null to null
    }

    fun move(by: Offset, dp: Float) {
        val p = e.picture ?: return
        if (!began && by.getDistance() * e.view.scale < 4 * dp) return
        began = true
        val b = box
        var dx = by.x.roundToInt()
        var dy = by.y.roundToInt()
        if (b != null) {
            val at = b.translate(dx.toFloat(), dy.toFloat())
            val lined = snap && !free && e.habits.smartGuides
            fun fit(vertical: Boolean): Fit? {
                if (!lined) return null
                val whole = e.rulers.length(vertical).toFloat()
                val all = SmartGuides.fits(at.on(vertical), others.map { it.second.on(vertical, it.first) }, guides(vertical), whole, e.rulers.length(!vertical).toFloat(), 12 * dp / e.view.scale)
                val now = if (vertical) held.first else held.second
                // It takes 8 to catch and 12 to let go.
                return all.firstOrNull { now != null && it.label == now.label && it.line?.at == now.line?.at && it.gaps == now.gaps }
                    ?: all.firstOrNull { abs(it.shift) * e.view.scale <= 8 * dp }
            }
            val x = fit(true)
            val y = fit(false)
            dx += x?.shift?.roundToInt() ?: 0
            dy += y?.shift?.roundToInt() ?: 0
            if (x != null && held.first == null || y != null && held.second == null) buzz()
            held = x to y
            val now = b.translate(dx.toFloat(), dy.toFloat())
            fun beside(vertical: Boolean) = SmartGuides.nearest(now.on(vertical), others.map { it.second.on(vertical, it.first) }, guides(vertical), e.rulers.length(vertical).toFloat())
            shown = Shown(now, x, y, if (x?.gaps.isNullOrEmpty()) beside(true) else null, if (y?.gaps.isNullOrEmpty()) beside(false) else null)
        }
        if (dx to dy == last) return
        last = dx to dy
        // Back where it began is no step at all, so there would be nothing to take back.
        if (dx == 0 && dy == 0) e.dropLive() else show(false)
    }

    /** True when a layer was moved, false for a tap. */
    fun up(): Boolean {
        val moved = began
        if (began) if (last == 0 to 0) e.dropLive() else show(true)
        end()
        return moved
    }

    fun cancel() {
        if (began) e.dropLive()
        end()
    }

    private fun end() {
        began = false
        shown = null
        free = false
    }

    /** Puts what moves at a typed place. */
    fun place(vertical: Boolean, at: Double) {
        val b = boxNow() ?: return
        val by = (at - if (vertical) b.left else b.top).roundToInt()
        if (by != 0) e.command("brushflow.move") { put("dx", if (vertical) by else 0); put("dy", if (vertical) 0 else by) }
    }

    private fun show(final: Boolean) = e.live("brushflow.move", buildJsonObject { put("dx", last.first); put("dy", last.second) }, final)

    private fun guides(vertical: Boolean) =
        if (e.rulers.choice.lines) e.rulers.guides.filter { it.vertical == vertical }.map { it.at.toFloat() } else emptyList()

    private fun rectOf(b: List<Double>) = if (b.size < 4 || b[2] <= 0 || b[3] <= 0) null else Rect(b[0].toFloat(), b[1].toFloat(), (b[0] + b[2]).toFloat(), (b[1] + b[3]).toFloat())
}

/** A box as one axis sees it: along x for [vertical] lines. */
private fun Rect.on(vertical: Boolean, name: String = "") = if (vertical) Neighbour(name, left, right, top, bottom) else Neighbour(name, top, bottom, left, right)

/** Lines, gaps and distances around a layer that is being moved, and the name of what holds it above the finger. */
@Composable
fun MoveView(e: Editor) {
    val s = e.move.shown ?: return
    val p = LocalPalette.current
    val texts = rememberTextMeasurer(32)
    val big = style(16, Strong).copy(fontFamily = LocalFont.current, color = p.onAccent)
    val small = style(13, Strong).copy(fontFamily = LocalFont.current, color = Ink)
    Canvas(Modifier.fillMaxSize()) {
        val v = e.view
        val frame = Path().apply {
            listOf(s.box.topLeft, s.box.topRight, s.box.bottomRight, s.box.bottomLeft).map(v::toScreen).forEachIndexed { i, c -> if (i == 0) moveTo(c.x, c.y) else lineTo(c.x, c.y) }
            close()
        }
        drawPath(frame, Ink.copy(alpha = .35f), style = Stroke(4.dp.toPx()))
        drawPath(frame, Cream, style = Stroke(2.5.dp.toPx()))
        for ((vertical, fit) in listOf(true to s.x, false to s.y)) {
            fun at(along: Float, across: Float) = v.toScreen(if (vertical) Offset(along, across) else Offset(across, along))
            fit?.line?.let { l ->
                val a = at(l.at, l.low)
                val b = at(l.at, l.high)
                val out = (b - a) / (b - a).getDistance().coerceAtLeast(.01f) * 28.dp.toPx()
                drawLine(Distance, a - out, b + out, 2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(10.dp.toPx(), 6.dp.toPx())))
            }
            for (g in fit?.gaps.orEmpty()) span(e, vertical, at(g.from, g.across), at(g.to, g.across), g.to - g.from, texts, small)
            (if (vertical) s.toX else s.toY)?.let { (a, b) ->
                val across = if (vertical) s.box.center.y else s.box.center.x
                span(e, vertical, at(a, across), at(b, across), b - a, texts, small)
            }
        }
        val c = e.finger ?: return@Canvas
        fingerMark(c)
        val r = e.rulers
        // Gaps say most, then what the picture itself gives, then other layers.
        val best = listOf(true to s.x, false to s.y).filter { it.second != null }.minByOrNull { (_, f) -> listOf("Equal gaps", "Guide", "Centre", "Edge").indexOf(f!!.label).let { if (it < 0) 9 else it } }
        val name = when {
            best == null -> r.placeText(true, s.box.left.toDouble()) + " · " + r.placeText(false, s.box.top.toDouble())
            best.second!!.gaps.isNotEmpty() -> best.second!!.gaps[0].let { "Equal gaps · " + r.distanceText(best.first, (it.to - it.from).toDouble()) }
            else -> best.second!!.label
        }
        above(texts.measure(name, big), c)
    }
}

/** A pink line between two things, with how far apart they are beside it. */
private fun DrawScope.span(e: Editor, vertical: Boolean, a: Offset, b: Offset, length: Float, texts: TextMeasurer, style: TextStyle) {
    val far = (b - a).getDistance()
    if (far < 2) return
    val dir = (b - a) / far
    val tick = Offset(-dir.y, dir.x) * 6.dp.toPx()
    val w = 2.5.dp.toPx()
    drawLine(Distance, a, b, w)
    drawLine(Distance, a - tick, a + tick, w)
    drawLine(Distance, b - tick, b + tick, w)
    val t = texts.measure(e.rulers.distanceText(vertical, length.toDouble()).removeSuffix(" px"), style)
    // Beside the line, so the line can be short.
    val level = abs(dir.x) > abs(dir.y)
    pill(t, (a + b) / 2f + if (level) Offset(0f, -24.dp.toPx()) else Offset(t.size.width / 2 + 25.dp.toPx(), 0f), Distance, 9.dp.toPx(), 4.dp.toPx(), 11.dp.toPx())
}

private val Ink = Color(0xFF1B1E25)
private val Cream = Color(0xFFFDF6E6)
