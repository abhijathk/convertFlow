package app.brushflow.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp

/** A row whose children take the width they need, then share what is left in equal parts. */
@Composable
fun ShareRow(modifier: Modifier = Modifier, content: @Composable () -> Unit) = Layout(content, modifier) { items, c ->
    val need = items.map { it.maxIntrinsicWidth(Constraints.Infinity) }
    val spare = if (c.hasBoundedWidth) c.maxWidth - need.sum() else 0
    val widths = need.mapIndexed { i, w ->
        val even = spare / items.size
        (w + even + if (i < spare - even * items.size) 1 else 0).coerceAtLeast(0)
    }
    val placed = items.mapIndexed { i, m -> m.measure(Constraints.fixedWidth(widths[i])) }
    layout(widths.sum(), placed.maxOfOrNull { it.height } ?: 0) {
        var x = 0
        for (q in placed) {
            q.place(x, 0)
            x += q.width
        }
    }
}

/** Items in equal columns, each row as high as its highest item. */
@Composable
fun <T> Grid(all: List<T>, columns: Int, gap: Dp = 6.dp, modifier: Modifier = Modifier, item: @Composable (T, Modifier) -> Unit) =
    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(gap)) {
        for (row in all.chunked(columns)) {
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(gap)) {
                for (t in row) item(t, Modifier.weight(1f).fillMaxHeight())
                repeat(columns - row.size) { Box(Modifier.weight(1f)) }
            }
        }
    }

/** Like a negative margin: the content keeps its size but takes [top] and [bottom] less room. */
fun Modifier.overlap(top: Dp, bottom: Dp) = layout { m, c ->
    val p = m.measure(c)
    layout(p.width, (p.height - top.roundToPx() - bottom.roundToPx()).coerceAtLeast(0)) { p.place(0, -top.roundToPx()) }
}

/** A CSS style box shadow. */
@Composable
fun Modifier.shade(blur: Dp, down: Dp, alpha: Float, shape: Shape): Modifier {
    val part = if (LocalPalette.current.light) LIGHT_SHADE else 1f
    return dropShadow(shape, Shadow(radius = blur, color = Color.Black.copy(alpha = alpha * part), offset = DpOffset(0.dp, down)))
}

/** Shadows on the light theme are this much fainter. */
const val LIGHT_SHADE = .4f

/** brushFlow's open ring: a circle with a gap at the top right. */
fun DrawScope.flowRing(colour: Color, radius: Float, width: Float, centre: Offset = center, from: Float = -14f, sweep: Float = 298f) =
    drawArc(colour, from, sweep, false, centre - Offset(radius, radius), Size(radius * 2, radius * 2), style = Stroke(width, cap = StrokeCap.Round))

@OptIn(ExperimentalFoundationApi::class)
internal fun Modifier.combined(source: MutableInteractionSource, enabled: Boolean, onLong: () -> Unit, onTap: () -> Unit) =
    combinedClickable(source, null, enabled, role = Role.Button, onLongClick = onLong, onClick = onTap)
