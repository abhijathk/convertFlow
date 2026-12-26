package app.brushflow.editor

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Matrix
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/** Where the picture lies on the screen. Screen distances are in screen pixels, picture distances in picture pixels. */
data class Viewport(
    val picture: Size,
    val screen: Size,
    /** Screen pixels per picture pixel. */
    val scale: Float = 1f,
    /** Degrees, clockwise. */
    val turn: Float = 0f,
    val flipped: Boolean = false,
    /** From the middle of the screen area to the middle of the picture. */
    val shift: Offset = Offset.Zero,
) {
    private val cos = cos(turn * PI / 180).toFloat()
    private val sin = sin(turn * PI / 180).toFloat()
    private val middle get() = Offset(screen.width / 2, screen.height / 2) + shift

    fun toScreen(p: Offset): Offset {
        val x = (p.x - picture.width / 2) * scale * if (flipped) -1 else 1
        val y = (p.y - picture.height / 2) * scale
        return middle + Offset(x * cos - y * sin, x * sin + y * cos)
    }

    fun toPicture(p: Offset): Offset {
        val d = (p - middle) / scale
        val x = (d.x * cos + d.y * sin) * if (flipped) -1 else 1
        return Offset(x + picture.width / 2, -d.x * sin + d.y * cos + picture.height / 2)
    }

    /** Picture to screen, for drawing. */
    val matrix: Matrix
        get() = Matrix().apply {
            translate(middle.x, middle.y)
            rotateZ(turn)
            scale(if (flipped) -scale else scale, scale)
            translate(-picture.width / 2, -picture.height / 2)
        }

    /** The part of the picture on the screen, as a box in picture pixels. */
    val visible: Rect
        get() {
            val c = listOf(Offset.Zero, Offset(screen.width, 0f), Offset(0f, screen.height), Offset(screen.width, screen.height))
                .map(::toPicture)
            return Rect(c.minOf { it.x }, c.minOf { it.y }, c.maxOf { it.x }, c.maxOf { it.y })
                .intersect(Rect(Offset.Zero, picture))
        }

    /** All of the picture, with [margin] around it, upright. */
    fun fitted(margin: Float): Viewport {
        val room = Size(max(1f, screen.width - margin * 2), max(1f, screen.height - margin * 2))
        return copy(scale = min(room.width / picture.width, room.height / picture.height), turn = 0f, shift = Offset.Zero)
    }

    /** Moved so that no more than the grey border beside the picture shows while it is larger than the screen, and all of it while it is smaller. */
    fun inSight(): Viewport {
        val a = turn * PI / 180
        val w = (abs(cos(a)) * picture.width + abs(sin(a)) * picture.height).toFloat() * scale
        val h = (abs(sin(a)) * picture.width + abs(cos(a)) * picture.height).toFloat() * scale
        val x = abs(w - screen.width) / 2 + 24
        val y = abs(h - screen.height) / 2 + 24
        return copy(shift = Offset(shift.x.coerceIn(-x, x), shift.y.coerceIn(-y, y)))
    }

    /** Two fingers went from around [from] to around [to], [zoom] times as far apart, turned by [by] degrees. */
    fun pinched(from: Offset, to: Offset, zoom: Float, by: Float): Viewport {
        val limits = min(.02f, fitted(0f).scale / 4)..64f
        val next = (scale * zoom).coerceIn(limits)
        val k = next / scale
        val c = cos(by * PI / 180).toFloat()
        val s = sin(by * PI / 180).toFloat()
        val d = (middle - from) * k
        val moved = to + Offset(d.x * c - d.y * s, d.x * s + d.y * c)
        val far = Offset(screen.width / 2, screen.height / 2)
        val limitX = far.x + picture.maxDimension * next / 2
        val limitY = far.y + picture.maxDimension * next / 2
        val off = moved - far
        return copy(
            scale = next,
            turn = around(turn + by),
            shift = Offset(off.x.coerceIn(-limitX, limitX), off.y.coerceIn(-limitY, limitY)),
        )
    }

    /** A picture that is almost upright after a turn snaps to upright, or to a quarter turn. */
    fun settled(): Viewport {
        val near = kotlin.math.round(turn / 90f) * 90f
        return if (abs(turn - near) < 4f) copy(turn = around(near)) else this
    }

    /** Picture pixels per page pixel: a power of two, never coarser than the screen. */
    val factor: Int
        get() {
            var f = 1
            while (f < 64 && f * 2 <= 1f / scale + 1e-3f) f *= 2
            return f
        }

    private fun around(a: Float) = ((a % 360f) + 540f) % 360f - 180f
}
