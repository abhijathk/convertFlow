package app.brushflow.editor

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** A point of a path with the ends of its two handles. */
data class Knot(val at: Offset, val before: Offset = at, val after: Offset = at, val smooth: Boolean = false) {
    fun moved(d: Offset) = Knot(at + d, before + d, after + d, smooth)
}

data class Contour(val knots: List<Knot>, val closed: Boolean = true, val op: String = "combine") {
    /** The segment that leaves knot [i], as its four control points. */
    fun segment(i: Int): List<Offset>? {
        val b = knots.getOrNull(i + 1) ?: if (closed && knots.size > 1) knots[0] else return null
        return listOf(knots[i].at, knots[i].after, b.before, b.at)
    }
}

typealias Outline = List<Contour>

/** A knot of a path: which line, which point of it. */
data class KnotAt(val line: Int, val knot: Int) {
    fun json() = JsonArray(listOf(JsonPrimitive(line), JsonPrimitive(knot)))
}

fun curveAt(s: List<Offset>, t: Float): Offset {
    val u = 1 - t
    return s[0] * (u * u * u) + s[1] * (3 * u * u * t) + s[2] * (3 * u * t * t) + s[3] * (t * t * t)
}

internal fun offset(j: JsonElement?): Offset = j!!.jsonArray.let { Offset(it[0].jsonPrimitive.float, it[1].jsonPrimitive.float) }
internal fun Offset.pair() = JsonArray(listOf(JsonPrimitive(x), JsonPrimitive(y)))

fun outlineOf(path: JsonElement?): Outline = (path as? JsonObject)?.get("subpaths")?.jsonArray?.map { it.jsonObject }?.map { s ->
    Contour(s.getValue("knots").jsonArray.map { it.jsonObject }.map { k -> Knot(offset(k["anchor"]), offset(k["in"]), offset(k["out"]), k.on("smooth")) }, s.on("closed"), s.word("op"))
}.orEmpty()

fun Outline.json() = buildJsonObject {
    put("subpaths", JsonArray(map { s ->
        buildJsonObject {
            put("closed", s.closed)
            put("op", s.op)
            put("knots", JsonArray(s.knots.map { k -> buildJsonObject { put("anchor", k.at.pair()); put("in", k.before.pair()); put("out", k.after.pair()); put("smooth", k.smooth) } }))
        }
    }))
}

/** For drawing on the screen. */
fun Outline.drawn(place: (Offset) -> Offset = { it }) = Path().also { p ->
    p.fillType = PathFillType.EvenOdd
    for (s in this) {
        val first = s.knots.firstOrNull() ?: continue
        place(first.at).let { p.moveTo(it.x, it.y) }
        for (i in s.knots.indices) {
            val (_, b, c, d) = (s.segment(i) ?: continue).map(place)
            p.cubicTo(b.x, b.y, c.x, c.y, d.x, d.y)
        }
        if (s.closed) p.close()
    }
}

/** The line as a row of points close together. */
fun Contour.points(steps: Int = 24): List<Offset> {
    val out = mutableListOf<Offset>()
    for (i in knots.indices) {
        val s = segment(i) ?: continue
        if (out.isEmpty()) out += s[0]
        if (s[1] == s[0] && s[2] == s[3]) out += s[3] else for (n in 1..steps) out += curveAt(s, n.toFloat() / steps)
    }
    return out
}

/** Whether a point lies inside, by how often a line from it crosses the outline. */
fun Contour.holds(p: Offset): Boolean {
    val all = points(12)
    var inside = false
    for (i in all.indices) {
        val a = all[i]
        val b = all[(i + 1) % all.size]
        if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside
    }
    return inside
}

val Outline.box: Rect? get() {
    val all = flatMap { it.points(12) + it.knots.map(Knot::at) }
    return if (all.isEmpty()) null else Rect(all.minOf { it.x }, all.minOf { it.y }, all.maxOf { it.x }, all.maxOf { it.y })
}

/** The outline a shape tool will draw in [r], for showing it while the finger moves. */
fun shapeIn(tool: Tool, r: Rect, corner: Float, sides: Int, ratio: Float): Outline {
    val k = .5523f
    fun poly(points: List<Offset>) = listOf(Contour(points.map { Knot(it) }))
    fun around(n: Int, start: Double, radius: (Int) -> Float) = List(n) { i ->
        val a = start + 2 * PI * i / n
        Offset(r.center.x + r.width / 2 * radius(i) * cos(a).toFloat(), r.center.y + r.height / 2 * radius(i) * sin(a).toFloat())
    }
    return when (tool) {
        Tool.Ellipse -> {
            val (c, w, h) = Triple(r.center, r.width / 2, r.height / 2)
            fun knot(x: Float, y: Float) = Offset(c.x + w * x, c.y + h * y).let { Knot(it, it + Offset(w * k * y, -h * k * x), it + Offset(-w * k * y, h * k * x), true) }
            listOf(Contour(listOf(knot(0f, -1f), knot(1f, 0f), knot(0f, 1f), knot(-1f, 0f))))
        }
        Tool.Triangle -> poly(listOf(r.topCenter, r.bottomRight, r.bottomLeft))
        Tool.Polygon -> poly(around(sides, -PI / 2) { 1f })
        Tool.Star -> poly(around(sides * 2, -PI / 2) { if (it % 2 == 0) 1f else ratio })
        else -> {
            val c = minOf(corner, r.width / 2, r.height / 2)
            if (c <= 0) poly(listOf(r.topLeft, r.topRight, r.bottomRight, r.bottomLeft))
            else {
                val b = c * k
                fun two(a: Offset, along: Offset, on: Offset, turn: Offset) = listOf(Knot(a, a, a + along * b, true), Knot(on, on - turn * b, on, true))
                val (x, y) = Offset(1f, 0f) to Offset(0f, 1f)
                listOf(Contour(
                    two(r.topLeft + y * c, y * -1f, r.topLeft + x * c, x) + two(r.topRight - x * c, x, r.topRight + y * c, y) +
                        two(r.bottomRight - y * c, y, r.bottomRight - x * c, x * -1f) + two(r.bottomLeft + x * c, x * -1f, r.bottomLeft - y * c, y * -1f),
                ))
            }
        }
    }
}

/** What a finger touches of a path. */
sealed interface Touch {
    data class Handle(val spot: KnotAt, val out: Boolean) : Touch
    data class Point(val spot: KnotAt) : Touch
    data class Segment(val spot: KnotAt, val t: Float) : Touch
}

/** The part of the path within [reach] of [p], in picture pixels: a handle of a [picked] point first, then a point, then a segment. */
fun Outline.touch(p: Offset, reach: Float, picked: Set<KnotAt>): Touch? {
    fun near(o: Offset) = (o - p).getDistance()
    val handles = picked.mapNotNull { s -> getOrNull(s.line)?.knots?.getOrNull(s.knot)?.let { s to it } }.flatMap { (s, k) ->
        listOf(Touch.Handle(s, false) to k.before, Touch.Handle(s, true) to k.after).filter { it.second != k.at }
    }
    val points = flatMapIndexed { i, l -> l.knots.mapIndexed { n, k -> Touch.Point(KnotAt(i, n)) to k.at } }
    for (all in listOf(handles, points)) all.minByOrNull { near(it.second) }?.takeIf { near(it.second) <= reach }?.let { return it.first }
    val on = flatMapIndexed { i, l ->
        l.knots.indices.mapNotNull { n -> l.segment(n)?.let { s -> KnotAt(i, n) to s } }
    }.flatMap { (spot, s) -> (1..39).map { t -> Touch.Segment(spot, t / 40f) to near(curveAt(s, t / 40f)) } }.minByOrNull { it.second }
    return on?.takeIf { it.second <= reach }?.first
}

/** The path with these points moved, for showing before the engine has answered. */
fun Outline.moved(spots: Set<KnotAt>, d: Offset): Outline = mapIndexed { i, l -> l.copy(knots = l.knots.mapIndexed { n, k -> if (KnotAt(i, n) in spots) k.moved(d) else k }) }

fun Outline.handled(spot: KnotAt, out: Boolean, to: Offset, alone: Boolean): Outline = mapIndexed { i, l ->
    if (i != spot.line) l else l.copy(knots = l.knots.mapIndexed { n, k ->
        if (n != spot.knot) k else {
            val other = if (out) k.before else k.after
            // The handle across keeps its length and turns along.
            val across = if (alone || !k.smooth || to == k.at) other else k.at - (to - k.at) * ((other - k.at).getDistance() / (to - k.at).getDistance())
            if (out) k.copy(after = to, before = across, smooth = k.smooth && !alone) else k.copy(before = to, after = across, smooth = k.smooth && !alone)
        }
    })
}
