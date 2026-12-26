package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlin.math.abs
import kotlin.math.roundToInt

private val Names = listOf(
    "Ink" to 0xFF000000, "White" to 0xFFFFFFFF, "Grey" to 0xFF808080, "Coral" to 0xFFF0643F, "Red" to 0xFFFF0000,
    "Yellow" to 0xFFFFC53D, "Teal" to 0xFF2F8F94, "Indigo" to 0xFF5B62B8, "Cream" to 0xFFFDF6E6,
).associate { Color(it.second) to it.first }

/** A colour under its name when it has one, else its code. */
fun nameOf(c: Color) = Names[c] ?: c.hex.uppercase()

/** A colour that opens the wheel. [onChange] follows the finger. */
@Composable
fun ColourField(e: Editor, name: String, colour: Color, modifier: Modifier = Modifier, onChange: (Color) -> Unit) {
    val p = LocalPalette.current
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        Row(
            Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(16.dp)).background(p.control)
                .tap("$name, ${nameOf(colour)}") { open = true }.padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f).padding(bottom = 1.dp), Arrangement.spacedBy(2.dp)) {
                Label(name, size = 13, colour = p.secondary)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(12.dp).background(colour, CircleShape).border(1.dp, Color(0x73808080), CircleShape))
                    Label(nameOf(colour), size = 14, weight = FontWeight.SemiBold)
                }
            }
            LineIcon(Lines.ChevronDown, p.text, 16.dp)
        }
        if (open) Floating({ open = false }) {
            var hsb by remember { mutableStateOf(colour.hsb()) }
            fun pick(c: Hsb) {
                hsb = c
                onChange(c.colour)
            }
            Column(Modifier.width(280.dp).heightIn(max = 560.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
                Wheel(hsb, ::pick)
                Field(hsb.colour.hex.uppercase(), "Colour code", Modifier.fillMaxWidth()) { t -> colourOf(t.trim())?.let { pick(it.hsb(hsb)) } }
                ColourCells((e.colours + e.palette + listOf(Color.Black, Color.White)).distinct()) { pick(it.hsb(hsb)) }
            }
        }
    }
}

/** A colour, or how much is there, at a place 0..1 along a gradient. */
data class ColourStop(val at: Float, val colour: Color)
data class ClearStop(val at: Float, val opacity: Float)

/** The stops of a gradient. [mids] is where the colour between two of them is halfway, .05 to .95; empty is the middle. */
data class Stops(val colours: List<ColourStop>, val clear: List<ClearStop> = emptyList(), val mids: List<Float> = emptyList()) {
    fun colour(t: Float): Color {
        val all = colours.sortedBy { it.at }
        val b = all.firstOrNull { it.at >= t } ?: return all.last().colour
        val a = all.lastOrNull { it.at <= t } ?: return all.first().colour
        if (b.at == a.at) return b.colour
        val k = (t - a.at) / (b.at - a.at)
        val m = mids.getOrElse(all.indexOf(a)) { .5f }
        return lerp(a.colour, b.colour, if (k < m) k / m / 2 else .5f + (k - m) / (1 - m) / 2)
    }

    fun solid(t: Float): Float {
        val all = clear.sortedBy { it.at }
        if (all.isEmpty()) return 100f
        val b = all.firstOrNull { it.at >= t } ?: return all.last().opacity
        val a = all.lastOrNull { it.at <= t } ?: return all.first().opacity
        return if (b.at == a.at) b.opacity else a.opacity + (b.opacity - a.opacity) * (t - a.at) / (b.at - a.at)
    }

    /** True when the opacity changes only where a colour does, so each stop can hold both. */
    val joined get() = clear.all { c -> colours.any { abs(it.at - c.at) < .002f } }

    /** One opacity for each colour. */
    fun joint() = copy(clear = if (clear.isEmpty()) clear else colours.map { ClearStop(it.at, solid(it.at)) })

    fun brush() = Brush.horizontalGradient(*(0..24).map { i -> i / 24f to (i / 24f).let { colour(it).copy(alpha = solid(it) / 100) } }.toTypedArray())
}

/**
 * Edits the stops of a gradient: drag one, tap beside them to add one. A stop holds a colour and its opacity, unless the
 * opacity has stops of its own.
 */
@Composable
fun StopEditor(e: Editor, stops: Stops, mids: Boolean = false, onChange: (Stops) -> Unit) {
    val p = LocalPalette.current
    var solid by remember { mutableStateOf(false) }
    var apart by remember { mutableStateOf(!stops.joined) }
    val separate by rememberUpdatedState(apart || !stops.joined)
    var at by remember { mutableStateOf(0) }
    val now by rememberUpdatedState(stops)
    val change by rememberUpdatedState(onChange)
    val clear by rememberUpdatedState(solid)
    fun places(s: Stops) = if (clear) s.clear.map { it.at } else s.colours.map { it.at }
    /** The stop in hand moved to [t], never past its neighbours. */
    fun moved(s: Stops, i: Int, t: Float): Stops {
        val all = places(s)
        val v = t.coerceIn(all.getOrElse(i - 1) { 0f }, all.getOrElse(i + 1) { 1f })
        if (clear) return s.copy(clear = s.clear.mapIndexed { n, c -> if (n == i) c.copy(at = v) else c })
        val held = if (separate || s.clear.isEmpty()) s.clear else s.joint().clear.mapIndexed { n, c -> if (n == i) c.copy(at = v) else c }
        return s.copy(clear = held, colours = s.colours.mapIndexed { n, c -> if (n == i) c.copy(at = v) else c })
    }
    fun add(s: Stops, t: Float): Stops {
        val next = if (clear) s.copy(clear = (s.clear + ClearStop(t, s.solid(t))).sortedBy { it.at }) else s.copy(colours = (s.colours + ColourStop(t, s.colour(t))).sortedBy { it.at }, mids = emptyList())
            .let { if (separate) it else it.joint() }
        at = places(next).indexOfFirst { it == t }.coerceAtLeast(0)
        return next
    }
    Canvas(
        Modifier.fillMaxWidth().height(62.dp).semantics { contentDescription = "Gradient stops" }.pointerInput(Unit) {
            val side = 14.dp.toPx()
            fun value(o: Offset) = ((o.x - side) / (size.width - side * 2)).coerceIn(0f, 1f)
            awaitEachGesture {
                val down = awaitFirstDown()
                down.consume()
                val t = value(down.position)
                var s = now
                val reach = 22.dp.toPx() / (size.width - side * 2)
                val near = places(s).withIndex().minByOrNull { abs(it.value - t) }
                if (near != null && abs(near.value - t) <= reach) at = near.index
                else {
                    s = add(s, t)
                    change(s)
                }
                drag(down.id) {
                    it.consume()
                    s = moved(s, at, value(it.position))
                    change(s)
                }
            }
        },
    ) {
        val side = 14.dp.toPx()
        val bar = Size(size.width - side * 2, 24.dp.toPx())
        val round = CornerRadius(12.dp.toPx())
        val top = Offset(side, 8.dp.toPx())
        val cell = 6.dp.toPx()
        // Grey cells show through where the gradient is clear.
        drawRoundRect(Color(0xFF9A9A9A), top, bar, round)
        if (stops.clear.any { it.opacity < 100 }) for (i in 1 until (bar.width / cell).toInt() - 1) for (j in 0..3)
            if ((i + j) % 2 == 0) drawRect(Color(0xFFD8D8D8), top + Offset(i * cell, j * cell), Size(cell, cell))
        drawRoundRect(stops.brush(), top, bar, round)
        val y = 42.dp.toPx()
        (if (solid) stops.clear.map { it.at to lerp(Color.Black, Color.White, it.opacity / 100) } else stops.colours.map { it.at to it.colour }).forEachIndexed { i, (t, c) ->
            val o = Offset(side + bar.width * t, y)
            drawCircle(c, 11.dp.toPx(), o)
            drawCircle(if (i == at) p.accent else Color.White, 11.dp.toPx(), o, style = Stroke(3.dp.toPx()))
            drawCircle(Color(0x66000000), 13.dp.toPx(), o, style = Stroke(1.dp.toPx()))
        }
    }
    val all = places(stops)
    at = at.coerceIn(0, (all.size - 1).coerceAtLeast(0))
    if (separate) Pairs(
        { m -> Choice("Colours", m, on = !solid) { solid = false; at = 0 } },
        { m ->
            Choice("Transparency", m, on = solid) {
                solid = true
                at = 0
                if (stops.clear.isEmpty()) onChange(stops.copy(clear = listOf(ClearStop(0f, 100f), ClearStop(1f, 100f))))
            }
        },
    )
    if (all.isEmpty()) return
    fun opacity(v: Float) {
        val s = if (separate) stops else stops.copy(clear = stops.clear.ifEmpty { listOf(ClearStop(0f, 100f)) }).joint()
        onChange(s.copy(clear = s.clear.mapIndexed { n, c -> if (n == at) c.copy(opacity = v.coerceIn(0f, 100f)) else c }))
    }
    val cells = buildList<@Composable (Modifier) -> Unit> {
        if (!solid) add { m -> ColourField(e, "Colour", stops.colours[at].colour, m) { v -> change(now.copy(colours = now.colours.mapIndexed { n, c -> if (n == at) c.copy(colour = v) else c })) } }
        add { m -> NumberField("Location", (all[at] * 100).roundToInt().toFloat(), m, "%") { v -> onChange(moved(stops, at, v / 100)) } }
        if (solid || !separate) add { m -> NumberField("Opacity", stops.solid(all[at]).roundToInt().toFloat(), m, "%", onChange = ::opacity) }
        if (mids && !solid) add { m ->
            // The last stop has nothing after it, so it shows the way that leads to it.
            val i = at.coerceAtMost(all.size - 2)
            NumberField("Midpoint", (stops.mids.getOrElse(i) { .5f } * 100).roundToInt().toFloat(), m, "%") { v ->
                onChange(stops.copy(mids = List(all.size - 1) { n -> if (n == i) v.coerceIn(5f, 95f) / 100 else stops.mids.getOrElse(n) { .5f } }))
            }
        }
        add { m ->
            Choice("Add stop", m) {
                // Halfway to the next one, or to the one before for the last.
                val other = all.getOrNull(at + 1) ?: all.getOrNull(at - 1) ?: 1f
                onChange(add(stops, (all[at] + other) / 2))
            }
        }
        add { m ->
            Choice("Delete stop", m, enabled = all.size > 2) {
                onChange(if (solid) stops.copy(clear = stops.clear.filterIndexed { n, _ -> n != at }) else stops.copy(colours = stops.colours.filterIndexed { n, _ -> n != at }, mids = emptyList()).let { if (separate) it else it.joint() })
            }
        }
    }
    Pairs(*cells.toTypedArray())
    if (apart) Choice("Join the opacity to the colours", Modifier.fillMaxWidth()) { apart = false; solid = false; at = 0; onChange(stops.joint()) }
    else if (solid || stops.clear.isNotEmpty()) Choice("Separate stops for opacity", Modifier.fillMaxWidth()) { apart = true }
}

/** Four numbers 0..255 on a bar from black to white: where dark tones fade in, and where light ones fade out. */
@Composable
fun FadeBar(name: String, all: List<Int>, end: Color, onDone: () -> Unit, onChange: (List<Int>) -> Unit) {
    val p = LocalPalette.current
    val now by rememberUpdatedState(all)
    val change by rememberUpdatedState(onChange)
    val done by rememberUpdatedState(onDone)
    Column(Modifier.padding(horizontal = 12.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
            fun two(a: Int, b: Int) = if (a == b) "$a" else "$a / $b"
            Label(name, size = 13, colour = p.secondary)
            Label("${two(all[0], all[1])} to ${two(all[2], all[3])}", size = 13, weight = FontWeight.SemiBold)
        }
        Canvas(
            Modifier.fillMaxWidth().height(48.dp).semantics { contentDescription = name }.pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    fun value(x: Float) = (x / size.width * 255).roundToInt().coerceIn(0, 255)
                    // The upper half of a knob splits it, so a tone fades in instead of starting at once.
                    val split = down.position.y < size.height / 2
                    val v = value(down.position.x)
                    val i = now.indices.minBy { abs(now[it] - v) * 10 + if (it == 1 || it == 3) 0 else 1 }
                    val dark = i < 2
                    drag(down.id) {
                        it.consume()
                        val x = value(it.position.x)
                        val a = now.toMutableList()
                        if (!split && a[if (dark) 0 else 2] == a[if (dark) 1 else 3]) {
                            if (dark) { a[0] = x.coerceAtMost(a[2]); a[1] = a[0] } else { a[2] = x.coerceAtLeast(a[1]); a[3] = a[2] }
                        } else if (dark) {
                            if (x >= (now[0] + now[1]) / 2f) a[1] = x.coerceIn(a[0], a[2]) else a[0] = x.coerceIn(0, a[1])
                        } else {
                            if (x >= (now[2] + now[3]) / 2f) a[3] = x.coerceIn(a[2], 255) else a[2] = x.coerceIn(a[1], a[3])
                        }
                        change(a)
                    }
                    done()
                }
            },
        ) {
            val h = 10.dp.toPx()
            val y = size.height / 2
            drawRoundRect(Brush.horizontalGradient(listOf(Color.Black, end)), Offset(0f, y - h / 2), Size(size.width, h), CornerRadius(h / 2))
            all.forEachIndexed { i, v ->
                val o = Offset(size.width * v / 255, y)
                drawCircle(if (i < 2) p.panel else p.knob, 9.dp.toPx(), o)
                drawCircle(p.accent, 9.dp.toPx(), o, style = Stroke(3.dp.toPx()))
            }
        }
    }
}
