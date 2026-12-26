package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.brushflow.engine.EngineJson
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.Strong
import app.brushflow.ui.ValueSlider
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** Every control for a photo in one place, over PhotoCraft's Camera Raw settings. */
class RawTask(e: Editor) : LiveTask(e, "Raw Develop", "filter.cameraRaw") {
    private enum class Part(val label: String) {
        Light("Light"), Colour("Colour"), Effects("Effects"), Curve("Curve"), Mixer("Colour Mixer"), Grading("Colour Grading"), Detail("Detail"), Optics("Optics"), Calibration("Calibration")
    }

    /** What the change is kept to when it is applied. */
    private enum class Veil(val label: String) { Subject("Subject"), Sky("Sky"), Gradient("Gradient") }

    private val knobs: Knobs = Knobs("raw", JsonObject(emptyMap())) { _, _ -> show() }
    private var part by mutableStateOf(Part.Light)
    private var mix by mutableStateOf("hslHue")
    private var tone by mutableStateOf("Midtones")
    private val curve = FormView().also { it.part = "pointCurve" }
    private var veil by mutableStateOf<Veil?>(null)

    override fun params() = knobs.own

    override fun show() = if (knobs.own.isEmpty()) e.dropLive().let {} else super.show()

    override fun finish() {
        val v = veil
        if (knobs.own.isEmpty()) return
        if (v == null || on == Reachable.Brush) return super.finish()
        e.dropLive()
        val none = JsonObject(emptyMap())
        val size = e.view.picture
        e.run {
            e.together(
                listOf("layer.duplicate" to none, id to params()) + when (v) {
                    Veil.Subject -> listOf("select.subject" to none, "layer.layerMask.revealSelection" to none)
                    Veil.Sky -> listOf("select.sky" to none, "layer.layerMask.revealSelection" to none)
                    // Fades out from the top to the middle. The mask stays in hand, so it can be drawn again.
                    Veil.Gradient -> listOf("layer.layerMask.revealAll" to none)
                },
            )
            val made = e.engine.inspect()?.activeLayer ?: return@run
            if (v == Veil.Gradient) {
                e.engine.command("channel.target", one("channel", "mask"))
                e.engine.command("gradient.draw", buildJsonObject {
                    put("from", androidx.compose.ui.geometry.Offset(size.width / 2, 0f).json())
                    put("to", androidx.compose.ui.geometry.Offset(size.width / 2, size.height * .6f).json())
                    put("colors", kotlinx.serialization.json.JsonArray(listOf(JsonPrimitive("#ffffff"), JsonPrimitive("#000000"))))
                })
            }
            if (v != Veil.Gradient) e.engine.command("select.deselect")
            e.maskInHand(made, v == Veil.Gradient)
        }
    }

    /** Applies what is there, then goes on with another tool. */
    private fun then(next: () -> Unit) {
        e.finishTask()
        next()
    }

    @Composable
    private fun Settings(e: Editor) {
        Label(part.label, size = 16, weight = Strong)
        val k = knobs
        @Composable
        fun all(vararg names: String, words: (String) -> String = ::words) { for (n in names) k.Number(words(n), n, 100f) }
        @Composable
        fun up(name: String, key: String, start: Float = 0f, to: Float = 100f) = k.Number(name, key, to, 0f, text = { fixed(it, 0) }, start = start)
        when (part) {
            Part.Light -> {
                k.Number("Exposure", "exposure", 5f, digits = 2)
                all("contrast", "highlights", "shadows", "whites", "blacks")
            }
            Part.Colour -> {
                k.Number("Warmth", "temperature", 100f)
                all("tint", "vibrance", "saturation")
            }
            Part.Effects -> {
                all("texture", "clarity", "dehaze")
                Heading("Grain")
                up("Amount", "grainAmount"); up("Size", "grainSize", 25f); up("Roughness", "grainRoughness", 50f)
                Heading("Vignette")
                k.Number("Amount", "vignetteAmount", 100f); up("Midpoint", "vignetteMidpoint", 50f); k.Number("Roundness", "vignetteRoundness", 100f); up("Feather", "vignetteFeather", 50f); up("Highlights", "vignetteHighlights")
                ChoicePicker("Style", k.now.word("vignetteStyle").ifEmpty { "highlightPriority" }, listOf("highlightPriority", "colorPriority", "paintOverlay"), Modifier.fillMaxWidth()) { k.set("vignetteStyle" to JsonPrimitive(it)) }
            }
            Part.Curve -> {
                ChoicePicker("Channel", curve.part, listOf("pointCurve", "pointCurveRed", "pointCurveGreen", "pointCurveBlue"), Modifier.fillMaxWidth(), { it.removePrefix("pointCurve").ifEmpty { "RGB" } }) { curve.part = it; curve.point = -1 }
                CurveEditor(e, k, curve)
                for (n in listOf("Highlights", "Lights", "Darks", "Shadows")) k.Number(n, "curve$n", 100f)
            }
            Part.Mixer -> {
                app.brushflow.ui.Grid(listOf("hslHue" to "Hue", "hslSat" to "Saturation", "hslLum" to "Luminance"), 3) { (id, n), m -> Choice(n, m, on = mix == id, side = 2.dp) { mix = id } }
                listOf("Reds", "Oranges", "Yellows", "Greens", "Aquas", "Blues", "Purples", "Magentas").forEachIndexed { i, n -> List8(n, mix, i, 8) }
            }
            Part.Grading -> {
                app.brushflow.ui.Grid(listOf("Shadows", "Midtones", "Highlights", "Global"), 2) { n, m -> Choice(if (n == "Global") "Everything" else n, m, on = tone == n) { tone = n } }
                val key = "grade$tone"
                val now = k.now[key] as? JsonObject ?: JsonObject(emptyMap())
                for ((name, id, to) in listOf(Triple("Hue", "hue", 360f), Triple("Saturation", "sat", 100f), Triple("Luminance", "lum", 100f)))
                    ValueSlider(name, now.number(id), (if (id == "lum") -to else 0f)..to, Modifier.fillMaxWidth(), text = { if (id == "lum") signed(it) else fixed(it, 0) + if (id == "hue") "°" else "" }, onDone = k::done) { k.set(key to now.with(id, JsonPrimitive(it.roundToInt())), last = false) }
                up("Blending", "gradeBlending", 50f)
                k.Number("Balance", "gradeBalance", 100f)
            }
            Part.Detail -> {
                Heading("Sharpening")
                up("Amount", "sharpenAmount", to = 150f)
                k.Number("Radius", "sharpenRadius", 3f, .5f, 1, start = 1f)
                up("Detail", "sharpenDetail", 25f); up("Masking", "sharpenMasking")
                Heading("Noise")
                up("Luminance", "noiseLuminance"); up("Luminance detail", "noiseLuminanceDetail", 50f); up("Colour", "noiseColor"); up("Colour detail", "noiseColorDetail", 50f)
            }
            Part.Optics -> {
                Label("Bent lines, dark corners and colour edges have their own screen. What you set here is applied first.", lines = 4, colour = app.brushflow.ui.LocalPalette.current.secondary)
                Choice("Lens Fix", Modifier.fillMaxWidth()) { then { e.menu("filter.lensCorrection") } }
            }
            Part.Calibration -> {
                k.Number("Shadow tint", "shadowTint", 100f)
                listOf("Red", "Green", "Blue").forEachIndexed { i, n -> List8("$n hue", "calibrationHue", i, 3); List8("$n saturation", "calibrationSat", i, 3) }
            }
        }
    }

    @Composable
    private fun List8(name: String, key: String, i: Int, size: Int) =
        ValueSlider(name, knobs.list(key, size)[i], -100f..100f, Modifier.fillMaxWidth(), text = { signed(it) }, onDone = knobs::done) { knobs.put(key, i, it.roundToInt().toFloat(), size) }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        ToneHill(e)
        Settings(e)
    }

    /** Settings from the picture's own tones: its ends stretched, its middle brought to the middle. */
    private fun auto() {
        val counts = e.histogram
        val n = counts.sum().coerceAtLeast(1)
        var sum = 0
        fun at(part: Float): Int { sum = 0; return counts.indices.firstOrNull { sum += counts[it]; sum >= n * part } ?: 255 }
        val low = at(.005f)
        val middle = at(.5f)
        val high = at(.995f)
        knobs.set(
            "exposure" to JsonPrimitive(((kotlin.math.ln(118f / middle.coerceIn(20, 235)) / kotlin.math.ln(2f)) * 40).roundToInt() / 100f),
            "contrast" to JsonPrimitive(((200 - (high - low)) / 5).coerceIn(-10, 25)), "highlights" to JsonPrimitive(-((high - 200).coerceAtLeast(0) / 2)), "shadows" to JsonPrimitive(((60 - low).coerceAtLeast(0) / 2)),
            "whites" to JsonPrimitive((250 - high).coerceIn(0, 40)), "blacks" to JsonPrimitive(-((low - 5).coerceIn(0, 40))), "vibrance" to JsonPrimitive(12),
        )
    }

    private fun load(values: Map<String, JsonElement>) {
        val none = knobs.own.mapValues { (k, v) -> v.zero(k) }
        knobs.set(*(none + values).map { it.key to it.value }.toTypedArray())
    }

    /** What a setting is before anyone touched it. */
    private fun JsonElement.zero(key: String): JsonElement = when (this) {
        is JsonObject -> JsonObject(mapValues { JsonPrimitive(0) })
        is kotlinx.serialization.json.JsonArray -> if (key.startsWith("pointCurve")) EngineJson.parseToJsonElement("[[0,0],[255,255]]") else kotlinx.serialization.json.JsonArray(map { JsonPrimitive(0) })
        else -> if (key == "vignetteStyle") JsonPrimitive("highlightPriority") else JsonPrimitive(Starts[key] ?: 0)
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("More settings")
        Acts(2, *Part.entries.filter { it != part }.map { p -> Act(p.label) { part = p } }.toTypedArray())
        Acts(
            2, Act("Auto") { auto() }, Act("Reset", knobs.own.isNotEmpty()) { load(emptyMap()) },
            Act("Load Settings") { e.readText { t -> runCatching { EngineJson.parseToJsonElement(t).jsonObject }.getOrNull()?.let(::load) ?: e.say("This file holds no settings") } },
            Act("Save Settings", knobs.own.isNotEmpty()) { e.writeText("Raw settings.json", params().toString()) },
        )
        Heading("Mask with")
        Acts(
            2, Act("Any brush in the library", on = on == Reachable.Brush, new = true) { on = Reachable.Brush; veil = null; e.say("Pick Apply, then paint with any brush") },
            *Veil.entries.map { v -> Act(v.label, on = veil == v) { veil = if (veil == v) null else v; on = Reachable.Layer } }.toTypedArray(),
        )
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Edit", on = on != Reachable.Brush, side = 13.dp) { on = Reachable.Layer }
        Choice("Crop", side = 13.dp) { then { e.pick(Tool.Crop) } }
        Choice("Heal", side = 13.dp) { then { e.pick(Tool.SpotHealing) } }
        Choice("Mask", on = on == Reachable.Brush, side = 13.dp) { on = Reachable.Brush; then {} }
        Choice("Red Eye", side = 13.dp) { then { e.pick(Tool.RedEye) } }
        var open by androidx.compose.runtime.remember { mutableStateOf(false) }
        androidx.compose.foundation.layout.Box {
            Choice("Presets", side = 13.dp) { open = true }
            if (open) ChoiceList(Presets.map { it.first } + MINE + KEEP, "", { open = false }) { n ->
                when (n) {
                    MINE -> load(e.rawStart)
                    KEEP -> { e.keepRaw(knobs.own); e.say("Raw Develop now starts with these settings") }
                    else -> load(preset(n))
                }
            }
        }
        Choice("Before and after", on = !preview, side = 13.dp) { preview = !preview; show() }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { Bar(e) }
        TaskButtons(e, this@RawTask)
    }

    init {
        if (e.rawStart.isNotEmpty()) load(e.rawStart)
    }

    internal companion object {
        val Starts = mapOf("grainSize" to 25, "grainRoughness" to 50, "vignetteMidpoint" to 50, "vignetteFeather" to 50, "gradeBlending" to 50, "sharpenRadius" to 1, "sharpenDetail" to 25, "noiseLuminanceDetail" to 50, "noiseColorDetail" to 50)
        const val MINE = "My start"
        const val KEEP = "Always start with this"
        fun preset(name: String): Map<String, JsonElement> =
            Presets.first { it.first == name }.second.mapValues { (k, v) -> if (k.startsWith("exposure")) JsonPrimitive(v) else JsonPrimitive(v.roundToInt()) }
        val Presets = listOf(
            "Clear day" to mapOf("contrast" to 12f, "vibrance" to 22f, "clarity" to 12f, "dehaze" to 6f), "Warm evening" to mapOf("temperature" to 22f, "tint" to 5f, "shadows" to 14f, "vibrance" to 12f),
            "Cool morning" to mapOf("temperature" to -20f, "highlights" to -12f, "contrast" to -6f), "Soft portrait" to mapOf("exposure" to .15f, "contrast" to -10f, "clarity" to -14f, "shadows" to 18f, "vibrance" to 8f),
            "Faded film" to mapOf("contrast" to -18f, "blacks" to 30f, "saturation" to -14f, "grainAmount" to 22f), "Strong grey" to mapOf("saturation" to -100f, "contrast" to 28f, "clarity" to 18f, "blacks" to -12f),
        )
    }
}
