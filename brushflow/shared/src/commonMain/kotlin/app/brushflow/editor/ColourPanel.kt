package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Tabs
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

@Composable
fun ColourPanel(e: Editor, links: EditorLinks) {
    ColourPicker(e)
    Palettes(e, links)
}

@Composable
fun ColourPicker(e: Editor) {
    var kind by remember { mutableStateOf("Wheel") }
    Tabs(listOf("Wheel", "Values", "Harmony"), kind, Modifier.fillMaxWidth()) { kind = it }
    when (kind) {
        "Wheel" -> Box(Modifier.fillMaxWidth(), Alignment.Center) { Wheel(e.hsb) { put(e, it) } }
        "Values" -> Values(e)
        else -> Harmony(e)
    }
}

private fun put(e: Editor, c: Hsb) = e.pickColour(c.colour, c)

private const val RING_FROM = -20f
private const val RING_SWEEP = 310f
private const val HUE_FROM = -10f
private const val HUE_SWEEP = 290f

/** The hue at the open end of the ring. */
private const val HUE_START = 30f

/** The picker from the app icon: an open ring for brightness, the wheel of hues, and saturation against brightness inside. */
@Composable
internal fun Wheel(value: Hsb, onChange: (Hsb) -> Unit) {
    val p = LocalPalette.current
    val now by rememberUpdatedState(value)
    val change by rememberUpdatedState(onChange)
    Canvas(
        Modifier.size(272.dp).semantics { contentDescription = "Colour wheel" }.pointerInput(Unit) {
            awaitEachGesture {
                val down = awaitFirstDown()
                val u = size.width / 280f
                val c = Offset(140 * u, 140 * u)
                val far = (down.position - c).getDistance() / u
                fun turn(q: Offset, from: Float, sweep: Float): Float {
                    val a = ((atan2(q.y - c.y, q.x - c.x) * 180 / PI).toFloat() - from).mod(360f)
                    return if (a <= sweep) a / sweep else if (a < sweep + (360 - sweep) / 2) 1f else 0f
                }
                fun put(q: Offset) {
                    when {
                        far > 113 -> change(now.copy(brightness = turn(q, RING_FROM, RING_SWEEP)))
                        far > 73 -> change(now.copy(hue = (HUE_START + 359.9f * turn(q, HUE_FROM, HUE_SWEEP)).mod(360f)))
                        else -> {
                            val d = (q - c) / u
                            val k = 68 / maxOf(68f, d.getDistance())
                            change(now.copy(saturation = (d.x * k / 68 + 1) / 2, brightness = 1 - (d.y * k / 68 + 1) / 2))
                        }
                    }
                }
                put(down.position)
                down.consume()
                drag(down.id) { put(it.position); it.consume() }
            }
        },
    ) {
        val u = size.width / 280f
        val c = center
        fun at(angle: Float, r: Float) = c + Offset(cos(angle * PI / 180).toFloat(), sin(angle * PI / 180).toFloat()) * (r * u)
        fun arc(from: Float, sweep: Float, r: Float, w: Float, colour: Color, round: Boolean) = drawArc(
            colour, from, sweep, false, c - Offset(r * u, r * u), Size(r * 2 * u, r * 2 * u),
            style = Stroke(w * u, cap = if (round) StrokeCap.Round else StrokeCap.Butt),
        )
        arc(RING_FROM, RING_SWEEP, 129f, 14f, p.track, true)
        arc(RING_FROM, RING_SWEEP * now.brightness, 129f, 14f, p.text, true)
        val steps = 145
        val hue = { i: Int -> Color.hsv((HUE_START + 360f * i / steps).mod(360f), .8f, .95f) }
        // The two round ends first, so the flat steps cover their inner halves.
        drawCircle(hue(0), 16 * u, at(HUE_FROM, 97f))
        drawCircle(hue(steps - 1), 16 * u, at(HUE_FROM + HUE_SWEEP, 97f))
        for (i in 0 until steps) arc(HUE_FROM + HUE_SWEEP * i / steps, HUE_SWEEP / steps + .4f, 97f, 32f, hue(i), false)
        val r = 68 * u
        val full = Color.hsv(now.hue, 1f, 1f)
        drawCircle(Brush.horizontalGradient(listOf(Color.White, full), c.x - r, c.x + r), r)
        drawCircle(Brush.verticalGradient(listOf(Color.Transparent, Color.Black), c.y - r, c.y + r), r)
        knob(at(RING_FROM + RING_SWEEP * now.brightness, 129f), 11 * u, p.text, p.panel, 4 * u)
        val h = (now.hue - HUE_START).mod(360f) / 360f
        knob(at(HUE_FROM + HUE_SWEEP * h, 97f), 17 * u, full, Color.White, 4 * u)
        val d = Offset(now.saturation * 2 - 1, 1 - now.brightness * 2)
        val inside = d / maxOf(1f, d.getDistance())
        knob(c + inside * r, 11 * u, now.colour, Color.White, 4 * u)
        knob(Offset(232 * u, 48 * u), 25 * u, now.colour, p.panel, 6 * u)
    }
}

private fun DrawScope.knob(at: Offset, r: Float, fill: Color, ring: Color, width: Float) {
    drawCircle(fill, r, at)
    drawCircle(ring, r, at, style = Stroke(width))
}

@Composable
private fun Values(e: Editor) {
    val c = e.colour
    val h = e.hsb
    @Composable
    fun part(name: String, v: Float, top: Float, unit: String, change: (Float) -> Unit) =
        ValueSlider(name, v, 0f..top, text = { "${it.roundToInt()}$unit" }) { change(it) }
    part("Hue", h.hue, 360f, "°") { put(e, h.copy(hue = it)) }
    part("Saturation", h.saturation * 100, 100f, "%") { put(e, h.copy(saturation = it / 100)) }
    part("Brightness", h.brightness * 100, 100f, "%") { put(e, h.copy(brightness = it / 100)) }
    part("Red", c.red * 255, 255f, "") { e.pickColour(c.copy(red = it / 255)) }
    part("Green", c.green * 255, 255f, "") { e.pickColour(c.copy(green = it / 255)) }
    part("Blue", c.blue * 255, 255f, "") { e.pickColour(c.copy(blue = it / 255)) }
    Heading("Colour code ${c.hex.uppercase()}")
}

@Composable
private fun Harmony(e: Editor) {
    var kind by remember { mutableStateOf("Opposite") }
    val turns = mapOf(
        "Opposite" to listOf(0f, 180f), "Split" to listOf(0f, 150f, 210f), "Neighbours" to listOf(-30f, 0f, 30f),
        "Three" to listOf(0f, 120f, 240f), "Four" to listOf(0f, 90f, 180f, 270f),
    )
    Wheel(e.hsb) { put(e, it) }
    Grid(turns.keys.toList(), 3) { k, m -> Choice(k, m, on = k == kind) { kind = k } }
    val base = e.hsb
    Cells(turns.getValue(kind).flatMap { t -> listOf(1f, .7f).map { b -> Hsb((base.hue + t).mod(360f), base.saturation, base.brightness * b).colour } }, e)
}

/** The colours the user keeps with this picture. */
@Composable
fun Palettes(e: Editor, links: EditorLinks) {
    Heading(e.paletteName)
    Cells(e.palette, e)
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Choice("From photo", Modifier.weight(1f), icon = Lines.Image, onTap = links.photoPalette)
        Choice("New palette", Modifier.weight(1f), icon = Lines.Plus) { e.newPalette() }
    }
}

@Composable
private fun Cells(all: List<Color>, e: Editor) = ColourCells(all) { e.pickColour(it) }

@Composable
internal fun ColourCells(all: List<Color>, onPick: (Color) -> Unit) = Grid(all, 6, 4.dp) { c, m ->
    val shape = RoundedCornerShape(12.dp)
    Box(m.height(44.dp).clip(shape).background(c).border(1.dp, Color(0x2EFFFFFF), shape).tap(c.hex) { onPick(c) })
}
