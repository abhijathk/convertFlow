package app.brushflow.editor

import app.brushflow.app.mainColours
import app.brushflow.ui.Picker
import kotlin.math.abs
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.addJsonArray
import kotlinx.serialization.json.add
import app.brushflow.ui.Label
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.padding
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

/** The ways to choose a colour. */
enum class ColourWay { Wheel, Values, Harmony, Swatches }

@Composable
fun ColourPanel(e: Editor, links: EditorLinks) {
    Tabs(ColourWay.entries, e.colourWay, Modifier.fillMaxWidth()) { e.colourWay = it }
    if (e.colourWay == ColourWay.Swatches) return Swatches(e, links)
    ColourPicker(e)
    if (e.colourWay == ColourWay.Wheel) Palettes(e, links)
}

/** The picker itself. */
@Composable
fun ColourPicker(e: Editor) = when (e.colourWay) {
    ColourWay.Values -> Values(e)
    ColourWay.Harmony -> Harmony(e)
    else -> Box(Modifier.fillMaxWidth(), Alignment.Center) { Wheel(e.hsb) { put(e, it) } }
}

/** The right column of an upright tablet. */
@Composable
fun ColourMore(e: Editor, links: EditorLinks) {
    Grid(listOf(ColourWay.Wheel, ColourWay.Values, ColourWay.Harmony), 3) { w, m -> Choice(w.name, m, on = e.colourWay == w || w == ColourWay.Wheel && e.colourWay == ColourWay.Swatches, side = 2.dp) { e.colourWay = w } }
    Palettes(e, links)
    Codes(e)
    Swatches(e, links, first = false)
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

/** The colour's code and the profile it is meant in. */
@Composable
private fun Codes(e: Editor) = Pairs(
    { m ->
        var open by remember { mutableStateOf(false) }
        Box(m) {
            Picker("Hex", e.colour.hex.drop(1).uppercase(), Modifier.fillMaxWidth()) { open = true }
            if (open) Window("Colour code", { open = false }) {
                var text by remember { mutableStateOf(e.colour.hex.drop(1).uppercase()) }
                fun take() { colourOf("#" + text.trim().removePrefix("#"))?.let { e.pickColour(it) } ?: e.say("A colour code has six letters or digits") }
                Field(text, "Hex", Modifier.fillMaxWidth(), focus = true, onDone = { open = false; take() }) { text = it }
                WindowButtons("Use it", { open = false }, ::take)
            }
        }
    },
    { m -> Picker("Profile", e.picture?.profile?.let { if (it.startsWith("sRGB")) "sRGB" else it } ?: "None", m) { e.menu("edit.assignProfile") } },
)

/** Four or three numbers in one field; tapped, each has a slider. */
@Composable
private fun Parts(name: String, m: Modifier, names: List<String>, now: List<Float>, ranges: List<ClosedFloatingPointRange<Float>>, change: (List<Float>) -> Unit) {
    var held by remember { mutableStateOf<List<Float>?>(null) }
    var open by remember { mutableStateOf(false) }
    Box(m) {
        Picker(name, now.joinToString(" ") { it.roundToInt().toString() }, Modifier.fillMaxWidth()) { held = now; open = true }
        // While the window is open it keeps its own numbers: one colour can have several.
        if (open) Floating({ open = false }) {
            val v = held ?: now
            for (i in names.indices) ValueSlider(names[i], v[i], ranges[i], Modifier.width(276.dp), text = { it.roundToInt().toString() }) { x -> held = v.mapIndexed { n, o -> if (n == i) x.roundToInt().toFloat() else o }.also(change) }
        }
    }
}

@Composable
private fun Values(e: Editor) {
    var behind by remember { mutableStateOf(false) }
    val at = if (behind) (e.colourAt + 1) % e.colours.size else e.colourAt
    val c = e.colours[at]
    val h = if (behind) c.hsb() else e.hsb
    fun set(to: Color, like: Hsb? = null) = if (behind) e.colours[at] = to else e.pickColour(to, like ?: to.hsb(e.hsb))
    val p = LocalPalette.current
    Row(Modifier.padding(start = 5.dp, top = 5.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        val front = e.colour
        val back = e.colours[(e.colourAt + 1) % e.colours.size]
        Canvas(Modifier.size(76.dp, 60.dp)) {
            val r = 21.dp.toPx()
            val a = Offset(r, r)
            val b = Offset(51.dp.toPx(), 37.dp.toPx())
            fun fill() { drawCircle(p.text, r + 3.dp.toPx(), a); drawCircle(front, r, a) }
            if (behind) fill()
            drawCircle(p.panel, r, b)
            drawCircle(back, r - 4.5.dp.toPx(), b, style = Stroke(9.dp.toPx()))
            drawCircle(p.text, r + 1.dp.toPx(), b, style = Stroke(2.dp.toPx()))
            if (!behind) {
                // The one in front lies over the ring behind it.
                fill()
                drawCircle(back, r - 4.5.dp.toPx(), b, style = Stroke(9.dp.toPx()))
                drawCircle(p.text, r + 1.dp.toPx(), b, style = Stroke(2.dp.toPx()))
            }
        }
        Label(if (behind) "The stroke colour is in hand" else "Fill in front, stroke behind", lines = 2)
    }
    Heading("Value")
    if (!behind) Codes(e)
    @Composable
    fun part(name: String, v: Float, top: Float, unit: String, change: (Float) -> Unit) = ValueSlider(name, v, 0f..top, text = { "${it.roundToInt()}$unit" }) { change(it) }
    part("R", c.red * 255, 255f, "") { set(c.copy(red = it / 255)) }
    part("G", c.green * 255, 255f, "") { set(c.copy(green = it / 255)) }
    part("B", c.blue * 255, 255f, "") { set(c.copy(blue = it / 255)) }
    Heading("HSB")
    part("Hue", h.hue, 360f, "°") { h.copy(hue = it).let { n -> set(n.colour, n) } }
    part("Saturation", h.saturation * 100, 100f, "%") { h.copy(saturation = it / 100).let { n -> set(n.colour, n) } }
    part("Brightness", h.brightness * 100, 100f, "%") { h.copy(brightness = it / 100).let { n -> set(n.colour, n) } }
    Pairs(
        { m -> Parts("CMYK", m, listOf("Cyan", "Magenta", "Yellow", "Black"), c.inks(), List(4) { 0f..100f }) { set(ofInks(it)) } },
        { m -> Parts("Lab", m, listOf("Lightness", "Green to red", "Blue to yellow"), c.lab(), listOf(0f..100f, -128f..127f, -128f..127f)) { set(ofLab(it)) } },
    )
    Heading("Fill and stroke")
    Acts(
        2, Act("Fill", on = !behind) { behind = false }, Act("Stroke", on = behind) { behind = true },
        Act("Swap colours") {
            val i = e.colourAt
            val j = (i + 1) % e.colours.size
            val was = e.colours[i]
            val other = e.colours[j]
            e.colours[j] = was
            e.pickColour(other)
        },
        Act("Black and white") { e.colours[(e.colourAt + 1) % e.colours.size] = Color.White; e.pickColour(Color.Black) },
    )
    Choice("Gamut Warning", Modifier.fillMaxWidth(), on = e.picture?.gamutWarning == true) { e.menu("view.gamutWarning") }
}

/** Colours that go together, by how far around the ring they stand from the one in hand. */
private val Together = mapOf(
    "Opposite" to listOf(0f, 180f), "Split" to listOf(0f, 158f, 224f), "Triad" to listOf(0f, 120f, 240f),
    "Four" to listOf(0f, 90f, 180f, 270f), "Near" to listOf(0f, -30f, 30f), "Shades" to listOf(0f),
)

private fun harmony(kind: String, base: Hsb): List<Color> {
    val turns = Together.getValue(kind)
    if (kind == "Shades") return listOf(1f, .8f, .6f, .4f, .22f).map { base.copy(brightness = base.brightness * it).colour }
    val main = turns.map { base.copy(hue = (base.hue + it).mod(360f)) }
    // Paler ones fill up to five.
    return (main + main.map { it.copy(saturation = it.saturation * .5f, brightness = (it.brightness + 1) / 2) }).take(5).map { it.colour }
}

/** Gives the active layer the colours of the harmony. Its light and dark stay as they are. */
internal fun Editor.recolour() {
    // The darkest of them takes the dark parts, the lightest the light ones.
    val sorted = harmony(harmony, hsb).sortedBy { it.red * .3f + it.green * .59f + it.blue * .11f }
    run {
        try {
            together(listOf(
                "image.adjustments.gradientMap" to buildJsonObject { putJsonArray("stops") { sorted.forEachIndexed { i, c -> addJsonArray { add(i / (sorted.size - 1f)); add(c.hex) } } } },
                "edit.fade" to buildJsonObject { put("opacity", 100); put("mode", "color") },
            ))
        } finally {
            strokeDone()
        }
    }
}

@Composable
private fun Harmony(e: Editor) {
    val kind = e.harmony
    val base = e.hsb
    val turns = Together.getValue(kind)
    val now by rememberUpdatedState(base)
    val all by rememberUpdatedState(turns)
    val p = LocalPalette.current
    Box(Modifier.fillMaxWidth(), Alignment.Center) {
        Canvas(
            Modifier.size(236.dp).semantics { contentDescription = "Colours together" }.pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    fun hue(o: Offset) = (atan2(o.x - size.width / 2f, size.height / 2f - o.y) * 180 / PI).toFloat().mod(360f)
                    val at = hue(down.position)
                    // The nearest of them follows the finger and takes the others along.
                    val mine = all.minBy { t -> abs((now.hue + t - at + 540).mod(360f) - 180) }
                    fun turn(o: Offset) = put(e, now.copy(hue = (hue(o) - mine).mod(360f)))
                    drag(down.id) { turn(it.position); it.consume() }
                }
            },
        ) {
            val u = size.width / 242f
            val r = 104 * u
            for (i in 0 until 72) drawArc(Color.hsv(i * 5f, .8f, .95f), i * 5f - 90, 5.6f, false, center - Offset(r, r), Size(r * 2, r * 2), style = Stroke(32 * u))
            val dots = turns.map { t -> ((base.hue + t - 90) * PI / 180).toFloat().let { center + Offset(cos(it), sin(it)) * r } }
            for (i in dots.indices) if (dots.size > 1 && (dots.size > 2 || i == 0)) drawLine(p.text, dots[i], dots[(i + 1) % dots.size], 2.5f * u)
            turns.forEachIndexed { i, t -> knob(dots[i], 17 * u, Color.hsv((base.hue + t).mod(360f), .8f, .97f), Color.White, 4 * u) }
        }
    }
    Grid(Together.keys.toList(), 3) { k, m -> Choice(k, m, on = k == kind) { e.harmony = k } }
    Heading("These colours")
    val these = harmony(kind, base)
    Cells(these, e, 5)
    Acts(
        2, Act("Save to palette", new = true) { e.addToPalette(these); e.say("Added to ${e.paletteName}") },
        Act("Recolour the layer", new = true) { e.recolour() },
    )
    Heading("Lightness")
    ValueSlider("Brightness", base.brightness * 100, 0f..100f, text = { "${it.roundToInt()}%" }) { put(e, base.copy(brightness = it / 100)) }
    ValueSlider("Saturation", base.saturation * 100, 0f..100f, text = { "${it.roundToInt()}%" }) { put(e, base.copy(saturation = it / 100)) }
}

/** The palette in use. */
@Composable
fun Palettes(e: Editor, links: EditorLinks) {
    Heading(e.paletteName)
    Cells(e.palette, e) { c -> e.dropFromPalette(c) }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Choice("From photo", Modifier.weight(1f), new = true, onTap = links.photoPalette)
        Choice("New palette", Modifier.weight(1f)) { e.newPalette() }
    }
}

/** Every palette the user has, and ways to more. */
@Composable
private fun Swatches(e: Editor, links: EditorLinks, first: Boolean = true) {
    var renaming by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { e.readPalettes() }
    if (first) {
        Heading(e.paletteName)
        Cells(e.palette, e) { c -> e.dropFromPalette(c) }
    }
    if (e.lately.isNotEmpty()) {
        Heading("Used lately")
        Cells(e.lately, e)
    }
    Heading("My palettes")
    Grid(e.palettes.keys.toList(), 2) { n, m -> Choice(ours(n), m, on = n == e.paletteName, onLong = { renaming = n }) { e.usePalette(n) } }
    renaming?.let { n -> PaletteWindow(e, n) { renaming = null } }
    Heading("Make one")
    Acts(
        2, Act("From this photo", new = true) { e.small?.let { (px, w, h) -> e.newPalette(mainColours(argbOf(px, w * h)), e.picture?.name ?: "Photo") } }, Act("From the camera", new = true) { links.cameraPalette() },
        Act("From harmony", new = true) { e.newPalette(harmony(e.harmony, e.hsb), "${e.harmony} ${e.colour.hex.drop(1).uppercase()}") }, Act("New palette") { e.newPalette() },
    )
    Heading("Files")
    Acts(
        2, Act("Import swatches") { links.pick { path -> e.importPalettes(path) } },
        Act("Export swatches") { e.keepPalette(); links.keep("${ours(e.paletteName)}.ase", "swatches.export", buildJsonObject { put("group", e.paletteName) }) },
    )
    Hollow("Hold a palette to rename or delete it. Hold a colour to take it out.")
}

@Composable
private fun PaletteWindow(e: Editor, name: String, close: () -> Unit) = Window("Palette", close) {
    var text by remember { mutableStateOf(ours(name)) }
    Field(text, "Name", Modifier.fillMaxWidth()) { text = it }
    Choice("Delete this palette", Modifier.fillMaxWidth()) { close(); e.deletePalette(name) }
    WindowButtons("Rename", close) { if (text.isNotBlank() && text != ours(name)) e.renamePalette(name, text.trim()) }
}

@Composable
private fun Cells(all: List<Color>, e: Editor, columns: Int = 6, onLong: ((Color) -> Unit)? = null) = ColourCells(all, columns, onLong, { Modifier.carries(e, it) }) { e.pickColour(it) }

@Composable
internal fun ColourCells(all: List<Color>, columns: Int = 6, onLong: ((Color) -> Unit)? = null, more: (Color) -> Modifier = { Modifier }, onPick: (Color) -> Unit) = Grid(all, columns, 4.dp) { c, m ->
    val shape = RoundedCornerShape(12.dp)
    Box(m.height(44.dp).clip(shape).background(c).border(1.dp, Color(0x2EFFFFFF), shape).then(more(c)).tap(c.hex, onLong = onLong?.let { { it(c) } }) { onPick(c) })
}
