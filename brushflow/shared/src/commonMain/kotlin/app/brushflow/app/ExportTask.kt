package app.brushflow.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.brushflow.editor.ChoicePicker
import app.brushflow.editor.Commands
import app.brushflow.editor.Editor
import app.brushflow.editor.LocalUpright
import app.brushflow.editor.NumberField
import app.brushflow.editor.Pairs
import app.brushflow.editor.Task
import app.brushflow.engine.EngineError
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

private class Format(val name: String, val id: String, val quality: Boolean = false, val clear: Boolean = false, val flat: Boolean = true)

private val Formats = listOf(
    Format("PNG", "png", clear = true), Format("JPG", "jpg", quality = true), Format("PSD", "psd", clear = true, flat = false),
    Format("TIFF", "tiff", clear = true), Format("WebP", "webp", quality = true, clear = true), Format("PDF", "pdf", clear = true), Format("SVG", "svg", clear = true),
)

/** Writes a copy of the picture for use outside the app. The size it shows is that of the file it really made. */
class ExportTask(private val app: App) : Task("Export As") {
    override val done get() = "Export"
    private val picture = app.editor.picture!!
    private var format by mutableStateOf(Formats[0])
    private var preset by mutableStateOf("Custom")
    private var scale by mutableStateOf(1f)
    private var width by mutableStateOf(picture.width)
    private var height by mutableStateOf(picture.height)
    private var resample by mutableStateOf("automatic")
    private var quality by mutableStateOf(90)
    private var transparency by mutableStateOf(true)
    private var small by mutableStateOf(false)
    private var srgb by mutableStateOf(app.settings.exportSrgb)
    private var profile by mutableStateOf(true)
    private var contact by mutableStateOf(app.settings.contact)

    private class Made(val how: Pair<String, JsonObject>, val path: String, val bytes: Long)

    private var made by mutableStateOf<Made?>(null)

    private val how: Pair<String, JsonObject>
        get() = format.id to buildJsonObject {
            put("quality", quality)
            put("width", width)
            put("height", height)
            put("resample", resample)
            put("transparency", transparency && format.clear)
            put("small", small)
            put("srgb", srgb)
            put("profile", profile)
            put("contact", contact)
        }

    private fun make(): Made {
        val now = how
        made?.takeIf { it.how == now }?.let { return it }
        val path = app.files.passing(app.fileName(now.first))
        return Made(now, path, app.editor.engine.export(path, now.first, now.second))
    }

    private fun size(s: Float) {
        scale = s
        width = (picture.width * s).roundToInt().coerceAtLeast(1)
        height = (picture.height * s).roundToInt().coerceAtLeast(1)
    }

    private fun use(name: String) {
        preset = name
        fun f(id: String) { format = Formats.first { it.id == id } }
        when (name) {
            "For the web" -> { f("jpg"); quality = 80; srgb = true; size(minOf(1f, 2048f / maxOf(picture.width, picture.height))) }
            "Best quality" -> { f("png"); small = false; size(1f) }
            "For Photoshop" -> { f("psd"); srgb = false; profile = true; size(1f) }
            "For print" -> { f("tiff"); srgb = false; profile = true; size(1f) }
        }
    }

    /** With [share] the finished file goes to another app instead of the tablet's storage. */
    private fun export(share: Boolean) {
        var stopped = false
        val line = "${format.name}, $width × $height"
        app.busy = App.Busy("Exporting ${picture.name}", line) { stopped = true; app.busy = null }
        app.editor.run {
            try {
                val m = make()
                if (!stopped) {
                    if (share) withContext(Dispatchers.Main) { app.device.share(listOf(m.path)) }
                    else {
                        val where = app.store(m.path)
                        withContext(Dispatchers.Main) { app.editor.say("Saved in $where") }
                    }
                }
            } finally {
                withContext(Dispatchers.Main) { if (!stopped) app.busy = null }
            }
        }
    }

    override fun finish() = export(false)

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val upright = LocalUpright.current
        val file: List<@Composable (Modifier) -> Unit> = listOf(
            { ChoicePicker("Format", format.name, Formats.map { it.name }, it, { n -> n }) { n -> format = Formats.first { it.name == n }; preset = "Custom" } },
            { ChoicePicker("Preset", preset, listOf("Custom", "Best quality", "For the web", "For print", "For Photoshop"), it, { n -> n }, ::use) },
        )
        val sizes: List<@Composable (Modifier) -> Unit> = listOf(
            { NumberField("Width", width.toFloat(), it, "px") { w -> if (w >= 1) size(w / picture.width) } },
            { NumberField("Height", height.toFloat(), it, "px") { h -> if (h >= 1) size(h / picture.height) } },
            { NumberField("Scale", scale * 100, it, "%") { k -> if (k > 0) size(k / 100) } },
            { ChoicePicker("Resample", resample, listOf("automatic", "preserveDetails", "bicubicSmoother", "bicubicSharper", "bicubic", "nearest", "bilinear"), it) { r -> resample = r } },
        )
        if (upright) {
            Pairs(*(file + sizes).toTypedArray())
            Toggle("Transparency", transparency && format.clear, enabled = format.clear) { transparency = it }
            Toggle("Convert to sRGB", srgb) { srgb = it }
            Toggle("Smaller file", small && format.id == "png", enabled = format.id == "png") { small = it }
        } else {
            Heading("File")
            Pairs(*file.toTypedArray())
            Toggle("Transparency", transparency && format.clear, enabled = format.clear) { transparency = it }
            Toggle("Smaller file", small && format.id == "png", enabled = format.id == "png") { small = it }
            Heading("Image size")
            Pairs(*sizes.toTypedArray())
            Heading("Colour and details")
            Toggle("Convert to sRGB", srgb) { srgb = it }
        }
        Toggle("Embed Colour Profile", profile) { profile = it }
        Toggle("Copyright and contact only", contact) { contact = it }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        if (!LocalUpright.current) Heading("Other exports")
        Pairs(
            { Choice("Quick Export as ${app.settings.quickFormat.uppercase()}", it) { e.leaveTask(); app.quickExport() } },
            { Choice("Share", it) { export(true) } },
        )
        Commands(
            e, "Save for Web (Legacy)" to "file.export.saveForWebLegacy", "Layers to Files" to "file.export.layersToFiles",
            "Artboards to Files" to "file.export.artboardsToFiles", "Layer Comps to Files" to "file.export.layerCompsToFiles",
            "Data Sets as Files" to "file.export.dataSetsAsFiles", "Render Video" to "file.export.renderVideo",
        )
    }

    private var measure: Job? = null

    @Composable
    override fun RowScope.Bar(e: Editor) {
        for (f in Formats) Choice(f.name, on = f === format, side = 13.dp) { format = f; preset = "Custom" }
        ValueSlider("Quality", if (format.quality) quality.toFloat() else 100f, 1f..100f, Modifier.weight(1f)) { if (format.quality) quality = it.roundToInt() }
        Choice(measured(e), side = 13.dp) {}
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        ValueSlider("Quality", if (format.quality) quality.toFloat() else 100f, 1f..100f, Modifier.fillMaxWidth()) { if (format.quality) quality = it.roundToInt() }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            Choice(measured(e), Modifier.weight(1f)) {}
            Choice("Cancel", Modifier.weight(1f)) { e.cancelTask() }
            Choice("Export", Modifier.weight(1f), on = true) { e.finishTask() }
        }
    }

    /** Makes the file once the settings rest, and says how large it is. */
    @Composable
    private fun measured(e: Editor): String {
        val now = how
        LaunchedEffect(now, e.picture?.revision) {
            made = null
            measure?.cancel()
            delay(500)
            measure = e.run {
                val m = try { make() } catch (_: EngineError) { null }
                withContext(Dispatchers.Main) { made = m }
            }
        }
        return made?.let { "About ${bytes(it.bytes)}" } ?: "Measuring"
    }

    private fun bytes(n: Long) = when {
        n < 1_000_000 -> "${(n / 1000).coerceAtLeast(1)} KB"
        n < 10_000_000 -> "${n / 100_000 / 10f} MB"
        else -> "${n / 1_000_000} MB"
    }
}
