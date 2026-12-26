package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.brushflow.engine.paramsOf
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.outline
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.roundToInt

/** The settings of an adjustment while the user changes them. [send] gets what changed and whether the finger has lifted. */
class Knobs(val kind: String, start: JsonObject, private val send: (JsonObject, Boolean) -> Unit) {
    var now by mutableStateOf(start)
        private set
    private var changed = JsonObject(emptyMap())
    private var touching = false

    /** What differs from the engine's own start. */
    val own get() = changed

    /** The picture has other values: after undo, or after the engine worked some out. */
    fun follow(values: JsonObject) {
        if (touching) return
        now = JsonObject(now + values)
        changed = JsonObject(emptyMap())
    }

    fun set(vararg all: Pair<String, JsonElement>, last: Boolean = true) {
        now = JsonObject(now + all)
        changed = JsonObject(changed + all)
        touching = !last
        send(changed, last)
    }

    fun set(name: String, v: Float, last: Boolean) = set(name to JsonPrimitive(v), last = last)
    fun done() {
        touching = false
        if (changed.isNotEmpty()) send(changed, true)
    }

    fun list(name: String, size: Int) = (now[name] as? JsonArray)?.map { it.jsonPrimitive.float } ?: List(size) { 0f }
    fun put(name: String, i: Int, v: Float, size: Int) = set(name to JsonArray(list(name, size).mapIndexed { n, x -> JsonPrimitive(if (n == i) v else x) }), last = false)
}

/** Signs and hundredths the way the design writes them. */
internal fun signed(v: Float, digits: Int = 0): String {
    val r = fixed(abs(v), digits)
    return if (r.toFloat() == 0f) r else (if (v < 0) "−" else "+") + r
}

internal fun fixed(v: Float, digits: Int): String {
    if (digits == 0) return v.roundToInt().toString()
    val f = 10f.pow(digits).roundToInt()
    val n = (abs(v) * f).roundToInt()
    return (if (v < 0 && n > 0) "−" else "") + "${n / f}.${(n % f).toString().padStart(digits, '0')}"
}

private fun round(v: Float, digits: Int) = 10f.pow(digits).let { (v * it).roundToInt() / it }

/** A slider for one number. Without [from] it runs as far below zero as above. */
@Composable
internal fun Knobs.Number(label: String, name: String, to: Float, from: Float = -to, digits: Int = 0, curve: Float = 1f, text: (Float) -> String = { if (from < 0) signed(it, digits) else fixed(it, digits) }, start: Float = 0f) =
    ValueSlider(label, now.number(name, start), from..to, Modifier.fillMaxWidth(), curve, text, onDone = ::done) { set(name, round(it, digits), false) }

/** A slider for one number out of a list. */
@Composable
private fun Knobs.Part(label: String, name: String, i: Int, size: Int, to: Float, unit: String = "", from: Float = -to) =
    ValueSlider(label, list(name, size)[i], from..to, Modifier.fillMaxWidth(), text = { (if (unit == "%" && from == 0f) fixed(it, 0) else signed(it)) + unit }, onDone = ::done) { put(name, i, it.roundToInt().toFloat(), size) }

@Composable
private fun Knobs.Flag(label: String, name: String) = Toggle(label, now.on(name)) { set(name to JsonPrimitive(it)) }

private val ToneNames = listOf("points" to "RGB", "red" to "Red", "green" to "Green", "blue" to "Blue", "cyan" to "Cyan", "magenta" to "Magenta", "yellow" to "Yellow", "black" to "Black", "lightness" to "Lightness", "a" to "A", "b" to "B")

/** The channels this picture has, the whole one first. */
private fun Knobs.channels() = ToneNames.filter { it.first == "points" || it.first in now }

private val ReadyCurves = listOf(
    "Straight" to listOf(0 to 0, 255 to 255), "Softer contrast" to listOf(0 to 0, 64 to 76, 191 to 180, 255 to 255), "More contrast" to listOf(0 to 0, 64 to 52, 191 to 204, 255 to 255),
    "Strong contrast" to listOf(0 to 0, 64 to 40, 191 to 216, 255 to 255), "Lighter" to listOf(0 to 0, 120 to 146, 255 to 255), "Darker" to listOf(0 to 0, 136 to 110, 255 to 255),
    "Faded" to listOf(0 to 38, 128 to 132, 255 to 232), "Negative" to listOf(0 to 255, 255 to 0),
)

private fun curve(points: List<Pair<Int, Int>>) = JsonArray(points.map { (a, b) -> JsonArray(listOf(JsonPrimitive(a), JsonPrimitive(b))) })

/** What the forms remember only while they show: the channel or colour range in hand, and the picked point of a curve. */
class FormView {
    var part by mutableStateOf("")
    var point by mutableStateOf(-1)
}

/** The choices that stand above the values: the channel, the preset. */
@Composable
internal fun Knobs.Head(e: Editor, v: FormView) {
    when (kind) {
        "curves" -> {
            val all = channels()
            val at = v.part.ifEmpty { "points" }
            Pairs(
                { m -> ChoicePicker("Channel", at, all.map { it.first }, m, { n -> all.first { it.first == n }.second }) { v.part = it; v.point = -1 } },
                { m ->
                    val ready = ReadyCurves.map { it.first }
                    val on = ReadyCurves.firstOrNull { (_, c) -> now[at]?.jsonArray?.map { it.jsonArray.map { x -> x.jsonPrimitive.float.roundToInt() } } == c.map { listOf(it.first, it.second) } }?.first ?: "Custom"
                    ChoicePicker("Preset", if (on == "Straight") "Custom" else on, ready, m, { it }) { n -> set(at to curve(ReadyCurves.first { it.first == n }.second)) }
                },
            )
        }
        "channelMixer" -> {
            val outs = ToneNames.drop(1).filter { (now[it.first] as? JsonArray) != null }
            Pairs(
                { m -> ChoicePicker("Output", if (now.on("monochrome")) "gray" else v.part.ifEmpty { outs.first().first }, if (now.on("monochrome")) listOf("gray") else outs.map { it.first }, m, { n -> outs.firstOrNull { it.first == n }?.second ?: "Grey" }) { v.part = it } },
                { m -> ChoicePicker("Preset", "Custom", Mixes.map { it.first }, m, { it }) { n -> set(*Mixes.first { it.first == n }.second.toTypedArray()) } },
            )
        }
        "selectiveColor" -> Pairs(
            { m -> ChoicePicker("Colours", v.part.ifEmpty { "reds" }, Ranges + listOf("whites", "neutrals", "blacks"), m, ::called) { v.part = it } },
            { m -> ChoicePicker("Method", now.word("method").ifEmpty { "relative" }, listOf("relative", "absolute"), m) { set("method" to JsonPrimitive(it)) } },
        )
        else -> Unit
    }
}

private val Ranges = listOf("reds", "yellows", "greens", "cyans", "blues", "magentas")
private fun called(s: String) = if (s == "neutrals") "Greys" else words(s)
private fun row(vararg v: Int) = JsonArray(v.map(::JsonPrimitive))
private val Mixes = listOf(
    "Unchanged" to listOf("monochrome" to JsonPrimitive(false), "red" to row(100, 0, 0, 0), "green" to row(0, 100, 0, 0), "blue" to row(0, 0, 100, 0)),
    "Grey, red filter" to listOf("monochrome" to JsonPrimitive(true), "gray" to row(100, 0, 0, 0)),
    "Grey, orange filter" to listOf("monochrome" to JsonPrimitive(true), "gray" to row(50, 50, 0, 0)),
    "Grey, green filter" to listOf("monochrome" to JsonPrimitive(true), "gray" to row(0, 100, 0, 0)),
    "Grey, blue filter" to listOf("monochrome" to JsonPrimitive(true), "gray" to row(0, 0, 100, 0)),
    "Infrared" to listOf("monochrome" to JsonPrimitive(true), "gray" to row(-70, 200, -30, 0)),
    "Swap red and blue" to listOf("monochrome" to JsonPrimitive(false), "red" to row(0, 0, 100, 0), "green" to row(0, 100, 0, 0), "blue" to row(100, 0, 0, 0)),
)

private val Filters = listOf("warming85" to "Warm (85)", "warmingLBA" to "Warm (LBA)", "warming81" to "Warm (81)", "cooling80" to "Cool (80)", "coolingLBB" to "Cool (LBB)", "cooling82" to "Cool (82)") +
    listOf("red", "orange", "yellow", "green", "cyan", "blue", "violet", "magenta", "sepia", "deepRed", "deepBlue", "deepEmerald", "deepYellow", "underwater").map { it to words(it) }
private val FilterColours = listOf("warming85" to "#ec8a00", "red" to "#ea1a1a", "cooling80" to "#006dff", "deepEmerald" to "#008c8c")

private val Looks = listOf("none" to "None", "warm" to "Late sun", "cool" to "Cool morning", "tealOrange" to "Teal and orange", "bleachBypass" to "Bleach bypass", "fadedFilm" to "Faded film", "dayForNight" to "Day for night", "monoContrast" to "Hard grey", "crossProcess" to "Cross process")

/** The values themselves. False when this kind has no form of its own and the general one has to do. */
@Composable
internal fun Knobs.Body(e: Editor, v: FormView): Boolean {
    when (kind) {
        "curves" -> CurveEditor(e, this, v)
        "levels" -> Levels(e, v)
        "hueSaturation" -> {
            val range = v.part.takeIf { it in Ranges }
            val tint = now.on("colorize")
            Box(Modifier.fillMaxWidth().height(12.dp).clip(RoundedCornerShape(6.dp)).background(Brush.horizontalGradient((0..6).map { Color.hsv(it * 60f % 360, .8f, .95f) })))
            val at = now[range.orEmpty()] as? JsonObject
            @Composable
            fun part(label: String, name: String, to: Float, from: Float = -to) {
                if (range == null || at == null) return Number(label, name, to, from)
                ValueSlider(label, at.number(name), from..to, Modifier.fillMaxWidth(), text = { signed(it) }, onDone = ::done) { set(range to at.with(name, JsonPrimitive(it.roundToInt())), last = false) }
            }
            if (tint) { Number("Hue", "hue", 360f, 0f); Number("Saturation", "saturation", 100f, 0f) } else { part("Hue", "hue", 180f); part("Saturation", "saturation", 100f) }
            part("Lightness", "lightness", 100f)
            if (!tint) ChoicePicker("Colours", range ?: "all", listOf("all") + Ranges, Modifier.fillMaxWidth(.5f)) { v.part = it }
            if (!tint && range != null && at != null) Range(range, at)
            Toggle("Colourise", tint) { on ->
                if (on) set("colorize" to JsonPrimitive(true), "hue" to JsonPrimitive(e.colour.hsb().hue.roundToInt()), "saturation" to JsonPrimitive(25), "lightness" to JsonPrimitive(0))
                else set("colorize" to JsonPrimitive(false), "hue" to JsonPrimitive(0), "saturation" to JsonPrimitive(0), "lightness" to JsonPrimitive(0))
            }
        }
        "colorBalance" -> {
            val at = v.part.ifEmpty { "midtones" }
            app.brushflow.ui.Grid(listOf("shadows", "midtones", "highlights"), 3) { t, m -> Choice(words(t), m, on = at == t, side = 2.dp) { v.part = t } }
            for ((i, name) in listOf("Cyan to red", "Magenta to green", "Yellow to blue").withIndex()) Part(name, at, i, 3, 100f)
            Flag("Keep brightness", "preserveLuminosity")
        }
        "blackWhite" -> {
            for (r in Ranges) Number(words(r), r, 300f, -200f, text = { "${it.roundToInt()}%" })
            Flag("Tint", "tint")
            if (now.on("tint")) ColourField(e, "Tint colour", colourOf(now.word("tintColor")) ?: Color(0xFFE1D3B3), Modifier.fillMaxWidth()) { set("tintColor" to JsonPrimitive(it.hex)) }
        }
        "channelMixer" -> {
            val outs = ToneNames.drop(1).filter { (now[it.first] as? JsonArray) != null }
            val at = if (now.on("monochrome")) "gray" else v.part.ifEmpty { outs.first().first }
            val inks = "cyan" in now
            val names = if (inks) listOf("Cyan", "Magenta", "Yellow", "Black", "Constant") else listOf("Red", "Green", "Blue", "Constant")
            names.forEachIndexed { i, n -> Part(n, at, i, names.size, 200f, "%") }
            val sum = list(at, names.size).dropLast(1).sum().roundToInt()
            Label("In all $sum%" + if (sum > 100) ". Above 100% light areas lose detail." else "", size = 13, colour = LocalPalette.current.secondary, lines = 2)
            if (!inks) Toggle("One colour only", now.on("monochrome")) { on -> if (on) set("monochrome" to JsonPrimitive(true), "gray" to row(40, 40, 20, 0)) else set("monochrome" to JsonPrimitive(false)) }
        }
        "selectiveColor" -> for ((i, n) in listOf("Cyan", "Magenta", "Yellow", "Black").withIndex()) Part(n, v.part.ifEmpty { "reds" }, i, 4, 100f, "%")
        "gradientMap" -> GradientMap(e)
        "brightnessContrast" -> {
            Number("Brightness", "brightness", 150f)
            Number("Contrast", "contrast", 100f, -50f)
            Flag("Older method", "legacy")
        }
        "exposure" -> {
            Number("Exposure", "exposure", 5f, digits = 2)
            Number("Offset", "offset", .5f, digits = 3)
            Number("Gamma", "gamma", 9.99f, .01f, 2, 3.3f, start = 1f)
            Acts(3, *listOf("Black", "Grey", "White").map { n -> Act(n) { e.askPlace("Tap what should be ${n.lowercase()}") { at -> expose(e, n, at) } } }.toTypedArray())
        }
        "vibrance" -> {
            Number("Vibrance", "vibrance", 100f)
            Number("Saturation", "saturation", 100f)
            Label("Vibrance protects skin tones.", size = 13, colour = LocalPalette.current.secondary)
            if (!now.on("useLegacy")) { Number("Warmth", "temperature", 100f); Number("Tint", "tint", 100f) }
            Flag("Older method", "useLegacy")
        }
        "light" -> {
            Number("Exposure", "exposure", 5f, digits = 2)
            for (n in listOf("contrast", "highlights", "shadows", "whites", "blacks")) Number(words(n), n, 100f)
        }
        "clarityDehaze" -> { Number("Clarity", "clarity", 100f); Number("Dehaze", "dehaze", 100f) }
        "grain" -> {
            for ((n, s) in listOf("amount" to 0f, "size" to 25f, "roughness" to 50f)) Number(words(n), n, 100f, 0f, text = { "${it.roundToInt()}%" }, start = s)
        }
        "photoFilter" -> {
            val c = now.word("color")
            app.brushflow.ui.Grid(FilterColours, 4) { (id, hex), m ->
                Box(m.height(48.dp).clip(RoundedCornerShape(14.dp)).background(colourOf(hex)!!).outline(c == hex, 14.dp).tap(Filters.first { it.first == id }.second) { set("filter" to JsonPrimitive(id), "color" to JsonPrimitive(hex)) })
            }
            Pairs(
                { m -> ChoicePicker("Filter", now.word("filter").ifEmpty { FilterColours.firstOrNull { it.second == c }?.first ?: "custom" }, Filters.map { it.first }, m, { n -> Filters.firstOrNull { it.first == n }?.second ?: "Custom" }) { set("filter" to JsonPrimitive(it)) } },
                { m -> ColourField(e, "Colour", colourOf(c) ?: Color(0xFFEC8A00), m) { set("color" to JsonPrimitive(it.hex), "filter" to JsonPrimitive("")) } },
            )
            Number("Density", "density", 100f, 0f, text = { "${it.roundToInt()}%" }, start = 25f)
            Flag("Keep brightness", "preserveLuminosity")
        }
        "colorLookup" -> {
            val layer = e.picture?.active?.takeIf { e.task == null }
            // The engine does not say which look a layer holds, so the layer carries its name.
            fun use(name: String, value: Pair<String, JsonElement>) {
                if (layer == null) set(value)
                else e.live(listOf("layer.setAdjustment" to JsonObject(mapOf("layer" to JsonPrimitive(layer.id), value)), "layer.setProps" to buildJsonObject { put("layer", layer.id); put("name", name) }), true)
            }
            val shown = if (layer != null) layer.name.takeIf { !it.startsWith("Color Lookup") } ?: "None" else Looks.firstOrNull { it.first == now.word("lut") }?.second ?: now.word("file").substringAfterLast('/').ifEmpty { "None" }
            ChoicePicker("3D LUT", shown, Looks.map { it.second }, Modifier.fillMaxWidth(), { it }) { n -> use(if (n == "None") "Color Lookup" else n, "lut" to JsonPrimitive(Looks.first { it.second == n }.first)) }
            layer?.let { Strength(e, it, Modifier.fillMaxWidth()) }
            Acts(
                2, Act("Load a LUT") { e.links?.pick?.invoke { path -> use(path.substringAfterLast('/').substringBeforeLast('.'), "file" to JsonPrimitive(path)) } },
                Act("Export LUT", layer != null) { e.links?.keep?.invoke("${layer?.name}.cube", "file.export.colorLookupTables", buildJsonObject { put("scope", "selected") }) },
            )
            ChoicePicker("Interpolation", now.word("interpolation").ifEmpty { "tetrahedral" }, listOf("tetrahedral", "trilinear"), Modifier.fillMaxWidth()) { set("interpolation" to JsonPrimitive(it)) }
            Flag("Dither", "dither")
        }
        "posterize" -> Number("Levels", "levels", 255f, 2f, curve = 3f, start = 4f)
        "threshold" -> {
            ToneHill(e, now.number("level", 128f) / 255)
            Number("Threshold", "level", 255f, 1f, start = 128f)
        }
        "invert" -> Label("Every colour turns into its opposite. Nothing to set here.", colour = LocalPalette.current.secondary, lines = 3)
        "shadowsHighlights" -> {
            fun percent(x: Float) = "${x.roundToInt()}%"
            Number("Shadows", "shadowAmount", 100f, 0f, text = ::percent, start = 35f)
            Number("Highlights", "highlightAmount", 100f, 0f, text = ::percent)
            ValueSlider("Tone width", now.number("shadowTone", 50f), 0f..100f, Modifier.fillMaxWidth(), onDone = ::done) { x -> JsonPrimitive(x.roundToInt()).let { set("shadowTone" to it, "highlightTone" to it, last = false) } }
            Number("Colour", "color", 100f, start = 20f)
            Heading("More")
            ValueSlider("Radius", now.number("shadowRadius", 30f), 0f..2500f, Modifier.fillMaxWidth(), 3f, ::px, onDone = ::done) { x -> JsonPrimitive(x.roundToInt()).let { set("shadowRadius" to it, "highlightRadius" to it, last = false) } }
            Number("Midtone contrast", "midtone", 100f)
            Number("Black clip", "blackClip", 50f, 0f, 2, 3f, start = .01f)
            Number("White clip", "whiteClip", 50f, 0f, 2, 3f, start = .01f)
        }
        "hdrToning" -> {
            val at = now.word("method").ifEmpty { "localAdaptation" }
            Pairs(
                { m -> ChoicePicker("Method", at, listOf("localAdaptation", "exposureGamma", "highlightCompression", "equalizeHistogram"), m, { Hdr.getValue(it) }) { set("method" to JsonPrimitive(it)) } },
                { m -> ChoicePicker("Preset", "Default", Tonings.map { it.first }, m, { it }) { n -> set(*Tonings.first { it.first == n }.second.map { (k, x) -> k to JsonPrimitive(x) }.toTypedArray()) } },
            )
            if (at == "localAdaptation") {
                Number("Radius", "radius", 500f, 1f, curve = 3f, text = ::px, start = 7.68f)
                Number("Strength", "strength", 4f, .1f, 2, 2f, start = .53f)
                Number("Detail", "detail", 300f, -100f, text = { "${it.roundToInt()}%" }, start = 30f)
            }
            if (at == "localAdaptation" || at == "exposureGamma") {
                Number("Gamma", "gamma", 9.99f, .01f, 2, 3.3f, start = 1f)
                Number("Exposure", "exposure", 5f, digits = 2)
            }
            if (at == "localAdaptation") {
                Number("Highlights", "highlight", 100f)
                Number("Vibrance", "vibrance", 100f)
                Number("Saturation", "saturation", 100f, start = 20f)
            }
            Label("HDR toning merges all layers into one.", size = 13, colour = LocalPalette.current.secondary, lines = 2)
        }
        "replaceColor" -> {
            Pairs(
                { m -> ColourField(e, "Colour to replace", colourOf(now.word("color")) ?: e.colour, m) { set("color" to JsonPrimitive(it.hex)) } },
                { m -> Choice("Pick", m) { e.askPlace("Tap the colour to replace") { at -> sampled(e, at) { set("color" to JsonPrimitive(it.hex)) } } } },
            )
            Number("Fuzziness", "fuzziness", 200f, 0f, start = 40f)
            Flag("Only near the picked place", "localized")
            Heading("Replace with")
            Number("Hue", "hue", 180f)
            Number("Saturation", "saturation", 100f)
            Number("Lightness", "lightness", 100f)
        }
        "matchColor" -> {
            val guest = e.guest?.takeIf { now["source"]?.jsonPrimitive?.content == "${it.document}" }
            PicturePicker(e, "Picture", guest, Modifier.fillMaxWidth(), sized = false) { g -> set("source" to JsonPrimitive(g?.document ?: e.inside.size), "sourceLayer" to JsonNull) }
            val layers = if (guest != null) emptyList() else e.picture?.layers.orEmpty().filter { it.kind != "Group" && it.adjustment == null && it.id != e.picture?.activeLayer }
            val at = now["sourceLayer"]?.jsonPrimitive?.content?.takeIf { it != "null" }
            ChoicePicker("Take the colours of", at ?: "all", listOf("all") + layers.map { it.id.toString() }, Modifier.fillMaxWidth(), { n -> layers.firstOrNull { it.id.toString() == n }?.name ?: "The whole picture" }) {
                if (guest == null) set("source" to JsonPrimitive(e.inside.size), "sourceLayer" to (it.toLongOrNull()?.let(::JsonPrimitive) ?: JsonNull))
            }
            Number("Luminance", "luminance", 200f, 1f, start = 100f)
            Number("Colour intensity", "intensity", 200f, 1f, start = 100f)
            Number("Fade", "fade", 100f, 0f)
            Flag("Take out a colour cast", "neutralize")
        }
        else -> return false
    }
    return true
}

private val Hdr = mapOf("localAdaptation" to "Local", "exposureGamma" to "Exposure and gamma", "highlightCompression" to "Compress highlights", "equalizeHistogram" to "Even out")
private val Tonings = listOf(
    "Default" to listOf("radius" to 7.68f, "strength" to .53f, "gamma" to 1f, "exposure" to 0f, "detail" to 30f, "highlight" to 0f, "vibrance" to 0f, "saturation" to 20f),
    "Soft" to listOf("radius" to 120f, "strength" to .4f, "gamma" to 1.1f, "exposure" to 0f, "detail" to 10f, "highlight" to -20f, "vibrance" to 10f, "saturation" to 5f),
    "Rich detail" to listOf("radius" to 60f, "strength" to .7f, "gamma" to 1f, "exposure" to 0f, "detail" to 120f, "highlight" to -30f, "vibrance" to 20f, "saturation" to 20f),
    "Hard grey" to listOf("radius" to 90f, "strength" to 1f, "gamma" to .9f, "exposure" to 0f, "detail" to 150f, "highlight" to -10f, "vibrance" to 0f, "saturation" to -100f),
)

/** Which hues a colour range takes in, by its middle, its width and how softly it ends. */
@Composable
private fun Knobs.Range(name: String, at: JsonObject) {
    val r = (at["range"] as? JsonArray)?.map { it.jsonPrimitive.float }?.takeIf { it.size == 4 } ?: return
    val middle = (r[1] + r[2]) / 2
    fun put(middle: Float, wide: Float, soft: Float) = set(
        name to at.with("range", JsonArray(listOf(-wide / 2 - soft, -wide / 2, wide / 2, wide / 2 + soft).map { JsonPrimitive((middle + it).roundToInt()) })), last = false,
    )
    ValueSlider("Middle of the range", (middle + 360) % 360, 0f..359f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}°" }, onDone = ::done) { put(it, r[2] - r[1], r[1] - r[0]) }
    ValueSlider("Width of the range", r[2] - r[1], 2f..180f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}°" }, onDone = ::done) { put(middle, it, r[1] - r[0]) }
    ValueSlider("Soft ends", r[1] - r[0], 0f..80f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}°" }, onDone = ::done) { put(middle, r[2] - r[1], it) }
}

@Composable
private fun Knobs.GradientMap(e: Editor) {
    var groups by remember { mutableStateOf<List<Pair<String, Stops>>>(emptyList()) }
    LaunchedEffect(Unit) { groups = e.ask { gradientSets(e).flatMap { (_, all) -> all } } ?: groups }
    val source = now["source"] as? JsonObject
    val stops = ((source ?: now)["stops"] as? JsonArray)?.map { it.jsonArray }?.map { (t, c) -> ColourStop(t.jsonPrimitive.float, colourOf(c.jsonPrimitive.content) ?: Color.Black) } ?: listOf(ColourStop(0f, Color.Black), ColourStop(1f, Color.White))
    val mids = (source?.get("midpoints") as? JsonArray)?.map { it.jsonPrimitive.float }.orEmpty()
    val method = source?.word("method").orEmpty().ifEmpty { "classic" }
    fun put(s: Stops, how: String, last: Boolean) = set(
        "stops" to JsonArray(s.colours.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.colour.hex))) }),
        "source" to buildJsonObject {
            put("stops", JsonArray(s.colours.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.colour.hex))) }))
            if (s.mids.size == s.colours.size - 1) put("midpoints", JsonArray(s.mids.map(::JsonPrimitive)))
            put("smoothness", 1)
            put("method", how)
        },
        last = last,
    )
    StopEditor(e, Stops(stops, mids = mids), mids = true) { put(it, method, true) }
    Pairs(
        { m -> ChoicePicker("Gradient", groups.firstOrNull { it.second.colours == stops }?.first ?: "Custom", groups.map { it.first }, m, { it }) { n -> put(groups.first { it.first == n }.second.copy(clear = emptyList()), method, true) } },
        { m -> ChoicePicker("Interpolation", method, listOf("classic", "perceptual", "linear", "smooth"), m) { put(Stops(stops, mids = mids), it, true) } },
    )
    Flag("Dither", "dither")
    Flag("Reverse", "reverse")
    Choice("Save to palette", Modifier.fillMaxWidth(), new = true) {
        e.addToPalette(stops.map { it.colour })
        e.say("Its colours are in your palette")
    }
}

/** The gradients of the library by set, read on the engine's own thread. */
internal fun gradientSets(e: Editor): List<Pair<String, List<Pair<String, Stops>>>> =
    e.engine.command("gradient.presets.list").jsonObject.getValue("groups").jsonArray.map { it.jsonObject }.map { g ->
        g.word("name") to g.getValue("presets").jsonArray.mapIndexed { i, p -> (p.jsonObject.word("name").ifEmpty { "${g.word("name")} ${i + 1}" }) to e.stopsOf(p.jsonObject) }
    }.filter { it.second.isNotEmpty() }

// --- tones ---

/** The picture's tones as a hill. Neighbours are taken together, so single tones don't hide the rest. */
private fun DrawScope.hill(counts: IntArray, colour: Color, side: Float = 0f) {
    val soft = IntArray(256) { i -> (-6..6).sumOf { d -> counts.getOrElse(i + d) { 0 } * (7 - abs(d)) } }
    val most = soft.sorted()[250].coerceAtLeast(1)
    val w = size.width - side * 2
    drawPath(
        Path().apply {
            moveTo(side, size.height)
            for (i in 0..255) lineTo(side + w * i / 255, size.height - size.height * .72f * (soft[i].toFloat() / most).coerceAtMost(1f))
            lineTo(side + w, size.height)
            close()
        },
        colour,
    )
}

@Composable
internal fun ToneHill(e: Editor, at: Float? = null) {
    val p = LocalPalette.current
    val counts = e.histogram
    Canvas(Modifier.fillMaxWidth().height(66.dp).clip(RoundedCornerShape(14.dp)).background(p.control)) {
        hill(counts, p.accent.copy(alpha = .85f))
        if (at != null) drawLine(p.text, Offset(size.width * at, 0f), Offset(size.width * at, size.height), 2.dp.toPx())
    }
}

@Composable
private fun Knobs.Levels(e: Editor, v: FormView) {
    val all = channels()
    val part = v.part.ifEmpty { "points" }
    val at = if (part == "points") now else now[part] as? JsonObject ?: now
    fun put(last: Boolean, vararg values: Pair<String, Float>) {
        val set = values.map { (k, x) -> k to JsonPrimitive(x) }
        if (part == "points") set(*set.toTypedArray(), last = last) else set(part to JsonObject(at + set), last = last)
    }
    val low = at.number("inBlack")
    val high = at.number("inWhite", 255f)
    val gamma = at.number("gamma", 1f)
    val p = LocalPalette.current
    val counts = e.histogram
    // The middle knob stands where its tone becomes a medium grey.
    val middle = low + (high - low) * .5f.pow(gamma)
    val knobs by rememberUpdatedState(Triple(low, middle, high))
    val change by rememberUpdatedState(::put)
    Canvas(
        Modifier.fillMaxWidth().height(104.dp).semantics { contentDescription = "Dark, middle and light tones" }.pointerInput(part) {
            val side = 14.dp.toPx()
            awaitEachGesture {
                val down = awaitFirstDown()
                down.consume()
                fun value(x: Float) = ((x - side) / (size.width - side * 2) * 255).coerceIn(0f, 255f)
                val held = knobs.toList().withIndex().minBy { abs(it.value - value(down.position.x)) }.index
                drag(down.id) {
                    it.consume()
                    val x = value(it.position.x)
                    val (a, _, b) = knobs
                    when (held) {
                        0 -> change(false, arrayOf("inBlack" to x.coerceAtMost(b - 2).coerceAtLeast(0f).roundToInt().toFloat()))
                        1 -> change(false, arrayOf("gamma" to round((ln(((x - a) / (b - a)).coerceIn(.01f, .99f)) / ln(.5f)).coerceIn(.01f, 9.99f), 2)))
                        else -> change(false, arrayOf("inWhite" to x.coerceAtLeast(a + 2).roundToInt().toFloat()))
                    }
                }
                done()
            }
        },
    ) {
        val side = 14.dp.toPx()
        val high1 = 72.dp.toPx()
        clipRound(high1) { hill(counts, p.accent.copy(alpha = .85f), side) }
        for ((i, x) in listOf(low, middle, high).withIndex()) {
            val o = Offset(side + (size.width - side * 2) * x / 255, high1 + 14.dp.toPx())
            drawLine(p.text.copy(alpha = .5f), Offset(o.x, 0f), Offset(o.x, high1), 1.dp.toPx())
            drawCircle(listOf(Color(0xFF15171C), Color(0xFF8A8F9C), p.knob)[i], 10.dp.toPx(), o)
            drawCircle(p.accent, 10.dp.toPx(), o, style = Stroke(3.dp.toPx()))
        }
    }
    Pairs(
        { NumberField("Shadows", low, it) { x -> put(true, "inBlack" to x.coerceIn(0f, high - 2)) } },
        { NumberField("Midtones", gamma, it, digits = 2) { x -> put(true, "gamma" to x.coerceIn(.01f, 9.99f)) } },
        { NumberField("Highlights", high, it) { x -> put(true, "inWhite" to x.coerceIn(low + 2, 255f)) } },
        { m -> Output(at.number("outBlack"), at.number("outWhite", 255f), m) { a, b, last -> put(last, "outBlack" to a, "outWhite" to b) } },
        { m -> ChoicePicker("Channel", part, all.map { it.first }, m, { n -> all.first { it.first == n }.second }) { v.part = it } },
    )
}

private fun DrawScope.clipRound(high: Float, draw: DrawScope.() -> Unit) = with(drawContext) {
    val p = Path().apply { addRoundRect(androidx.compose.ui.geometry.RoundRect(0f, 0f, size.width, high, androidx.compose.ui.geometry.CornerRadius(14.dp.toPx()))) }
    canvas.save()
    canvas.clipPath(p)
    drawPath(p, Color(0x14808080))
    val whole = size
    size = Size(whole.width, high)
    draw()
    size = whole
    canvas.restore()
}

/** Two ends in one field. */
@Composable
private fun Output(low: Float, high: Float, m: Modifier, onChange: (Float, Float, Boolean) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(m) {
        app.brushflow.ui.Picker("Output", "${low.roundToInt()}–${high.roundToInt()}", Modifier.fillMaxWidth()) { open = true }
        if (open) Floating({ open = false }) {
            ValueSlider("Darkest", low, 0f..255f, Modifier.fillMaxWidth(), text = { fixed(it, 0) }, onDone = { onChange(low, high, true) }) { onChange(it.roundToInt().toFloat(), high, false) }
            ValueSlider("Lightest", high, 0f..255f, Modifier.fillMaxWidth(), text = { fixed(it, 0) }, onDone = { onChange(low, high, true) }) { onChange(low, it.roundToInt().toFloat(), false) }
        }
    }
}

/** The colour at a place of the picture, as shown. */
private fun sampled(e: Editor, at: Offset, then: (Color) -> Unit) = e.command("document.sampleColor", buildJsonObject { put("x", at.x); put("y", at.y); put("size", 3) }) { r ->
    val c = r.jsonArray.map { it.jsonPrimitive.float.coerceIn(0f, 1f) }
    if (c.size >= 3) kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) { then(Color(c[0], c[1], c[2])) }
}

/** Sets exposure, offset or gamma so that the touched place becomes white, black or grey. */
private fun Knobs.expose(e: Editor, what: String, at: Offset) = sampled(e, at) { c ->
    fun linear(v: Float) = if (v <= .04045f) v / 12.92f else ((v + .055f) / 1.055f).pow(2.4f)
    val shown = linear(c.red) * .2126f + linear(c.green) * .7152f + linear(c.blue) * .0722f
    // What was there before this adjustment, from what shows now.
    val gain = 2f.pow(now.number("exposure"))
    val gamma = now.number("gamma", 1f)
    val before = ((shown.pow(gamma) - now.number("offset")) / gain).coerceIn(.0001f, 1f)
    when (what) {
        "White" -> set("exposure" to JsonPrimitive(round((ln(1 / before) / ln(2f)).coerceIn(-20f, 20f), 2)))
        "Black" -> set("offset" to JsonPrimitive(round((-before * gain).coerceIn(-.5f, .5f), 3)))
        else -> set("exposure" to JsonPrimitive(round((ln(.18f / before) / ln(2f)).coerceIn(-20f, 20f), 2)))
    }
}

/** Dark and light ends of each colour, a thousandth of the pixels cut off at both. */
private fun ends(px: ByteArray, count: Int): List<Pair<Int, Int>> = List(3) { c ->
    val counts = IntArray(256)
    var n = 0
    for (i in 0 until count) if (px[i * 4 + 3].toInt() != 0) { counts[px[i * 4 + c].toInt() and 255]++; n++ }
    val cut = n / 1000
    var low = 0
    var seen = 0
    while (low < 254 && seen + counts[low] <= cut) seen += counts[low++]
    var high = 255
    seen = 0
    while (high > low + 2 && seen + counts[high] <= cut) seen += counts[high--]
    low to high
}

/** Works out settings from the picture without this adjustment. Null when there is nothing to work out for this kind. */
internal val Knobs.hasAuto get() = kind in setOf("curves", "levels", "brightnessContrast", "blackWhite") && "cyan" !in now && "lightness" !in now

internal fun Knobs.auto(e: Editor, layer: Long?) {
    if (kind == "blackWhite") return e.command("image.adjustments.blackWhite.auto", buildJsonObject { layer?.let { put("layer", it) } }) .let {}
    e.run {
        if (layer != null) e.engine.command("layer.setAdjustment", JsonObject(resets(kind) + ("layer" to JsonPrimitive(layer))))
        val px = ByteArray(256 * 256 * 4)
        val size = e.engine.thumbnail(null, 256, px)
        if (layer != null) e.engine.command("edit.undo")
        val (w, h) = size ?: return@run
        val rgb = ends(px, w * h)
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) {
            when (kind) {
                "levels" -> set(*listOf("red", "green", "blue").mapIndexed { i, n -> n to buildJsonObject { put("inBlack", rgb[i].first); put("gamma", 1); put("inWhite", rgb[i].second); put("outBlack", 0); put("outWhite", 255) } }.toTypedArray())
                "curves" -> set(*listOf("red", "green", "blue").mapIndexed { i, n -> n to curve(listOf(rgb[i].first to 0, rgb[i].second to 255)) }.toTypedArray())
                else -> {
                    val low = rgb.minOf { it.first }
                    val high = rgb.maxOf { it.second }
                    var sum = 0L
                    for (i in 0 until w * h) sum += ((px[i * 4].toInt() and 255) * 54 + (px[i * 4 + 1].toInt() and 255) * 183 + (px[i * 4 + 2].toInt() and 255) * 19) shr 8
                    val mean = sum.toFloat() / (w * h)
                    set("brightness" to JsonPrimitive(((118 - mean) * .5f).roundToInt().coerceIn(-60, 60)), "contrast" to JsonPrimitive(((255 - (high - low)) * .4f).roundToInt().coerceIn(0, 60)))
                }
            }
        }
    }
}

/** The settings a new adjustment of [kind] starts with. */
internal fun resets(kind: String): Map<String, JsonElement> {
    fun n(vararg v: Pair<String, Number>) = v.associate { it.first to JsonPrimitive(it.second) }
    val flat = n("inBlack" to 0, "gamma" to 1, "inWhite" to 255, "outBlack" to 0, "outWhite" to 255)
    val straight = curve(listOf(0 to 0, 255 to 255))
    return when (kind) {
        "levels" -> flat + listOf("red", "green", "blue").associateWith { JsonObject(flat) }
        "curves" -> listOf("points", "red", "green", "blue").associateWith { straight }
        "hueSaturation" -> n("hue" to 0, "saturation" to 0, "lightness" to 0) + ("colorize" to JsonPrimitive(false)) + Ranges.withIndex().associate { (i, r) ->
            r to JsonObject(n("hue" to 0, "saturation" to 0, "lightness" to 0) + ("range" to row(i * 60 - 45, i * 60 - 15, i * 60 + 15, i * 60 + 45)))
        }
        "colorBalance" -> listOf("shadows", "midtones", "highlights").associateWith { row(0, 0, 0) } + ("preserveLuminosity" to JsonPrimitive(true))
        "blackWhite" -> n("reds" to 40, "yellows" to 60, "greens" to 40, "cyans" to 60, "blues" to 20, "magentas" to 80) + ("tint" to JsonPrimitive(false))
        "channelMixer" -> Mixes[0].second.toMap()
        "selectiveColor" -> (Ranges + listOf("whites", "neutrals", "blacks")).associateWith { row(0, 0, 0, 0) } + ("method" to JsonPrimitive("relative"))
        "gradientMap" -> mapOf("reverse" to JsonPrimitive(false), "dither" to JsonPrimitive(false))
        "brightnessContrast" -> n("brightness" to 0, "contrast" to 0) + ("legacy" to JsonPrimitive(false))
        "exposure" -> n("exposure" to 0, "offset" to 0, "gamma" to 1)
        "vibrance" -> n("vibrance" to 0, "saturation" to 0, "temperature" to 0, "tint" to 0) + ("useLegacy" to JsonPrimitive(false))
        "light" -> n("exposure" to 0, "contrast" to 0, "highlights" to 0, "shadows" to 0, "whites" to 0, "blacks" to 0)
        "clarityDehaze" -> n("clarity" to 0, "dehaze" to 0)
        "grain" -> n("amount" to 0, "size" to 25, "roughness" to 50)
        "photoFilter" -> mapOf("filter" to JsonPrimitive("warming85"), "density" to JsonPrimitive(25), "preserveLuminosity" to JsonPrimitive(true))
        "colorLookup" -> mapOf("lut" to JsonPrimitive("none"), "dither" to JsonPrimitive(true))
        "posterize" -> n("levels" to 4)
        "threshold" -> n("level" to 128)
        else -> emptyMap()
    }
}

/** The form of [kind], or the general one for a kind without its own. */
@Composable
internal fun Knobs.Form(e: Editor, v: FormView, id: String) {
    Head(e, v)
    if (Body(e, v)) return
    val spec = remember(id) { paramsOf(e.describe(id).substringBefore("} + {") + "}") }
    val state = remember(this) { FormState(now) }
    ParamForm(spec, state) { all, last -> set(*all.map { it.key to it.value }.toTypedArray(), last = last) }
}

/** The tone curve over the picture's histogram. Drag a point, tap the line to add one, drag a point out to remove it. */
@Composable
internal fun CurveEditor(e: Editor, k: Knobs, v: FormView) {
    val p = LocalPalette.current
    val channel = v.part.ifEmpty { "points" }
    val points = (k.now[channel] as? JsonArray)?.map { Offset(it.jsonArray[0].jsonPrimitive.float, it.jsonArray[1].jsonPrimitive.float) }
        ?.takeIf { it.size >= 2 } ?: listOf(Offset(0f, 0f), Offset(255f, 255f))
    val current by rememberUpdatedState(points)
    val histogram = e.histogram
    fun send(all: List<Offset>) = k.set(channel to curve(all.map { it.x.roundToInt() to it.y.roundToInt() }), last = false)
    Canvas(
        Modifier.fillMaxWidth().height(190.dp).background(p.control, RoundedCornerShape(16.dp)).semantics { contentDescription = "Tone curve" }
            .pointerInput(k, channel) {
                val side = 25.dp.toPx()
                fun value(o: Offset) = Offset((o.x - side) / (size.width - side * 2) * 255, (1 - o.y / size.height) * 255)
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    val at = value(down.position)
                    val reach = 24.dp.toPx() / (size.width - side * 2) * 255
                    var i = current.indices.minBy { (current[it] - at).getDistance() }
                    if ((current[i] - at).getDistance() > reach && current.size < 16) {
                        val more = (current + Offset(at.x.coerceIn(1f, 254f), at.y.coerceIn(0f, 255f))).sortedBy { it.x }
                        i = more.indices.minBy { (more[it] - at).getDistance() }
                        send(more)
                    }
                    v.point = i
                    drag(down.id) { c ->
                        c.consume()
                        val now = current
                        if (i !in now.indices) return@drag
                        val to = value(c.position)
                        val low = if (i == 0) 0f else now[i - 1].x + 2
                        val high = if (i == now.lastIndex) 255f else now[i + 1].x - 2
                        if ((to.y < -40 || to.y > 295) && i != 0 && i != now.lastIndex) {
                            send(now.filterIndexed { n, _ -> n != i })
                            i = -1
                            v.point = -1
                        } else send(now.mapIndexed { n, o -> if (n == i) Offset(to.x.coerceIn(low, maxOf(low, high)), to.y.coerceIn(0f, 255f)) else o })
                    }
                    k.done()
                }
            },
    ) {
        val side = 25.dp.toPx()
        val w = size.width - side * 2
        val h = size.height
        hill(histogram, p.track, side)
        val f = spline(points)
        val line = Path().apply {
            for (x in 0..255) {
                val o = Offset(side + w * x / 255, h - h * f(x.toFloat()).coerceIn(0f, 255f) / 255)
                if (x == 0) moveTo(o.x, o.y) else lineTo(o.x, o.y)
            }
        }
        drawPath(line, p.accent, style = Stroke(3.dp.toPx(), cap = StrokeCap.Round))
        for (o in points) {
            val c = Offset(side + w * o.x / 255, h - h * o.y / 255)
            drawCircle(p.knob, 9.dp.toPx(), c)
            drawCircle(p.accent, 9.dp.toPx(), c, style = Stroke(3.dp.toPx()))
        }
    }
    val at = v.point.coerceIn(-1, points.lastIndex).let { if (it < 0) (if (points.size > 2) points.lastIndex - 1 else 0) else it }
    fun put(x: Float, y: Float) = k.set(channel to curve(points.mapIndexed { n, o -> if (n == at) x.roundToInt() to y.roundToInt() else o.x.roundToInt() to o.y.roundToInt() }))
    Pairs(
        { NumberField("Input", points[at].x, it) { x -> put(x.coerceIn(if (at == 0) 0f else points[at - 1].x + 1, if (at == points.lastIndex) 255f else points[at + 1].x - 1), points[at].y) } },
        { NumberField("Output", points[at].y, it) { y -> put(points[at].x, y.coerceIn(0f, 255f)) } },
    )
}

/** A natural cubic curve through the points, flat before the first and after the last. */
private fun spline(points: List<Offset>): (Float) -> Float {
    val n = points.size
    val second = FloatArray(n)
    val u = FloatArray(n)
    for (i in 1 until n - 1) {
        val s = (points[i].x - points[i - 1].x) / (points[i + 1].x - points[i - 1].x)
        val q = s * second[i - 1] + 2
        second[i] = (s - 1) / q
        val d = (points[i + 1].y - points[i].y) / (points[i + 1].x - points[i].x) - (points[i].y - points[i - 1].y) / (points[i].x - points[i - 1].x)
        u[i] = (6 * d / (points[i + 1].x - points[i - 1].x) - s * u[i - 1]) / q
    }
    for (i in n - 2 downTo 0) second[i] = second[i] * second[i + 1] + u[i]
    second[n - 1] = 0f
    return { x ->
        val k = points.indexOfLast { it.x <= x }
        when {
            k < 0 -> points.first().y
            k >= n - 1 -> points.last().y
            else -> {
                val (a, b) = points[k] to points[k + 1]
                val h = b.x - a.x
                val s = (b.x - x) / h
                val t = (x - a.x) / h
                s * a.y + t * b.y + ((s * s * s - s) * second[k] + (t * t * t - t) * second[k + 1]) * h * h / 6
            }
        }
    }
}
