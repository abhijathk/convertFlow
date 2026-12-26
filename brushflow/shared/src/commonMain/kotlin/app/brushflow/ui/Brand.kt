package app.brushflow.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// The app icon's drawing, on its own 1024 × 1024 square: the Flow ring, the colour wheel and the brush.

private val Hues = listOf(0xFFF28B3C, 0xFFE0483E, 0xFFC2478F, 0xFF5B62B8, 0xFF2F7FC1, 0xFF2F8F94, 0xFF6AA84F).map(::Color)
private val BrightHues = listOf(0xFFF59A50, 0xFFF0605A, 0xFFDC6BB0, 0xFF8B92E8, 0xFF4FA0E0, 0xFF45B3B6, 0xFF82C266).map(::Color)
private val Glow = Color(0xFFFFE7AE)
private const val START = -10f
private const val SWEEP = 290f

private fun DrawScope.arc(colour: Color, radius: Float, width: Float, from: Float, sweep: Float, round: Boolean = false) = drawArc(
    colour, from, sweep, false, Offset(512 - radius, 512 - radius), Size(radius * 2, radius * 2),
    style = Stroke(width, cap = if (round) StrokeCap.Round else StrokeCap.Butt),
)

private fun DrawScope.outerRing(colour: Color) {
    arc(colour, 318f, 56f, -23f, 316f, true)
    arc(Glow, 318f, 56f, 238f, 55f, true)
}

/** The colour wheel up to [part] of its length, on a grey track. */
private fun DrawScope.wheel(hues: List<Color>, part: Float, track: Color?) {
    if (track != null) arc(track, 214f, 88f, START, SWEEP, true)
    val end = SWEEP * part
    if (end <= 0f) return
    val each = SWEEP / hues.size
    arc(hues[0], 214f, 88f, START, .1f, true)
    arc(hues[((end - .01f) / each).toInt().coerceIn(hues.indices)], 214f, 88f, START + end - .1f, .1f, true)
    hues.forEachIndexed { i, c -> if (i * each < end) arc(c, 214f, 88f, START + i * each, minOf(each + .6f, end - i * each)) }
}

private fun path(d: String) = PathParser().parsePathString(d).toPath()

private fun DrawScope.brush(at: Offset, turn: Float, size: Float, handle: Color, metal: Color, tip: Color) = withTransform({
    translate(at.x, at.y)
    rotate(turn, Offset.Zero)
    scale(size, size, Offset.Zero)
}) {
    drawPath(path("M-34-330q34-60 68 0l-6 250h-56z"), handle)
    drawPath(path("M-34-84h68v66h-68z"), metal)
    drawPath(path("M-46-20h92c10 70-8 126-46 172-38-46-56-102-46-172z"), tip)
}

/** The app's icon. */
@Composable
fun AppIcon(size: Dp = 52.dp) = Canvas(Modifier.size(size).clip(RoundedCornerShape(size * .225f)).background(Color(0xFFFFC53D))) {
    val k = this.size.width / 1024
    withTransform({ scale(k, k, Offset.Zero) }) {
        outerRing(Color(0xFFF8F4EA))
        wheel(Hues, 1f, null)
        brush(Offset(538.9f, 485.1f), 45f, .98f, Color(0xFF292D37), Color(0xFFF8F4EA), Color(0xFFF0643F))
    }
}

/** The ring part of the drawing alone, 744 of the 1024 units wide. */
@Composable
private fun Ring(size: Dp, draw: DrawScope.() -> Unit) = Canvas(Modifier.size(size)) {
    val k = this.size.width / 744
    withTransform({ scale(k, k, Offset.Zero); translate(-140f, -140f) }) { draw() }
}

/** A brush starting to paint the colour wheel. */
@Composable
fun FirstStroke() {
    val p = LocalPalette.current
    Ring(330.dp) {
        outerRing(p.text)
        wheel(if (p.light) Hues else BrightHues, .371f, p.control)
        val tip = (if (p.light) Hues else BrightHues)[2]
        brush(Offset(568f, 577f), 30f, 1.12f, p.accent, p.text, tip)
    }
}

/** The colour wheel filling up. Without a known [part] it turns until the work is done. */
@Composable
fun ProgressRing(part: Float?) {
    val p = LocalPalette.current
    val hues = if (p.light) Hues else BrightHues
    val turn by rememberInfiniteTransition().animateFloat(0f, 360f, infiniteRepeatable(tween(1600, easing = LinearEasing)))
    Ring(230.dp) {
        outerRing(p.text)
        val track = if (p.light) p.track else Color(0xFF454B59)
        if (part != null) wheel(hues, part, track) else withTransform({ rotate(turn, Offset(512f, 512f)) }) { wheel(hues, .72f, track) }
    }
}
