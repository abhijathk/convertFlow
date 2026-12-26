package app.brushflow.editor

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

/** Four corners clockwise from the top left one, in picture pixels: the frame of a crop, a transform or a text. */
data class Corners(val a: Offset, val b: Offset, val c: Offset, val d: Offset) {
    val all get() = listOf(a, b, c, d)
    val middle get() = (a + b + c + d) / 4f

    /** Corner, side, corner, side… clockwise from the top left corner. */
    val handles get() = all.indices.flatMap { i -> listOf(all[i], (all[i] + all[(i + 1) % 4]) / 2f) }
    val angle get() = (b - a).let { atan2(it.y, it.x) * 180 / PI }.toFloat()
    val width get() = (b - a).getDistance()
    val height get() = (d - a).getDistance()

    fun map(f: (Offset) -> Offset) = Corners(f(a), f(b), f(c), f(d))
    fun with(i: Int, p: Offset) = all.toMutableList().also { it[i] = p }.let { (a, b, c, d) -> Corners(a, b, c, d) }
    fun moved(by: Offset) = map { it + by }

    fun turned(degrees: Float, around: Offset = middle): Corners {
        val c = cos(degrees * PI / 180).toFloat()
        val s = sin(degrees * PI / 180).toFloat()
        return map { p -> (p - around).let { around + Offset(it.x * c - it.y * s, it.x * s + it.y * c) } }
    }

    operator fun contains(p: Offset): Boolean {
        val sides = all.indices.map { i -> cross(all[(i + 1) % 4] - all[i], p - all[i]) }
        return sides.all { it >= 0 } || sides.all { it <= 0 }
    }

    /** Handle [i] pulled to [p] while the opposite side or corner stays. */
    fun pulled(i: Int, p: Offset, uniform: Boolean): Corners {
        if (i % 2 == 0) {
            val n = i / 2
            val fixed = all[(n + 2) % 4]
            val u = all[(n + 1) % 4] - fixed
            val v = all[(n + 3) % 4] - fixed
            val (x, y) = if (uniform) {
                val diagonal = u + v
                val t = dot(p - fixed, diagonal) / dot(diagonal, diagonal).coerceAtLeast(1e-6f)
                t to t
            } else parts(p - fixed, u, v)
            return with((n + 1) % 4, fixed + u * safe(x)).with((n + 3) % 4, fixed + v * safe(y)).with(n, fixed + u * safe(x) + v * safe(y))
        }
        val n = i / 2
        val from = all[(n + 3) % 4]
        val out = all[n] - from
        val t = safe(parts(p - from, out, all[(n + 1) % 4] - all[n]).first)
        val other = all[(n + 2) % 4]
        return with(n, from + out * t).with((n + 1) % 4, other + (all[(n + 1) % 4] - other) * t)
    }

    /** Side [i] pushed along itself. */
    fun skewed(i: Int, by: Offset): Corners {
        val n = i / 2
        val along = (all[(n + 1) % 4] - all[n]).let { it / it.getDistance().coerceAtLeast(1e-6f) }
        val push = along * dot(by, along)
        return with(n, all[n] + push).with((n + 1) % 4, all[(n + 1) % 4] + push)
    }

    /** Corner [n] pulled along one side while its neighbour goes the other way. */
    fun leaned(n: Int, by: Offset): Corners {
        val next = all[(n + 1) % 4] - all[n]
        val back = all[(n + 3) % 4] - all[n]
        val u = next / next.getDistance().coerceAtLeast(1e-6f)
        val v = back / back.getDistance().coerceAtLeast(1e-6f)
        val x = dot(by, u)
        val y = dot(by, v)
        return if (kotlin.math.abs(x) >= kotlin.math.abs(y)) with(n, all[n] + u * x).with((n + 1) % 4, all[(n + 1) % 4] - u * x)
        else with(n, all[n] + v * y).with((n + 3) % 4, all[(n + 3) % 4] - v * y)
    }

    companion object {
        fun box(x: Float, y: Float, w: Float, h: Float) = Corners(Offset(x, y), Offset(x + w, y), Offset(x + w, y + h), Offset(x, y + h))

        /** Never quite nothing, so a frame can always be pulled open again. */
        private fun safe(t: Float) = if (t in -.01f..0.01f) .01f else t
        private fun cross(a: Offset, b: Offset) = a.x * b.y - a.y * b.x
        fun dot(a: Offset, b: Offset) = a.x * b.x + a.y * b.y

        /** How often [u] and [v] go into [p]. */
        private fun parts(p: Offset, u: Offset, v: Offset): Pair<Float, Float> {
            val k = cross(u, v).let { if (kotlin.math.abs(it) < 1e-6f) 1e-6f else it }
            return cross(p, v) / k to cross(u, p) / k
        }
    }
}

private val Rim = Color(0xFFB87F00)

/** The frame with its handles. [stem] adds the one above it that turns it. */
fun DrawScope.frame(e: Editor, f: Corners, colour: Color, stem: Boolean = false, handles: Boolean = true) {
    val s = f.map(e.view::toScreen)
    val path = Path().apply { s.all.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }; close() }
    // White would be lost on white paper.
    if (colour == Color.White) drawPath(path, Color(0x40000000), style = Stroke(5.dp.toPx()))
    drawPath(path, colour, style = Stroke(3.dp.toPx()))
    if (!handles) return
    if (stem) drawLine(colour, s.handles[1], stemOf(s, 37.dp.toPx()), 3.dp.toPx())
    for (p in s.handles + if (stem) listOf(stemOf(s, 37.dp.toPx())) else emptyList()) {
        drawCircle(Color.White, 8.dp.toPx(), p)
        drawCircle(Rim, 8.dp.toPx(), p, style = Stroke(3.dp.toPx()))
    }
}

/** Where the turning handle sits: above the middle of the top side, away from the frame. */
fun stemOf(s: Corners, far: Float): Offset {
    val top = s.handles[1]
    val out = top - s.handles[5]
    val length = out.getDistance()
    return top + if (length < 1f) Offset(0f, -far) else out / length * far
}

/** The handle under the finger, or null. */
fun Corners.grab(e: Editor, at: Offset, reach: Float): Int? {
    val near = handles.map { (e.view.toScreen(it) - at).getDistance() }
    val i = near.indices.minBy { near[it] }
    return if (near[i] <= reach) i else null
}
