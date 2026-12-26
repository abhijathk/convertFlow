package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.TextUnitType
import androidx.compose.ui.unit.dp
import app.brushflow.icons.Icon
import app.brushflow.icons.Lines
import app.brushflow.ui.Label
import app.brushflow.icons.LineIcon
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.flowRing
import app.brushflow.ui.shade
import app.brushflow.ui.tap
import kotlin.math.max

/** One place of the quick ring, at [x] and [y] dp from the ring's corner. */
private class Spoke(val x: Int, val y: Int, val name: String, val icon: Icon, val act: (Editor) -> Unit)

private val Spokes = listOf(
    Spoke(124, 26, "Undo", Lines.Undo2) { it.undo() },
    Spoke(198, 57, "Pick colour", Lines.Pipette) { it.pick(Tool.Eyedropper) },
    Spoke(229, 131, "Flip view", Lines.CaretsToAxisDashedHorizontal) { it.flipView() },
    Spoke(198, 205, "New layer", Lines.Layers3) { it.command("layer.new.layer") },
    Spoke(124, 236, "Last brush", Lines.Paintbrush) { it.toolBefore() },
    Spoke(50, 205, "Fit", Lines.Maximize) { it.fit() },
    Spoke(19, 131, "Copy layer", Lines.Copy) { it.command("layer.duplicate") },
    Spoke(50, 57, "Redo", Lines.Redo2) { it.redo() },
)

private const val SIDE = 320f

/** The corner of the ring that opens around [at]. Near an edge it moves in. */
private fun corner(at: Offset, screen: Size, dp: Float): Offset {
    fun along(v: Float, room: Float) = (v - SIDE / 2 * dp).coerceIn(4 * dp, max(4 * dp, room - (SIDE + 4) * dp))
    return Offset(along(at.x, screen.width), along(at.y, screen.height))
}

/** The place of the ring under a finger that slides on it, or null in its middle and outside. */
internal fun Editor.spokeAt(finger: Offset, dp: Float): Int? {
    val p = (finger - corner(ring ?: return null, view.screen, dp)) / dp
    if ((p - Offset(SIDE / 2, SIDE / 2)).getDistance() !in 62f..SIDE / 2) return null
    return Spokes.indices.minBy { (p - Offset(Spokes[it].x + 36f, Spokes[it].y + 29f)).getDistanceSquared() }
}

/** Closes the ring and does what the finger was on when it left. */
internal fun Editor.useSpoke(i: Int) {
    closeRing()
    Spokes[i].act(this)
}

internal fun Editor.closeRing() {
    ring = null
    spoke = null
}

/** Eight things around the finger that rests on the picture: slide to one and lift, or lift and tap one. */
@Composable
fun QuickRing(e: Editor) {
    val at = e.ring ?: return
    val p = LocalPalette.current
    val density = LocalDensity.current
    val from = corner(at, e.view.screen, density.density)
    Box(Modifier.fillMaxSize()) {
        Box(
            with(density) { Modifier.offset(from.x.toDp(), from.y.toDp()) }.size(SIDE.dp).shade(30.dp, 12.dp, .55f, CircleShape)
                .semantics { contentDescription = "Quick ring" },
        ) {
            Canvas(Modifier.fillMaxSize()) {
                val u = 1.dp.toPx()
                drawCircle(p.panel.copy(alpha = .97f), 150 * u)
                flowRing(p.text, 150 * u, 7 * u, from = -20f, sweep = 310f)
                drawCircle(p.background, 62 * u)
                flowRing(p.text, 42 * u, 5 * u, from = -20f, sweep = 310f)
                drawCircle(e.colour, 30 * u)
            }
            Spokes.forEachIndexed { i, s ->
                val on = e.spoke == i
                val ink = if (on) p.onAccent else p.text
                Column(
                    Modifier.offset(s.x.dp, s.y.dp).size(72.dp, 58.dp).clip(RoundedCornerShape(16.dp)).background(if (on) p.accent else Color.Transparent)
                        .tap(s.name) { e.useSpoke(i) },
                    Arrangement.spacedBy(3.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
                ) {
                    LineIcon(s.icon, ink)
                    Label(s.name, size = 12, weight = FontWeight.SemiBold, colour = ink, more = { copy(fontSize = TextUnit(11.5f, TextUnitType.Sp)) })
                }
            }
        }
    }
}
