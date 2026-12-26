package app.brushflow.icons

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Matrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.brushflow.ui.LocalPalette

/** A colour that differs on dark panels, on light panels and on the yellow of the tool in use. 0 stands for [Body]. */
class Ink(val dark: Long, val light: Long, val active: Long)

/** The colour of the text around the icon. */
val Body = Ink(0, 0, 0)

/** One shape of an icon, in a 24 × 24 square. */
class Mark(
    path: String,
    val fill: Ink? = null,
    val stroke: Ink? = null,
    val width: Float = 1f,
    val round: Boolean = false,
    val dash: FloatArray? = null,
    val alpha: Float = 1f,
    matrix: FloatArray? = null,
) {
    val path: Path by lazy(LazyThreadSafetyMode.NONE) { PathParser().parsePathString(path).toPath() }

    val matrix: Matrix? = matrix?.let { (a, b, c, d, e) ->
        Matrix().apply {
            this[0, 0] = a
            this[0, 1] = b
            this[1, 0] = c
            this[1, 1] = d
            this[3, 0] = e
            this[3, 1] = matrix[5]
        }
    }
}

class Icon(vararg val marks: Mark)

enum class Ground { Panel, Active }

fun DrawScope.draw(icon: Icon, body: Color, light: Boolean, ground: Ground, stroke: Float? = null) {
    fun Ink.colour(): Color {
        val hue = if (ground == Ground.Active) active else if (light) this.light else dark
        return if (hue == 0L) body else Color(hue)
    }
    val k = size.minDimension / 24f
    withTransform({ scale(k, k, androidx.compose.ui.geometry.Offset.Zero) }) {
        for (m in icon.marks) {
            withTransform({ m.matrix?.let { transform(it) } }) {
                m.fill?.let { drawPath(m.path, it.colour(), m.alpha) }
                m.stroke?.let {
                    val style = Stroke(
                        width = stroke ?: m.width,
                        cap = if (m.round) StrokeCap.Round else StrokeCap.Butt,
                        join = if (m.round) StrokeJoin.Round else StrokeJoin.Miter,
                        pathEffect = m.dash?.let { d -> PathEffect.dashPathEffect(d) },
                    )
                    drawPath(m.path, it.colour(), m.alpha, style)
                }
            }
        }
    }
}

/** A two-tone tool icon. */
@Composable
fun ToolIcon(icon: Icon, tint: Color, size: Dp, modifier: Modifier = Modifier, ground: Ground = Ground.Panel) {
    val light = LocalPalette.current.light
    Canvas(modifier.size(size)) { draw(icon, tint, light, ground) }
}

/** A line icon in one colour. */
@Composable
fun LineIcon(icon: Icon, tint: Color, size: Dp = 22.dp, modifier: Modifier = Modifier, stroke: Float = 2.1f) {
    Canvas(modifier.size(size)) { draw(icon, tint, light = false, Ground.Panel, stroke) }
}
