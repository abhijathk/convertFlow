package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import app.brushflow.util.nowMillis
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Picker
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import kotlin.math.roundToInt

/** A command with a small panel of its own. [about] stands in the bar below the picture. */
abstract class OptionTask(protected val e: Editor, name: String, override val done: String, private val about: String) : Task(name) {
    @Composable
    override fun RowScope.Bar(e: Editor) = Label(about, Modifier.weight(1f).padding(horizontal = 10.dp), colour = LocalPalette.current.secondary, lines = 2)

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        if (buttons) TaskButtons(e, this@OptionTask)
    }
}

/** One that shows on the picture what it will do. */
abstract class LiveOption(e: Editor, name: String, done: String, about: String, private val id: String) : OptionTask(e, name, done, about) {
    /** Null while there is nothing to try. */
    protected abstract fun params(): JsonObject?
    private var shown: JsonObject? = null

    private fun show(last: Boolean = false) {
        val now = params()
        if (now == shown && !last) return
        if (now == null) e.dropLive() else if (now != shown) e.live(id, now, last) else e.keepLive()
        shown = now
    }

    override fun finish() = show(true)
    override fun cancel() = e.dropLive().let {}

    @Composable
    final override fun ColumnScope.Side(e: Editor) {
        LaunchedEffect(params()) { show() }
        Form()
    }

    @Composable
    protected abstract fun ColumnScope.Form()
}

@Composable
private fun Percent(name: String, v: Float, change: (Float) -> Unit) = ValueSlider(name, v, 0f..100f, Modifier.fillMaxWidth()) { change(it.roundToInt().toFloat()) }

@Composable
private fun Mode(v: String, m: Modifier, name: String = "Blend mode", change: (String) -> Unit) = ChoicePicker(name, v, BlendModes.flatten(), m, { it }, change)

/** The engine's word for a blend mode of the lists. */
private fun mode(name: String) = name.split(' ', '-').filter { it != "(Add)" }.joinToString("") { w -> w.lowercase().replaceFirstChar { it.uppercase() } }.replaceFirstChar { it.lowercase() }
    .replace("Colour", "Color").replace("colour", "color")

/** The lock on see-through parts can't be used where there are none. */
private val Editor.onMask get() = picture?.masking == true

class FillTask(e: Editor) : LiveOption(e, "Fill", "Fill", "Fills what is selected, or the whole layer", "edit.fill") {
    private var contents by mutableStateOf("foreground")
    private var colour by mutableStateOf(e.colour)
    private var blend by mutableStateOf("Normal")
    private var opacity by mutableStateOf(100f)
    private var keeps by mutableStateOf(false)
    private var pattern by mutableStateOf<String?>(null)
    private var scale by mutableStateOf(100f)
    private var angle by mutableStateOf(0f)
    private var adapt by mutableStateOf(true)
    private var turns by mutableStateOf(false)
    private var mirror by mutableStateOf(false)
    private var patterns by mutableStateOf<List<Pair<String, String>>>(emptyList())

    init {
        e.run {
            val all = e.patternNames()
            withContext(Dispatchers.Main) { patterns = all; pattern = all.firstOrNull()?.first }
        }
    }

    override fun params() = if (contents == "pattern" && pattern == null) null else buildJsonObject {
        put("contents", contents)
        when (contents) {
            "color" -> put("color", colour.hex)
            "pattern" -> { put("pattern", pattern); put("scale", scale.roundToInt()); put("angle", angle.roundToInt()) }
            "contentAware" -> { put("colorAdaptation", adapt); put("rotationAdaptation", turns); put("mirror", mirror) }
        }
        put("mode", mode(blend))
        put("opacity", opacity)
        if (keeps && !e.onMask) put("preserveTransparency", true)
    }

    @Composable
    override fun ColumnScope.Form() {
        Pairs({ ChoicePicker("Contents", contents, Contents.keys.toList(), it, Contents::getValue) { c -> contents = c } }, { Mode(blend, it) { m -> blend = m } })
        when (contents) {
            "color" -> ColourField(e, "Colour", colour, Modifier.fillMaxWidth()) { colour = it }
            "pattern" -> {
                ChoicePicker("Pattern", patterns.firstOrNull { it.first == pattern }?.second ?: "None", patterns.map { it.second }.distinct(), Modifier.fillMaxWidth(), { it }) { n -> pattern = patterns.first { it.second == n }.first }
                ValueSlider("Scale", scale, 1f..1000f, Modifier.fillMaxWidth(), curve = 3f) { scale = it }
                ValueSlider("Angle", angle, -180f..180f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}°" }) { angle = it }
            }
            "contentAware" -> {
                Toggle("Adapt colours", adapt) { adapt = it }
                Toggle("Turn parts to fit", turns) { turns = it }
                Toggle("Mirror parts to fit", mirror) { mirror = it }
            }
        }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Percent("Opacity", opacity) { opacity = it }
        Toggle("Keep transparency", keeps, enabled = !e.onMask) { keeps = it }
    }

    private companion object {
        val Contents = linkedMapOf(
            "foreground" to "Colour", "color" to "Other colour", "contentAware" to "Content-aware", "pattern" to "Pattern", "history" to "History",
            "black" to "Black", "gray" to "Grey", "white" to "White",
        )
    }
}

/** Every pattern's id and name. Only from the engine's own thread. */
internal fun Editor.patternNames() = engine.command("pattern.list").jsonArray.map { it.jsonObject }.map { it.getValue("id").jsonPrimitive.content to it.getValue("name").jsonPrimitive.content }

class StrokeTask(e: Editor) : LiveOption(e, "Stroke", "Stroke", "Draws a line along the edge of what is selected or painted", "edit.stroke") {
    private var width by mutableStateOf(3f)
    private var colour by mutableStateOf(e.colour)
    private var place by mutableStateOf("center")
    private var blend by mutableStateOf("Normal")
    private var keeps by mutableStateOf(false)
    private var opacity by mutableStateOf(100f)

    override fun params() = buildJsonObject {
        put("width", width)
        put("color", colour.hex)
        put("location", place)
        put("mode", mode(blend))
        put("opacity", opacity)
        put("preserveTransparency", keeps)
    }

    @Composable
    override fun ColumnScope.Form() {
        Pairs(
            { NumberField("Width", width, it, "px") { w -> if (w in 1f..250f) width = w } }, { ColourField(e, "Colour", colour, it) { c -> colour = c } },
            { ChoicePicker("Place", place, listOf("inside", "center", "outside"), it, { p -> ours(words(p)) }) { p -> place = p } }, { Mode(blend, it) { m -> blend = m } },
        )
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Percent("Opacity", opacity) { opacity = it }
        Toggle("Keep transparency", keeps) { keeps = it }
    }
}

/** Selects by colour. A tap on the picture picks the colour. */
class ColourRangeTask(e: Editor) : LiveOption(e, "Colour Range", "Select", "Tap a colour in the picture", "select.colorRange") {
    private var what by mutableStateOf("sampledColors")
    private var fuzzy by mutableStateOf(40f)
    private var range by mutableStateOf(100f)
    private var way by mutableStateOf("Pick")
    private var invert by mutableStateOf(false)
    private var allLayers by mutableStateOf(true)

    /** The places tapped, and whether each adds its colour. */
    private val places = mutableStateListOf<Pair<Offset, Boolean>>()
    private val tones get() = what in Tones

    override fun params() = buildJsonObject {
        put("select", what)
        if (what == "sampledColors") {
            fun list(name: String, adds: Boolean) = putJsonArray(name) { for ((p, a) in places) if (a == adds) add(buildJsonArray { add(p.x); add(p.y) }) }
            if (places.isEmpty()) put("color", e.colour.hex) else {
                list("points", true)
                list("subtractPoints", false)
                putJsonArray("order") { for ((_, a) in places) add(if (a) "+" else "-") }
            }
            put("localized", range < 100 && places.isNotEmpty())
            put("range", range)
        }
        if (what == "sampledColors" || tones) put("fuzziness", if (tones) fuzzy / 2 else fuzzy)
        put("invert", invert)
        put("sampleAllLayers", allLayers)
        put("mode", e.join.id)
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        val p = e.view.toPicture(at)
        val q = e.picture ?: return false
        if (p.x < 0 || p.y < 0 || p.x >= q.width || p.y >= q.height) return false
        what = "sampledColors"
        if (way == "Pick") places.clear()
        places += p to (way != "Take")
        return true
    }

    override fun DrawScope.over(e: Editor) {
        if (what != "sampledColors") return
        for ((p, adds) in places) e.view.toScreen(p).let {
            drawCircle(Color(0x99000000), 8.dp.toPx(), it, style = Stroke(3.5.dp.toPx()))
            drawCircle(if (adds) Color(0xFFFFC53D) else Color.White, 8.dp.toPx(), it, style = Stroke(2.dp.toPx()))
        }
    }

    @Composable
    override fun ColumnScope.Form() {
        ChoicePicker("Select", what, Ways, Modifier.fillMaxWidth(.5f), { if (it == "sampledColors") "Picked colours" else ours(words(it)) }) { what = it }
        val picked = what == "sampledColors"
        ValueSlider("Fuzziness", if (tones) fuzzy / 2 else fuzzy, 0f..if (tones) 100f else 200f, Modifier.fillMaxWidth(), text = { it.roundToInt().toString() }) { fuzzy = (if (tones) it * 2 else it).roundToInt().toFloat() }
        ValueSlider("Range", range, 0f..100f, Modifier.fillMaxWidth()) { if (picked) range = it.roundToInt().toFloat() }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        val picked = what == "sampledColors"
        Acts(3, *listOf("Pick", "Add", "Take").map { Act(it, picked, way == it) { way = it } }.toTypedArray())
        Toggle("Invert", invert) { invert = it }
        Toggle("All layers", allLayers) { allLayers = it }
    }

    private companion object {
        val Tones = listOf("highlights", "midtones", "shadows")
        val Ways = listOf("sampledColors", "reds", "yellows", "greens", "cyans", "blues", "magentas") + Tones + listOf("skinTones", "outOfGamut")
    }
}

class FocusTask(e: Editor) : LiveOption(e, "Focus Area", "Select", "Selects what is in focus", "select.focusArea") {
    private var range by mutableStateOf(AUTO)
    private var noise by mutableStateOf(0f)
    private var output by mutableStateOf("selection")
    private var allLayers by mutableStateOf(false)

    override fun params() = buildJsonObject {
        put("range", range / WIDEST)
        put("noise", noise / 100)
        put("sampleAllLayers", allLayers)
        put("mode", e.join.id)
    }

    override fun finish() {
        super.finish()
        if (output != "selection") e.command("select.refineEdge") { put("output", output) }
    }

    @Composable
    override fun ColumnScope.Form() {
        ValueSlider("In focus", range, 0f..WIDEST, Modifier.fillMaxWidth(), text = { fixed(it, 1) }) { range = (it * 10).roundToInt() / 10f }
        ValueSlider("Noise", noise, 0f..100f, Modifier.fillMaxWidth(), text = { it.roundToInt().toString() }) { noise = it.roundToInt().toFloat() }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Toggle("Automatic", range == AUTO && noise == 0f) { range = if (it) AUTO else AUTO + .1f; if (it) noise = 0f }
        Toggle("All layers", allLayers) { allLayers = it }
        ChoicePicker("Output to", output, SelectionOutputs.keys.toList(), Modifier.fillMaxWidth(.5f), SelectionOutputs::getValue) { output = it }
    }

    private companion object {
        const val WIDEST = 7.5f
        const val AUTO = 3.8f
    }
}

class TrimTask(e: Editor) : OptionTask(e, "Trim", "Trim", "Cuts off edges where nothing is") {
    private var by by mutableStateOf("transparent")
    private val sides = mutableStateListOf("top", "left", "right", "bottom")

    override fun finish() = e.command("image.trim") {
        put("basedOn", by)
        for (s in listOf("top", "left", "right", "bottom")) put(s, s in sides)
    }.let {}

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Acts(2, *listOf("transparent" to "Clear pixels", "topLeft" to "Top left colour").map { (id, name) -> Act(name, on = by == id) { by = id } }.toTypedArray())
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Acts(4, *listOf("top", "left", "right", "bottom").map { s -> Act(words(s), on = s in sides) { if (s !in sides) sides += s else if (sides.size > 1) sides -= s } }.toTypedArray())
    }
}

/** What the file says about the picture. */
class InfoTask(e: Editor) : OptionTask(e, "File Info", "Save", "Goes with the picture in every file that can hold it") {
    private var read by mutableStateOf<JsonObject?>(null)
    private val typed = mutableStateOf<Map<String, String>>(emptyMap())
    private var camera by mutableStateOf(false)

    init {
        ask()
    }

    private fun ask(): Job = e.run {
        val r = e.engine.command("file.fileInfo").jsonObject
        withContext(Dispatchers.Main) { read = r }
    }

    private fun now(k: String) = typed.value[k] ?: when (val v = read?.get(k)) {
        is JsonArray -> v.joinToString(", ") { it.jsonPrimitive.content }
        is JsonPrimitive -> v.contentOrNull.orEmpty()
        else -> ""
    }

    override fun finish() {
        if (typed.value.isNotEmpty()) e.command("file.fileInfo") {
            for ((k, v) in typed.value) if (k == "keywords") putJsonArray(k) { v.split(',', ';').map { it.trim() }.filter { it.isNotEmpty() }.forEach { add(it) } } else put(k, v.trim())
        }
    }

    @Composable
    private fun Line(name: String, key: String, m: Modifier, lines: Int = 1) = Field(now(key), name, m, lines = lines) { typed.value = typed.value + (key to it) }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Pairs({ Line("Title", "title", it) }, { Line("Author", "author", it) }, { Line("Copyright", "copyright", it) }, { Line("Keywords", "keywords", it) })
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Line("Description", "description", Modifier.fillMaxWidth(), 3)
        val status = listOf("unknown" to "Not said", "copyrighted" to "Copyrighted", "publicDomain" to "Public domain")
        Pairs(
            { ChoicePicker("Rights", now("copyrightStatus").ifEmpty { "unknown" }, status.map { s -> s.first }, it, { s -> status.toMap().getValue(s) }) { s -> typed.value = typed.value + ("copyrightStatus" to s) } },
            { Line("Web page", "copyrightUrl", it) },
        )
        Acts(2, Act("Camera data") { camera = true }, Act("Remove details") {
            typed.value = emptyMap()
            e.command("brushflow.forgetDetails", JsonObject(emptyMap())) { ask(); withContext(Dispatchers.Main) { e.say("Camera data, place and notes are gone from the picture") } }
        })
        if (camera) Window("Camera data", { camera = false }) {
            val all = listOf("camera", "gps").flatMap { k -> (read?.get(k) as? JsonObject).orEmpty().entries }
            if (all.isEmpty()) Hollow("This picture has no camera data.")
            for ((k, v) in all) Column(Modifier.padding(horizontal = 4.dp), Arrangement.spacedBy(2.dp)) {
                Label(words(k), size = 13, colour = LocalPalette.current.secondary)
                Label((v as? JsonPrimitive)?.contentOrNull ?: v.toString(), lines = 3)
            }
        }
    }
}

/** Lays the picture out on paper. The tablet's own print screen then asks for the printer and the number of copies. */
class PrintTask(e: Editor) : OptionTask(e, "Print", "Print", "The printer and the number of copies come next") {
    private var paper by mutableStateOf("a4")
    private var lies by mutableStateOf((e.picture?.width ?: 0) > (e.picture?.height ?: 0))
    private var colour by mutableStateOf("printerManages")
    private var scale by mutableStateOf(100f)
    private var fits by mutableStateOf(true)
    private var marks by mutableStateOf(false)
    private var grey by mutableStateOf(false)

    override fun finish() {
        e.links?.print?.invoke(buildJsonObject {
            put("paper", paper)
            put("orientation", if (lies) "landscape" else "portrait")
            put("colorHandling", colour)
            put("scaleToFit", fits)
            if (!fits) put("scale", scale)
            put("cornerCropMarks", marks)
            put("grayscale", grey)
        })
    }

    override val buttons get() = false

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Pairs(
            { ChoicePicker("Paper", paper, Papers.keys.toList(), it, Papers::getValue) { p -> paper = p } },
            { ChoicePicker("Direction", if (lies) "Lying" else "Standing", listOf("Standing", "Lying"), it) { d -> lies = d == "Lying" } },
            { ChoicePicker("Colour", colour, Colours.keys.toList(), it, Colours::getValue) { c -> colour = c } },
            { NumberField("Size", if (fits) 100f else scale, it, "%") { s -> if (s in 1f..1000f) { scale = s; fits = false } } },
        )
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Toggle("Fit to page", fits) { fits = it }
        Toggle("Crop marks", marks) { marks = it }
        Toggle("Shades of grey", grey) { grey = it }
        Acts(2, Act("Cancel") { e.cancelTask() }, Act("Print", on = true) { e.finishTask() })
    }

    private companion object {
        val Papers = linkedMapOf("a3" to "A3", "a4" to "A4", "a5" to "A5", "letter" to "Letter", "legal" to "Legal", "tabloid" to "Tabloid", "4x6" to "4 × 6 in", "5x7" to "5 × 7 in")
        val Colours = linkedMapOf("printerManages" to "Printer", "photocraftManages" to "brushFlow", "noColorManagement" to "As it is", "separations" to "Separations")
    }
}

// --- colour ---

private val Intents = linkedMapOf("relative" to "Relative", "perceptual" to "Perceptual", "saturation" to "Saturation", "absolute" to "Absolute")
private val RgbSpaces = linkedMapOf("srgb" to "sRGB", "display-p3" to "Display P3", "adobe-rgb-compat" to "Adobe RGB", "prophoto-compat" to "ProPhoto RGB", "linear-srgb" to "Linear sRGB", "rec2020" to "Rec. 2020")
private val CmykSpaces = linkedMapOf("coated-cmyk" to "Coated", "coated-fogra39" to "Coated FOGRA39")
private val GreySpaces = linkedMapOf("dot-gain-20-compat" to "Dot gain 20%", "sgray" to "sGrey", "gray-gamma-2.2" to "Gamma 2.2")
private const val OUTSIDE = "From a file…"

/** The name of a kept file as the user knows it. */
private fun fileName(path: String) = path.substringAfterLast('/').dropWhile { it.isDigit() }.trim().substringBeforeLast('.')

/** Asks for a file and keeps it where links to it stay good. */
private fun Editor.pickLinked(then: (String) -> Unit) {
    links?.pick?.invoke { path ->
        val to = links?.linked?.invoke("${nowMillis()} ${path.substringAfterLast('/')}") ?: path
        command("brushflow.copyFile", buildJsonObject { put("from", path); put("to", to) }) { withContext(Dispatchers.Main) { then(to) } }
    }
}

@Composable
private fun Space(e: Editor, name: String, now: String, all: Map<String, String>, m: Modifier, change: (String) -> Unit) =
    ChoicePicker(name, now, (all.keys + now + OUTSIDE).distinct(), m, { all[it] ?: if (it == OUTSIDE) it else fileName(it) }) { if (it == OUTSIDE) e.pickLinked(change) else change(it) }

/** How colours are meant everywhere. Each change counts at once. */
class ColourSettingsTask(e: Editor) : OptionTask(e, "Colour Settings", "Done", "These count for every picture") {
    init {
        e.prefs.ask()
    }

    override fun finish() {}
    override val buttons get() = false

    @Composable
    override fun ColumnScope.Side(e: Editor) = ColourSettings(e)

    @Composable
    override fun ColumnScope.More(e: Editor) {
        MoreColourSettings(e)
        Acts(2, Act("Reset") { e.prefs.reset("colorSettings") }, Act("Done", on = true) { e.finishTask() })
    }
}

@Composable
fun ColourSettings(e: Editor) {
    val q = e.prefs
    fun at(k: String) = "colorSettings.$k"
    Pairs(
        { Space(e, "RGB", q.word(at("workingRgb")), RgbSpaces, it) { v -> q.put(at("workingRgb"), v) } },
        { Space(e, "CMYK", q.word(at("workingCmyk")), CmykSpaces, it) { v -> q.put(at("workingCmyk"), v) } },
        { Space(e, "Grey", q.word(at("workingGray")), GreySpaces, it) { v -> q.put(at("workingGray"), v) } },
        { ChoicePicker("Intent", q.word(at("intent")), Intents.keys.toList(), it, { v -> Intents[v].orEmpty() }) { v -> q.put(at("intent"), v) } },
    )
    Toggle("Black point compensation", q.on(at("bpc"))) { q.put(at("bpc"), it) }
    Toggle("Ask when profiles differ", q.on(at("askOnMismatch"))) { q.put(at("askOnMismatch"), it) }
}

@Composable
fun MoreColourSettings(e: Editor) {
    val q = e.prefs
    fun at(k: String) = "colorSettings.$k"
    val policies = linkedMapOf("preserve" to "Keep it", "convert" to "Convert", "off" to "Leave it out")
    Heading("Profiles that differ")
    Pairs(*listOf("policyRgb" to "RGB", "policyCmyk" to "CMYK", "policyGray" to "Grey").map { (k, name) ->
        @Composable { m: Modifier -> ChoicePicker(name, q.word(at(k)), policies.keys.toList(), m, { policies[it].orEmpty() }) { q.put(at(k), it) } }
    }.toTypedArray(), { NumberField("Spot dot gain", q.number(at("spotDotGain")), it, "%") { v -> if (v in 0f..49f) q.put(at("spotDotGain"), JsonPrimitive(v)) } })
    Toggle("Dither", q.on(at("dither"))) { q.put(at("dither"), it) }
    Toggle("Blend text with gamma", q.on(at("blendTextGammaOn"))) { q.put(at("blendTextGammaOn"), it) }
}

/** The picture's colours into another profile, or another profile for the same numbers. */
class ProfileTask(e: Editor, private val assigns: Boolean = false) : OptionTask(e, if (assigns) "Assign Profile" else "Convert to Profile", if (assigns) "Assign" else "Convert", if (assigns) "The numbers stay, so the colours look different" else "The colours stay, their numbers change") {
    private val grey = e.picture?.mode.orEmpty().startsWith("Gray")
    private val cmyk = e.picture?.mode == "Cmyk"
    private val all = when {
        grey -> GreySpaces
        cmyk && assigns -> CmykSpaces
        assigns -> RgbSpaces
        else -> RgbSpaces + CmykSpaces + GreySpaces + ("lab-d50" to "Lab")
    } + (if (assigns) mapOf("none" to "No profile") else emptyMap())
    private var to by mutableStateOf(if (grey) "sgray" else if (cmyk) "coated-cmyk" else "display-p3")
    private var intent by mutableStateOf("perceptual")
    private var dither by mutableStateOf(true)
    private var flat by mutableStateOf(false)

    override val buttons get() = false

    private fun assign() = e.command("edit.assignProfile") { put("profile", to) }

    override fun finish() {
        if (assigns) assign() else e.command("edit.convertToProfile") {
            put("profile", to)
            put("intent", intent)
            put("dither", dither)
            put("flatten", flat)
        }
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val from: @Composable (Modifier) -> Unit = { m -> Picker("From", shortProfile(e.picture?.profile), m) { e.say("This is the profile the picture has") } }
        val into: @Composable (Modifier) -> Unit = { m -> Space(e, "To", to, all, m) { to = it } }
        if (assigns) Pairs(from, into) else {
            Pairs(
                from, into, { ChoicePicker("Intent", intent, Intents.keys.toList(), it, Intents::getValue) { v -> intent = v } },
                { Picker("Engine", "Built in", it) { e.say("There is one engine, and it is built in") } },
            )
        }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        if (assigns) Acts(2, Act("Cancel") { e.cancelTask() }, Act("Assign", on = true) { e.finishTask() })
        else {
            Toggle("Dither", dither) { dither = it }
            Toggle("Flatten", flat) { flat = it }
            Acts(2, Act("Assign Profile") { assign(); e.cancelTask() }, Act("Convert", on = true) { e.finishTask() })
            Choice("Cancel", Modifier.fillMaxWidth()) { e.cancelTask() }
        }
    }
}

fun shortProfile(name: String?) = name?.let { if (it.startsWith("sRGB")) "sRGB" else it } ?: "None"

/** Asked after a picture was opened whose profile isn't the working space. */
@Composable
fun StrangeProfile(e: Editor) {
    val (own, working) = e.strangeProfile ?: return
    fun act(id: String) {
        e.strangeProfile = null
        if (id != "preserve") e.command("color.profileMismatch") { put("action", id) }
    }
    Window("Another colour profile", { act("preserve") }) {
        Hollow("This picture uses ${shortProfile(own)}. You work in ${shortProfile(working)}.")
        Choice("Keep ${shortProfile(own)}", Modifier.fillMaxWidth(), on = true) { act("preserve") }
        Choice("Convert the colours to ${shortProfile(working)}", Modifier.fillMaxWidth()) { act("convert") }
        Choice("Leave the profile out", Modifier.fillMaxWidth()) { act("discard") }
    }
}

// --- channels into one another ---

/** Whether settings take from this picture or from a photo beside it. */
@Composable
internal fun PicturePicker(e: Editor, name: String, now: Guest?, m: Modifier, sized: Boolean, pick: (Guest?) -> Unit) {
    val other = e.guest
    val all = listOfNotNull("this", other?.let { "other" }, "photo")
    ChoicePicker(name, if (now == null) "this" else "other", all, m, { mapOf("this" to "This picture", "other" to other?.name.orEmpty(), "photo" to "A photo…")[it]!! }) {
        when (it) {
            "photo" -> e.invite(sized, pick)
            "other" -> pick(other)
            else -> pick(null)
        }
    }
}

/** One channel of the picture or of a layer. */
private class Source(layer: String = "merged", channel: String = "composite") {
    var layer by mutableStateOf(layer)
    var channel by mutableStateOf(channel)
    var invert by mutableStateOf(false)
    private var guest by mutableStateOf<Guest?>(null)

    fun json() = buildJsonObject {
        guest?.let { put("document", it.document) }
        put("layer", layer.toLongOrNull()?.let(::JsonPrimitive) ?: JsonPrimitive(layer))
        put("channel", channel.toIntOrNull()?.let(::JsonPrimitive) ?: JsonPrimitive(channel))
        put("invert", invert)
    }

    /** This picture, or a photo that is made to fit it. */
    @Composable
    fun Picture(e: Editor, name: String, m: Modifier) = PicturePicker(e, name, guest, m, sized = true) {
        guest = it
        layer = "merged"
        if (it != null && channel !in listOf("composite", "red", "green", "blue")) channel = "red"
    }

    @Composable
    fun Layer(e: Editor, name: String, m: Modifier) {
        val all = if (guest != null) emptyList() else e.picture?.layers.orEmpty().filter { it.kind != "Group" }
        ChoicePicker(name, layer, listOf("merged") + all.map { it.id.toString() }, m, { id -> all.firstOrNull { it.id.toString() == id }?.name ?: "Merged" }) { layer = it }
    }

    @Composable
    fun Channel(e: Editor, name: String, m: Modifier, whole: Boolean = true) {
        val list = e.told("channel.list")
        val colours = (list?.get("colors") as? JsonArray).orEmpty().map { it.jsonObject.word("name") }
        val saved = (list?.get("alpha") as? JsonArray).orEmpty().map { it.jsonObject.word("name") }
        val names = buildMap {
            if (whole) put("composite", list?.word("composite") ?: "RGB")
            for (c in colours) put(c.lowercase(), ours(c))
            if (guest != null) return@buildMap
            if (layer != "merged") put("transparency", "Transparency")
            if (e.picture?.layers?.firstOrNull { it.id.toString() == layer }?.hasMask == true) put("mask", "Layer mask")
            if (e.picture?.hasSelection == true) put("selection", "Selection")
            saved.forEachIndexed { i, s -> put((colours.size + i).toString(), s) }
        }
        ChoicePicker(name, channel, names.keys.toList(), m, { names[it] ?: ours(words(it)) }) { channel = it }
    }
}

class ApplyImageTask(e: Editor) : LiveOption(e, "Apply Image", "Apply", "Blends a layer or channel into this layer", "image.applyImage") {
    private val source = Source()
    private val mask = Source(channel = "red")
    private var blend by mutableStateOf("Multiply")
    private var opacity by mutableStateOf(100f)
    private var masked by mutableStateOf(false)

    override fun params() = buildJsonObject {
        put("source", source.json())
        put("blending", mode(blend))
        put("opacity", opacity)
        if (masked) put("mask", mask.json())
    }

    @Composable
    override fun ColumnScope.Form() {
        source.Picture(e, "Take from", Modifier.fillMaxWidth())
        Pairs({ source.Layer(e, "Layer", it) }, { source.Channel(e, "Channel", it) })
        Mode(blend, Modifier.fillMaxWidth(), "Blending") { blend = it }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Percent("Opacity", opacity) { opacity = it }
        Toggle("Invert", source.invert) { source.invert = it }
        Toggle("Mask", masked) { masked = it }
        if (masked) {
            Pairs({ mask.Layer(e, "Mask layer", it) }, { mask.Channel(e, "Mask channel", it) })
            Toggle("Invert the mask", mask.invert) { mask.invert = it }
        }
    }
}

class CalculationsTask(e: Editor) : OptionTask(e, "Calculations", "Calculate", "Makes a new channel from two others") {
    private val first = Source(channel = "red")
    private val second = Source(channel = "green")
    private var blend by mutableStateOf("Multiply")
    private var result by mutableStateOf("newChannel")
    private var opacity by mutableStateOf(100f)

    override fun finish() = e.command("image.calculations") {
        put("source1", first.json())
        put("source2", second.json())
        put("blending", mode(blend))
        put("opacity", opacity)
        put("result", result)
    }.let {}

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Pairs(
            { first.Channel(e, "Source 1", it) }, { second.Channel(e, "Source 2", it) }, { Mode(blend, it, "Blending") { m -> blend = m } },
            { ChoicePicker("Result", result, listOf("newChannel", "selection"), it) { r -> result = r } },
        )
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Percent("Opacity", opacity) { opacity = it }
        Toggle("Invert the first", first.invert) { first.invert = it }
        Toggle("Invert the second", second.invert) { second.invert = it }
        Pairs({ first.Picture(e, "Picture 1", it) }, { second.Picture(e, "Picture 2", it) })
        Pairs({ first.Layer(e, "Layer 1", it) }, { second.Layer(e, "Layer 2", it) })
    }
}

// --- text and data ---

class FindTextTask(e: Editor) : OptionTask(e, "Find and Replace Text", "Replace All", "Changes words in the text layers") {
    private var find by mutableStateOf("")
    private var into by mutableStateOf("")
    private var case by mutableStateOf(false)
    private var whole by mutableStateOf(false)
    private var allLayers by mutableStateOf(true)

    /** Where the last find stopped: the layer and the letters it marked. */
    private var at: JsonObject? = null

    override val buttons get() = false

    private fun act(action: String, then: (JsonObject) -> Unit) {
        if (find.isEmpty()) return e.say("Type the words to find")
        e.command("edit.findAndReplaceText", buildJsonObject {
            put("find", find)
            put("replace", into)
            put("action", action)
            put("caseSensitive", case)
            put("wholeWord", whole)
            put("allLayers", allLayers)
            at?.let { for (k in listOf("layer", "caret", "anchor")) it[k]?.takeIf { v -> v !is JsonNull }?.let { v -> put(k, v) } }
        }) { r -> withContext(Dispatchers.Main) { then(r.jsonObject) } }
    }

    override fun finish() {
        at = null
        act("changeAll") { r ->
            val n = r["count"]?.jsonPrimitive?.intOrNull ?: 0
            e.say(if (n == 0) "“$find” isn't in the text" else "Replaced $n ${if (n == 1) "time" else "times"}")
        }
    }

    /** Changes the one it stands on and goes to the next. */
    private fun next() = act(if (at == null) "find" else "changeFind") { r ->
        at = r.takeIf { it["layer"] != null && it["layer"] !is JsonNull && it["searchEnded"]?.jsonPrimitive?.content != "true" }
        e.say(if (at == null) "No more of “$find”" else "Found. Tap Replace to change it")
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Pairs({ Field(find, "Find", it) { t -> find = t; at = null } }, { Field(into, "Replace with", it) { t -> into = t } })
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Toggle("Match case", case) { case = it }
        Toggle("Whole words", whole) { whole = it }
        Toggle("All layers", allLayers) { allLayers = it }
        Acts(2, Act("Replace") { next() }, Act("Replace All", on = true) { e.finishTask() })
        Choice("Cancel", Modifier.fillMaxWidth()) { e.cancelTask() }
    }
}

/** Layers whose text, picture or visibility comes from a table. */
class VariablesTask(e: Editor) : OptionTask(e, "Variables and data sets", "Done", "One design, filled from a table") {
    private var layer by mutableStateOf(e.picture?.activeLayer)
    private var chosen by mutableStateOf(0)
    private var editing by mutableStateOf(false)
    private var read by mutableStateOf(JsonObject(emptyMap()))

    init {
        ask()
    }

    private fun ask(): Job = e.run { take(e.engine.command("variables.list")) }
    private suspend fun take(r: JsonElement) = withContext(Dispatchers.Main) { read = r.jsonObject }
    private fun list(k: String) = (read[k] as? JsonArray).orEmpty().map { it.jsonObject }
    private val defs get() = list("defs")
    private val sets get() = list("dataSets")

    override fun finish() {}

    private fun define(type: String) {
        val l = e.picture?.layers?.firstOrNull { it.id == layer } ?: return e.say("Pick a layer first")
        val others = defs.filter { it["layer"]?.jsonPrimitive?.longOrNull != l.id }
        val taken = others.map { it.word("name") }
        // The table's column heads are the names, so they are plain words.
        val plain = l.name.filter { it.isLetterOrDigit() || it == '_' }.ifEmpty { "Layer" }.let { if (it[0].isDigit()) "L$it" else it }
        val name = generateSequence(1) { it + 1 }.map { if (it == 1) plain else "$plain$it" }.first { it !in taken }
        val all = if (type == "none") others else others + buildJsonObject { put("name", name); put("layer", l.id); put("type", type) }
        e.command("image.variables.define", buildJsonObject {
            put("defs", JsonArray(all))
            put("dataSets", JsonArray(sets.map { s -> JsonObject(s + ("values" to JsonArray(s["values"]!!.jsonArray.filter { v -> all.any { it.word("name") == v.jsonObject.word("variable") } }))) }))
        }) { take(it) }
    }

    private fun keepSets(all: List<JsonObject>) = e.command("image.variables.dataSets", buildJsonObject { put("dataSets", JsonArray(all)) }) { take(it) }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val layers = e.picture?.layers.orEmpty().filter { it.kind != "Group" }
        val now = layers.firstOrNull { it.id == layer }
        val type = defs.firstOrNull { it["layer"]?.jsonPrimitive?.longOrNull == layer }?.word("type") ?: "none"
        Pairs(
            { m -> ChoicePicker("Layer", layer.toString(), layers.map { it.id.toString() }, m, { id -> layers.firstOrNull { it.id.toString() == id }?.name ?: "None" }) { layer = it.toLong() } },
            { m ->
                val can = listOf("none", "visibility") + (if (now?.kind == "Type") "textReplacement" else "pixelReplacement")
                ChoicePicker("Replace", type, can, m, { Types.getValue(it) }, ::define)
            },
            { m -> ChoicePicker("Data set", chosen.toString(), sets.indices.map { it.toString() }, m, { if (sets.isEmpty()) "None" else "${it.toInt() + 1} of ${sets.size}" }) { chosen = it.toInt() } },
        )
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Acts(
            2,
            Act("Import file", defs.isNotEmpty()) { e.links?.pick?.invoke { path -> e.command("file.import.variableDataSets", one("path", path)) { ask() } } },
            Act("Data Sets", defs.isNotEmpty()) { editing = true },
            Act("Apply Data Set", chosen in sets.indices) { e.command("image.applyDataSet") { put("index", chosen) } },
            Act("Data Sets as Files", sets.isNotEmpty()) { e.menu("file.export.dataSetsAsFiles") },
        )
        if (defs.isEmpty()) Hollow("Pick a layer and what the table replaces on it. Then type the data sets, or import a file with one column for each.")
        if (editing) SetsWindow()
    }

    @Composable
    private fun SetsWindow() = Window("Data Sets", { editing = false }) {
        val s = sets.getOrNull(chosen)
        fun edit(change: MutableList<JsonObject>.() -> Unit) = keepSets(sets.toMutableList().apply(change))
        Acts(
            3,
            Act("New") {
                val name = generateSequence(sets.size + 1) { it + 1 }.map { "Data Set $it" }.first { n -> sets.none { it.word("name") == n } }
                chosen = sets.size
                edit { add(buildJsonObject { put("name", name); put("values", s?.get("values") ?: JsonArray(emptyList())) }) }
            },
            Act("Delete", s != null) { edit { removeAt(chosen) }; chosen = (chosen - 1).coerceAtLeast(0) },
            Act("Done", on = true) { editing = false },
        )
        if (s != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Choice("‹", enabled = chosen > 0) { chosen-- }
                Label("${s.word("name")}, ${chosen + 1} of ${sets.size}", Modifier.weight(1f).padding(vertical = 14.dp))
                Choice("›", enabled = chosen < sets.size - 1) { chosen++ }
            }
            for (d in defs) {
                val name = d.word("name")
                val values = s["values"]!!.jsonArray.map { it.jsonObject }
                val v = values.firstOrNull { it.word("variable") == name }?.get("value")
                fun give(kind: String, to: JsonPrimitive) = edit { this[chosen] = JsonObject(s + ("values" to JsonArray(values.filter { it.word("variable") != name } + buildJsonObject { put("variable", name); put("kind", kind); put("value", to) }))) }
                when (d.word("type")) {
                    "visibility" -> Toggle("Show $name", (v as? JsonPrimitive)?.content != "false") { give("visibility", JsonPrimitive(it)) }
                    "textReplacement" -> Field((v as? JsonPrimitive)?.contentOrNull.orEmpty(), name, Modifier.fillMaxWidth(), lines = 3) { give("text", JsonPrimitive(it)) }
                    else -> Picker("Picture for $name", (v as? JsonPrimitive)?.contentOrNull?.let(::fileName) ?: "Choose", Modifier.fillMaxWidth()) {
                        e.pickLinked { give("pixels", JsonPrimitive(it)) }
                    }
                }
            }
        }
    }

    private companion object {
        val Types = mapOf("none" to "Nothing", "visibility" to "Visibility", "textReplacement" to "Text", "pixelReplacement" to "Picture")
    }
}

/** Gives memory back. */
class PurgeTask(e: Editor) : OptionTask(e, "Purge", "Purge All", "Gives memory back. The picture itself stays as it is") {
    private var bytes by mutableStateOf<Long?>(null)

    init {
        ask()
    }

    private fun ask(): Job = e.run {
        val b = e.engine.command("brushflow.historyBytes").jsonPrimitive.longOrNull
        withContext(Dispatchers.Main) { bytes = b }
    }

    private fun free(name: String, what: String) = e.command("edit.purge.$what", JsonObject(emptyMap())) { ask(); withContext(Dispatchers.Main) { e.say("$name cleared") } }

    override fun finish() = free("Undo, clipboard and history", "all").let {}

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val can = e.can()
        Acts(2, *listOf("Undo" to "undo", "Clipboard" to "clipboard", "Histories" to "histories", "Video Cache" to "videoCache").map { (n, id) -> Act(n, can("edit.purge.$id")) { free(n, id) } }.toTypedArray())
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        bytes?.let { b -> Hollow("Frees ${if (b < 1_000_000) "less than 1 MB" else "${b / 1_000_000} MB"}. This cannot be undone.") }
    }
}

/** The option panels by the command each stands for. */
internal val OptionTasks: Map<String, (Editor) -> Task> = mapOf<String, (Editor) -> Task>(
    "edit.fill" to ::FillTask, "edit.stroke" to ::StrokeTask, "select.colorRange" to ::ColourRangeTask, "select.focusArea" to ::FocusTask,
    "image.trim" to ::TrimTask, "view.newGuideLayout" to ::ColumnsTask, "file.fileInfo" to ::InfoTask, "file.print" to ::PrintTask,
    "edit.colorSettings" to ::ColourSettingsTask, "edit.convertToProfile" to { e -> ProfileTask(e) }, "edit.assignProfile" to { e -> ProfileTask(e, true) },
    "image.applyImage" to ::ApplyImageTask, "image.calculations" to ::CalculationsTask, "edit.findAndReplaceText" to ::FindTextTask,
    "image.variables.define" to ::VariablesTask, "image.variables.dataSets" to ::VariablesTask, "image.applyDataSet" to ::VariablesTask,
    "edit.purge.all" to ::PurgeTask,
)
