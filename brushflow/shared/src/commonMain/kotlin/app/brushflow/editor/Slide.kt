package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.shade
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToInt

/** Something that takes the finger on the picture. Places are in screen pixels. */
interface Finger {
    /** False leaves the finger to the view. */
    fun down(e: Editor, at: Offset, reach: Float) = false
    fun move(e: Editor, to: Offset) {}
    fun up(e: Editor) {}
}

/** A value set by sliding left or right anywhere on the picture. [change] also hears whether the finger has lifted. */
class Slide(
    private val name: () -> String,
    private val now: () -> Float,
    private val range: ClosedFloatingPointRange<Float>,
    private val curve: Float = 1f,
    private val text: (Float) -> String = { "${it.roundToInt()}%" },
    private val change: (Float, Boolean) -> Unit,
) : Finger {
    /** While the finger slides: the name, how full the pill is, and the value. */
    class Shown(val name: String, val part: Float, val text: String)

    var shown by mutableStateOf<Shown?>(null)
        private set
    private var from = Offset.Zero
    private var start = 0f
    private var value = 0f
    private var reach = 0f

    private fun part(v: Float) = ((v - range.start) / (range.endInclusive - range.start)).coerceIn(0f, 1f).pow(1 / curve)

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        from = at
        start = part(now())
        this.reach = reach
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val dx = to.x - from.x
        if (shown == null) {
            if (abs(dx) < reach / 3) return
            // Counted from here, so the value doesn't jump.
            from = to
        }
        val t = (start + (to.x - from.x) / (e.view.screen.width * .6f)).coerceIn(0f, 1f)
        value = range.start + (range.endInclusive - range.start) * t.pow(curve)
        shown = Shown(name(), t, text(value))
        change(value, false)
    }

    override fun up(e: Editor) {
        if (shown != null) change(value, true)
        shown = null
    }
}

/** What the sliding finger sets, at the top of the picture. */
@Composable
fun BoxScope.SlidePill(e: Editor) {
    val s = when (val g = e.grip) { is Slide -> g; is FilterTask -> g.slide; is GalleryTask -> g.sliding; else -> null }?.shown ?: return
    val shape = RoundedCornerShape(26.dp)
    val p = LocalPalette.current
    Box(Modifier.align(Alignment.TopCenter).padding(top = 40.dp).width(364.dp).height(52.dp).shade(20.dp, 6.dp, .4f, shape).clip(shape).background(p.panel).padding(5.dp), Alignment.CenterStart) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(s.part.coerceAtLeast(.12f)).background(p.accent, RoundedCornerShape(21.dp)))
        Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Label(s.name, size = 18, weight = FontWeight.Bold, colour = if (s.part > .45f) p.onAccent else p.text)
            Label(s.text, size = 18, weight = FontWeight.Bold, colour = if (s.part > .92f) p.onAccent else p.text)
        }
    }
}
