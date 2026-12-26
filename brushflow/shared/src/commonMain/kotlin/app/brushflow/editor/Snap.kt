package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import app.brushflow.engine.StrokePoint
import app.brushflow.icons.Icon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.shade
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/** A clean shape found in a stroke. [knobs] are shown on it. */
class Found(val name: String, val icon: Icon, val outline: Contour) {
    val middle get() = listOf(outline).box!!.center
    val knobs get() = outline.knots.map { it.at }

    /** Turned and scaled so that what was at [from] is at [to]. A line keeps its start, anything else its middle. */
    fun pulled(from: Offset, to: Offset): Found {
        if (name == "Line") return Found(name, icon, Contour(listOf(outline.knots[0], Knot(to)), false))
        val c = middle
        val a = from - c
        val b = to - c
        val n = a.x * a.x + a.y * a.y
        if (n < 1) return this
        val x = (a.x * b.x + a.y * b.y) / n
        val y = (a.x * b.y - a.y * b.x) / n
        fun put(o: Offset) = (o - c).let { c + Offset(it.x * x - it.y * y, it.x * y + it.y * x) }
        return Found(name, icon, outline.copy(knots = outline.knots.map { Knot(put(it.at), put(it.before), put(it.after), it.smooth) }))
    }
}

private fun length(p: List<Offset>) = p.zipWithNext { a, b -> (b - a).getDistance() }.sum()

/** The points where a line really turns: nothing between two of them lies further than [off] from the way between them. */
internal fun corners(p: List<Offset>, off: Float): List<Offset> {
    if (p.size < 3) return p
    val a = p.first()
    val d = p.last() - a
    val n = d.getDistance()
    val far = p.indices.maxBy { i -> (p[i] - a).let { if (n < 1e-3f) it.getDistance() else abs(it.x * d.y - it.y * d.x) / n } }
    val how = (p[far] - a).let { if (n < 1e-3f) it.getDistance() else abs(it.x * d.y - it.y * d.x) / n }
    return if (how <= off || far == 0 || far == p.lastIndex) listOf(a, p.last()) else corners(p.subList(0, far + 1), off).dropLast(1) + corners(p.subList(far, p.size), off)
}

/** Whether the line turns at once at corner [i], and not in a bend: close to it, it already runs the way it runs further on. */
private fun sharp(p: List<Offset>, turns: List<Offset>, i: Int, near: Float): Boolean {
    val c = turns[i]
    val at = p.indexOf(c)
    val before = p.subList(0, at).lastOrNull { (it - c).getDistance() > near } ?: return false
    val after = p.subList(at, p.size).firstOrNull { (it - c).getDistance() > near } ?: return false
    fun turn(a: Offset, b: Offset) = abs(atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y))
    return turn(c - before, after - c) > turn(c - turns[i - 1], turns[i + 1] - c) * .75f
}

/** The ellipse with the same area, middle and spread as the area inside [p]: middle, half axes and turn. */
private fun ellipse(p: List<Offset>): Triple<Offset, Offset, Float>? {
    var area = 0.0; var mx = 0.0; var my = 0.0; var xx = 0.0; var yy = 0.0; var xy = 0.0
    val o = p[0]
    for (i in p.indices) {
        val a = p[i] - o
        val b = p[(i + 1) % p.size] - o
        val c = (a.x * b.y - b.x * a.y).toDouble()
        area += c / 2
        mx += (a.x + b.x) * c / 6
        my += (a.y + b.y) * c / 6
        xx += (a.x * a.x + a.x * b.x + b.x * b.x) * c / 12
        yy += (a.y * a.y + a.y * b.y + b.y * b.y) * c / 12
        xy += (a.x * b.y + 2 * a.x * a.y + 2 * b.x * b.y + b.x * a.y) * c / 24
    }
    if (abs(area) < 1) return null
    mx /= area; my /= area
    val vx = xx / area - mx * mx
    val vy = yy / area - my * my
    val v = xy / area - mx * my
    val mid = (vx + vy) / 2
    val gap = hypot((vx - vy) / 2, v)
    if (mid - gap <= 0) return null
    return Triple(o + Offset(mx.toFloat(), my.toFloat()), Offset((2 * sqrt(mid + gap)).toFloat(), (2 * sqrt(mid - gap)).toFloat()), (atan2(2 * v, vx - vy) / 2).toFloat())
}

private fun round(c: Offset, r: Offset, turn: Float): Contour {
    val base = shapeIn(Tool.Ellipse, Rect(-r.x, -r.y, r.x, r.y), 0f, 0, 0f)[0]
    val (co, si) = cos(turn) to sin(turn)
    fun put(o: Offset) = c + Offset(o.x * co - o.y * si, o.x * si + o.y * co)
    return base.copy(knots = base.knots.map { Knot(put(it.at), put(it.before), put(it.after), true) })
}

/** The clean shape that was meant by a stroke, or null when it is only a mark. */
fun recognise(points: List<Offset>): Found? {
    val p = points.fold(mutableListOf<Offset>()) { all, o -> if (all.isEmpty() || (all.last() - o).getDistance() > .5f) all += o; all }
    if (p.size < 2) return null
    val all = listOf(Contour(p.map { Knot(it) }, false)).box!!
    val size = hypot(all.width, all.height)
    val long = length(p)
    if (size < 12) return null
    val chord = p.last() - p.first()
    val n = chord.getDistance()
    fun off(o: Offset) = (o - p.first()).let { abs(it.x * chord.y - it.y * chord.x) / n }
    if (n > size * .7f && long < n * 1.15f && p.maxOf(::off) < n * .06f) return Found("Line", Lines.Minus, Contour(listOf(Knot(p.first()), Knot(p.last())), false))

    if (n < size * .3f && long > size * 1.6f) {
        val e = ellipse(p)
        val strays = e?.let { (c, r, turn) ->
            sqrt(p.map { o ->
                val d = o - c
                val x = (d.x * cos(turn) + d.y * sin(turn)) / r.x
                val y = (-d.x * sin(turn) + d.y * cos(turn)) / r.y
                (hypot(x, y) - 1).let { it * it }
            }.average()).toFloat()
        } ?: 1f
        // Start where the stroke is furthest from its middle, which is a corner if there are any.
        val c = all.center
        val s = p.indices.maxBy { (p[it] - c).getDistance() }
        val ring = p.drop(s) + p.take(s) + p[s]
        var turns = corners(ring, size * .07f).dropLast(1)
        // Two points where the stroke's ends nearly met are one corner.
        turns = turns.filterIndexed { i, o -> (o - turns[(i + 1) % turns.size]).getDistance() > size * .12f }
        val sharp = turns.size in 3..8
        val straight = if (!sharp) 1f else ring.map { o -> turns.indices.minOf { i -> away(o, turns[i], turns[(i + 1) % turns.size]) } }.average().toFloat() / size
        if (e != null && strays < .13f && (!sharp || strays < .055f || straight > .02f && strays < .1f)) {
            val (m, r, turn) = e
            if (r.y / r.x > .86f) return Found("Circle", Lines.Circle, round(m, ((r.x + r.y) / 2).let { Offset(it, it) }, 0f))
            val square = (turn / (PI.toFloat() / 2)).roundToInt() * (PI.toFloat() / 2)
            return Found("Ellipse", Lines.Circle, round(m, r, if (abs(turn - square) < .12f) square else turn))
        }
        if (sharp && straight < .035f) return when (turns.size) {
            3 -> Found("Triangle", Lines.Triangle, Contour(turns.map { Knot(it) }))
            4 -> rectangle(turns) ?: Found("Four corners", Lines.Square, Contour(turns.map { Knot(it) }))
            else -> Found("Polygon", Lines.Hexagon, Contour(turns.map { Knot(it) }))
        }
        return null
    }
    val turns = corners(p, size * .06f)
    if (turns.size in 3..8 && p.map { o -> (0 until turns.lastIndex).minOf { i -> away(o, turns[i], turns[i + 1]) } }.average() < size * .02f && turns.indices.drop(1).dropLast(1).all { sharp(p, turns, it, size * .03f) })
        return Found("Straight lines", Lines.Spline, Contour(turns.map { Knot(it) }, false))
    return null
}

/** How far [o] is from the way between [a] and [b]. */
private fun away(o: Offset, a: Offset, b: Offset): Float {
    val d = b - a
    val t = ((o - a).let { it.x * d.x + it.y * d.y } / (d.x * d.x + d.y * d.y).coerceAtLeast(1e-6f)).coerceIn(0f, 1f)
    return (a + d * t - o).getDistance()
}

/** Four corners that are nearly square make a true rectangle, upright when it nearly was. */
private fun rectangle(c: List<Offset>): Found? {
    for (i in 0..3) {
        val a = c[(i + 3) % 4] - c[i]
        val b = c[(i + 1) % 4] - c[i]
        if (abs(a.x * b.x + a.y * b.y) / (a.getDistance() * b.getDistance()) > .3f) return null
    }
    val m = c.reduce(Offset::plus) / 4f
    val wide = ((c[1] - c[0]).getDistance() + (c[2] - c[3]).getDistance()) / 2
    val high = ((c[2] - c[1]).getDistance() + (c[3] - c[0]).getDistance()) / 2
    val along = (c[1] - c[0]) + (c[2] - c[3])
    var turn = atan2(along.y, along.x)
    val square = (turn / (PI.toFloat() / 2)).roundToInt() * (PI.toFloat() / 2)
    if (abs(turn - square) < .14f) turn = square
    val even = minOf(wide, high) / maxOf(wide, high) > .88f
    val w = (if (even) (wide + high) / 2 else wide) / 2
    val h = (if (even) (wide + high) / 2 else high) / 2
    val (co, si) = cos(turn) to sin(turn)
    fun put(x: Float, y: Float) = Knot(m + Offset(x * co - y * si, x * si + y * co))
    return Found(if (even) "Square" else "Rectangle", Lines.Square, Contour(listOf(put(-w, -h), put(w, -h), put(w, h), put(-w, h))))
}

/** A stroke that was held at its end. Until the next touch it can be kept as paint, a shape or a selection, clean or as drawn. */
class Snapped(private val e: Editor, val found: Found, private val drawn: List<StrokePoint>, private val command: String, private val params: JsonObject, val size: Float, val colour: Color) {
    var clean by mutableStateOf(true)
        private set
    var keep by mutableStateOf(e.shape.keepAs)
        private set
    var now by mutableStateOf(found)

    /** True while the finger is still down and the shape follows it. */
    var held by mutableStateOf(true)
    var revision = -1L
        private set
    private var done = false

    fun clean(on: Boolean) { clean = on; make() }
    fun keep(k: KeepAs) { keep = k; e.shape.keepAs = k; make() }

    /** Puts the shape in the picture, in place of what the last choice made. */
    fun make() = e.run {
        held = false
        try {
            if (done) e.engine.command("edit.undo")
            done = false
            val line = if (clean) now.outline else null
            when (keep) {
                KeepAs.Paint -> {
                    val points = if (line == null) drawn else {
                        val all = line.points(32)
                        val dense = all.zipWithNext { a, b -> val n = ((b - a).getDistance() / size.coerceAtLeast(4f)).toInt().coerceIn(1, 200); List(n) { a + (b - a) * (it / n.toFloat()) } }.flatten() + all.last()
                        dense.mapIndexed { i, o -> StrokePoint(o.x.toDouble(), o.y.toDouble(), i * 4.0) }
                    }
                    // Smoothing would round the corners again.
                    val how = if (line == null) params else JsonObject(params + ("smoothing" to JsonPrimitive(false)))
                    e.engine.strokeBegin(command, how, points.take(1))
                    e.engine.strokePush(points.drop(1))
                    e.engine.strokeEnd()
                }
                KeepAs.Shape -> {
                    val outline = line ?: outlineOf(e.engine.command("brushflow.fitPath", buildJsonObject {
                        put("points", JsonArray(drawn.map { Offset(it.x.toFloat(), it.y.toFloat()).pair() }))
                        put("tolerance", 2)
                        put("closed", found.outline.closed)
                    })).first()
                    e.engine.command("shape.create", buildJsonObject {
                        val box = listOf(outline).box!!
                        val live = clean && (now.name == "Circle" || now.name == "Ellipse" && outline.knots[0].at.let { it.x == box.center.x || it.y == box.center.y })
                        if (live) {
                            put("kind", "ellipse")
                            put("rect", JsonArray(listOf(box.left, box.top, box.width, box.height).map(::JsonPrimitive)))
                        } else {
                            put("kind", "path")
                            put("path", listOf(outline).json())
                        }
                        put("fill", JsonNull)
                        putJsonObject("stroke") { put("width", size); put("color", colour.hex); put("cap", "round"); put("join", if (clean) "miter" else "round") }
                        put("name", if (clean) now.name else "Drawn shape")
                    })
                }
                KeepAs.Selection -> {
                    val all = line?.points() ?: drawn.map { Offset(it.x.toFloat(), it.y.toFloat()) }
                    e.engine.command("select.lasso", buildJsonObject { put("points", JsonArray(all.map { it.pair() })); put("mode", e.join.id) })
                }
            }
            done = true
        } finally {
            e.strokeDone()
            revision = e.engine.inspect()?.revision ?: -1
        }
    }
}

/** The bar over the picture after a stroke has snapped. */
@Composable
fun SnapBar(e: Editor, modifier: Modifier) {
    val s = e.snapped ?: return
    val p = LocalPalette.current
    // Anything else that happens to the picture settles the choice.
    if (!s.held && s.revision >= 0 && e.picture?.revision != null && e.picture!!.revision != s.revision) return
    val shape = RoundedCornerShape(26.dp)
    Row(modifier.shade(34.dp, 10.dp, .6f, shape).clip(shape).background(p.panel).padding(6.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        Choice(s.found.name, on = s.clean, icon = s.found.icon, side = 14.dp) { s.clean(true) }
        Choice("Freehand", on = !s.clean, icon = Lines.Spline, side = 14.dp) { s.clean(false) }
        Box(Modifier.width(1.dp).height(28.dp).background(p.track))
        Label("Keep as", Modifier.padding(horizontal = 4.dp), colour = p.secondary)
        for (k in KeepAs.entries) Choice(k.name, on = s.keep == k, side = 14.dp, enabled = k != KeepAs.Selection || s.found.outline.closed) { s.keep(k) }
    }
}

fun DrawScope.snapped(e: Editor) {
    val s = e.snapped ?: return
    if (!s.held && (!s.clean || s.revision >= 0 && e.picture?.revision != s.revision)) return
    if (s.held) drawPath(
        listOf(s.now.outline).drawn(e.view::toScreen), s.colour, alpha = .9f,
        style = Stroke((s.size * e.view.scale).coerceAtLeast(1f), cap = StrokeCap.Round, join = if (s.now.outline.knots.any { it.smooth }) StrokeJoin.Round else StrokeJoin.Miter),
    )
    for (k in s.now.knobs) {
        val o = e.view.toScreen(k)
        drawCircle(Color.White, 5.5.dp.toPx(), o)
        drawCircle(Color(0xFF292D37), 5.5.dp.toPx(), o, style = Stroke(2.dp.toPx()))
    }
}
