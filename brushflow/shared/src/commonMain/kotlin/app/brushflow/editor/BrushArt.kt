package app.brushflow.editor

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import app.brushflow.icons.Mark

/** A brush's picture, centred, as large as fits. */
fun DrawScope.brushArt(lines: List<Pair<Mark, Art>>, ink: Color) {
    val k = minOf(size.width / 148f, size.height / 50f)
    withTransform({
        translate((size.width - 148 * k) / 2, (size.height - 50 * k) / 2)
        scale(k, k, Offset.Zero)
    }) {
        for ((mark, a) in lines) withTransform({ translate(0f, a.down) }) {
            val style = if (a.width == 0f) Fill else Stroke(
                a.width, cap = if (a.round) StrokeCap.Round else StrokeCap.Butt, pathEffect = a.dash?.let { PathEffect.dashPathEffect(it) },
            )
            drawPath(mark.path, ink, a.alpha, style)
        }
    }
}
