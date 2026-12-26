package app.brushflow.app

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.brushflow.editor.ChoicePicker
import app.brushflow.editor.Editor
import app.brushflow.editor.Field
import app.brushflow.editor.OptionTask
import app.brushflow.editor.Pairs
import app.brushflow.ui.Toggle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Saves the picture under another name: in the gallery, or as a file for other apps. */
class SaveAsTask(private val app: App) : OptionTask(app.editor, "Save As", "Save", "Files go where the tablet keeps its downloads and pictures") {
    private var name by mutableStateOf(app.editor.picture?.name.orEmpty())
    private val offered = Formats.keys.filter { app.settings.formats.isEmpty() || it in app.settings.formats || it == GALLERY }
    private var format by mutableStateOf(offered.first())
    private var layers by mutableStateOf(true)
    private var profile by mutableStateOf(true)
    private var copy by mutableStateOf(false)

    private val layered get() = format in listOf("psd", "psb", GALLERY)

    override fun finish() {
        val n = name.filter { it !in "\\/:*?\"<>|" }.trim().ifEmpty { "Picture" }
        if (format == GALLERY) return if (copy) app.branch(n) else app.goOnAs(n)
        val path = app.files.passing("$n.$format")
        val how = buildJsonObject {
            put("layers", layers)
            put("profile", profile)
            put("quality", 95)
        }
        e.run {
            e.engine.export(path, format, how)
            val where = app.store(path)
            withContext(Dispatchers.Main) {
                // The picture goes on under the name the user gave it, unless this was only a copy.
                if (!copy) app.nameOpen(n)
                e.say("Saved $n.$format in $where")
            }
        }
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Pairs({ Field(name, "Name", it) { n -> name = n } }, { ChoicePicker("Format", format, offered, it, Formats::getValue) { f -> format = f } })
        Toggle("Layers", layers && layered, enabled = layered && format != GALLERY) { layers = it }
        Toggle("Colour profile", profile || format == GALLERY, enabled = format != GALLERY) { profile = it }
        Toggle("As a copy", copy) { copy = it }
    }

    companion object {
        const val GALLERY = "gallery"
        val Formats = linkedMapOf(
            "psd" to "PSD", "psb" to "PSB (very large)", GALLERY to "In the gallery", "tiff" to "TIFF", "png" to "PNG", "jpg" to "JPG", "pdf" to "PDF", "webp" to "WebP", "jxl" to "JPEG XL",
            "gif" to "GIF", "bmp" to "BMP", "tga" to "TGA", "exr" to "OpenEXR", "hdr" to "Radiance HDR", "ora" to "OpenRaster", "ico" to "Icon", "dds" to "DDS", "pnm" to "PNM", "svg" to "SVG",
        )
    }
}
