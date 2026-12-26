package app.brushflow.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.brushflow.editor.ChoicePicker
import app.brushflow.editor.Field
import app.brushflow.editor.TopBar
import app.brushflow.editor.hex
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Tabs
import app.brushflow.ui.Toggle
import app.brushflow.ui.shade
import app.brushflow.ui.tap
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.math.max
import kotlin.math.roundToInt

@Serializable
data class CanvasSize(val name: String, val width: Int, val height: Int, val resolution: Int = 300)

/** What a new picture is made with besides its size. */
class NewCanvas(val name: String, val mode: String, val depth: Int, val background: String, val profile: String, val artboard: Boolean) {
    fun params(s: CanvasSize): JsonObject = buildJsonObject {
        put("resolution", s.resolution)
        put("mode", mode)
        put("depth", depth)
        put("background", background)
        put("profile", profile)
        put("artboard", artboard)
    }
}

private fun List<Any>.sizes(): List<CanvasSize> = chunked(4).map { (n, w, h, r) -> CanvasSize(n as String, w as Int, h as Int, r as Int) }

private val Presets = mapOf(
    "Photo" to listOf<Any>(
        "Landscape 3:2", 3000, 2000, 300, "Portrait 2:3", 2000, 3000, 300, "Square", 2000, 2000, 300, "Wide 16:9", 3840, 2160, 72,
        "A5 print", 1748, 2480, 300, "Panorama", 6000, 2000, 300, "Default size", 2100, 1500, 300, "HDTV 1080p", 1920, 1080, 72,
        "This screen", 0, 0, 72, "Sketch pad", 4000, 3000, 300, "Vertical video", 1080, 1920, 72, "Icon", 1024, 1024, 72,
    ),
    "Print" to listOf<Any>(
        "A6", 1240, 1748, 300, "A5", 1748, 2480, 300, "A4", 2480, 3508, 300, "A3", 3508, 4961, 300,
        "Letter", 2550, 3300, 300, "Legal", 2550, 4200, 300, "Tabloid", 3300, 5100, 300, "Postcard 6 × 4", 1800, 1200, 300,
        "Photo 7 × 5", 2100, 1500, 300, "Photo 10 × 8", 3000, 2400, 300, "Business card", 1050, 600, 300, "Square 20 cm", 2362, 2362, 300,
    ),
    "Art" to listOf<Any>(
        "Sketch pad", 4000, 3000, 300, "Tall sketch", 3000, 4000, 300, "Square canvas", 3000, 3000, 300, "Illustration", 2800, 2100, 300,
        "Poster", 3600, 5400, 300, "Comic page", 2063, 3131, 300, "Book cover", 1800, 2700, 300, "Mood board", 4200, 2800, 300,
    ),
    "Web" to listOf<Any>(
        "Large page", 1920, 1080, 72, "Page", 1440, 900, 72, "Banner", 1200, 628, 72, "Square post", 1080, 1080, 72,
        "Tall post", 1080, 1350, 72, "Story", 1080, 1920, 72, "Header", 1500, 500, 72, "Icon", 1024, 1024, 72,
    ),
    "Mobile" to listOf<Any>(
        "This screen", 0, 0, 72, "Phone", 1080, 2400, 72, "Small phone", 750, 1334, 72, "Large phone", 1440, 3120, 72,
        "Tablet", 1600, 2560, 72, "Small tablet", 1200, 1920, 72, "App icon", 512, 512, 72, "Watch", 454, 454, 72,
    ),
    "Film & Video" to listOf<Any>(
        "HDTV 1080p", 1920, 1080, 72, "HDV 720p", 1280, 720, 72, "UHD 4K", 3840, 2160, 72, "DCI 4K", 4096, 2160, 72,
        "DCI 2K", 2048, 1080, 72, "Vertical video", 1080, 1920, 72, "Square video", 1080, 1080, 72, "UHD 8K", 7680, 4320, 72,
    ),
).mapValues { it.value.sizes() }

private val Units = mapOf("Pixels" to 0f, "Millimetres" to 25.4f, "Centimetres" to 2.54f, "Inches" to 1f)
private val Profiles = mapOf("sRGB" to "srgb", "Display P3" to "display-p3", "Adobe RGB" to "adobe-rgb", "None" to "none")

@Composable
fun NewImage(app: App, upright: Boolean) {
    val p = LocalPalette.current
    val saved = app.settings.savedSizes
    val recent = app.settings.sizes
    var tab by remember { mutableStateOf(if (app.animates) "Film & Video" else "Photo") }
    fun real(s: CanvasSize) = (if (s.width > 0) s else s.copy(width = app.screenSize.first, height = app.screenSize.second)).let { if (it.resolution == 300) it.copy(resolution = app.settings.printDpi) else it }
    val shown = when (tab) {
        "Recent" -> recent
        "Saved" -> saved
        else -> Presets.getValue(tab).map(::real)
    }
    var size by remember { mutableStateOf(real(Presets.getValue(tab).first())) }
    var name by remember { mutableStateOf("Untitled") }
    var unit by remember { mutableStateOf("Pixels") }
    var mode by remember { mutableStateOf("rgb") }
    var depth by remember { mutableStateOf(8) }
    var background by remember { mutableStateOf("white") }
    var profile by remember { mutableStateOf("sRGB") }
    var artboard by remember { mutableStateOf(false) }

    val tabs = listOf("Recent", "Saved", "Photo", "Print", "Art", "Web", "Mobile", if (upright) "Film" else "Film & Video")
    val list: @Composable (Modifier) -> Unit = { m ->
        Column(m.clip(RoundedCornerShape(23.dp)).background(p.panel).padding(14.dp), Arrangement.spacedBy(if (upright) 12.dp else 14.dp)) {
            Tabs(tabs, if (upright && tab == "Film & Video") "Film" else tab, Modifier.fillMaxWidth(), side = 10.dp) { tab = if (it == "Film") "Film & Video" else it }
            Column(Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())) {
                if (shown.isEmpty()) Box(Modifier.fillMaxWidth().height(200.dp), Alignment.Center) {
                    Label(if (tab == "Saved") "Sizes you save wait here." else "Sizes you used wait here.", size = 15, colour = p.secondary)
                } else Grid(shown, 4, if (upright) 10.dp else 12.dp) { s, m -> SizeCard(s, s == size, m) { size = s } }
            }
        }
    }

    fun number(px: Int) = Units.getValue(unit).let { if (it == 0f) px.toString() else (((px * it / size.resolution) * 100).roundToInt() / 100f).toString().removeSuffix(".0") }
    fun pixels(t: String) = t.toFloatOrNull()?.let { v -> Units.getValue(unit).let { if (it == 0f) v else v * size.resolution / it } }?.roundToInt()?.coerceIn(1, 30000)
    fun own(w: Int = size.width, h: Int = size.height, r: Int = size.resolution) { size = CanvasSize("Custom", w, h, r) }

    val main: @Composable ColumnScope.() -> Unit = {
        Pair2({ Field(name, "Name", it) { t -> name = t } }, { ChoicePicker("Units", unit, Units.keys.toList(), it, { u -> u }) { u -> unit = u } })
        Pair2(
            { Typed("Width", number(size.width), it) { t -> pixels(t)?.let { v -> own(w = v) } } },
            { Typed("Height", number(size.height), it) { t -> pixels(t)?.let { v -> own(h = v) } } },
        )
        Pair2({
            val now = if (size.width == size.height) "Square" else if (size.width > size.height) "Landscape" else "Portrait"
            ChoicePicker("Orientation", now, listOf("Landscape", "Portrait"), it, { o -> o }) { o -> if (o != now && now != "Square") own(size.height, size.width) }
        }, { Typed("Resolution", size.resolution.toString(), it, "per inch") { t -> t.toIntOrNull()?.takeIf { v -> v in 1..30000 }?.let { v -> own(r = v) } } })
    }
    val colour: @Composable ColumnScope.() -> Unit = {
        Heading("Colour", Modifier.padding(top = if (upright) 0.dp else 7.dp, bottom = if (upright) 0.dp else 7.dp))
        Pair2(
            { ChoicePicker("Colour Mode", mode, listOf("rgb", "gray", "cmyk", "lab"), it, { m -> ModeNames.getValue(m) }) { m -> mode = m; if (m != "rgb") profile = "Standard" else profile = "sRGB" } },
            { ChoicePicker("Depth", "$depth bit", listOf("8 bit", "16 bit", "32 bit"), it, { d -> d }) { d -> depth = d.substringBefore(' ').toInt() } },
        )
        Pair2(
            { ChoicePicker("Background", background, listOf("white", "black", "transparent", "colour"), it) { b -> background = b } },
            { ChoicePicker("Colour Profile", profile, if (mode == "rgb") Profiles.keys.toList() else listOf("Standard", "None"), it, { x -> x }) { x -> profile = x } },
        )
    }
    val rest: @Composable ColumnScope.() -> Unit = {
        Toggle("Artboards", artboard) { artboard = it }
        if (upright) Toggle("Save as a preset", size in saved) { on -> app.set { copy(savedSizes = if (on) savedSizes + size else savedSizes - size) } }
        else if (size !in saved) Choice("Save this size", Modifier.fillMaxWidth()) { app.set { copy(savedSizes = savedSizes + size) }; app.editor.say("Saved under Saved") }
        else Choice("Forget this size", Modifier.fillMaxWidth()) { app.set { copy(savedSizes = savedSizes - size) } }
    }
    val end: @Composable (Modifier) -> Unit = { m ->
        Row(m, Arrangement.spacedBy(6.dp)) {
            Choice("Close", Modifier.weight(1f)) { app.back() }
            Choice("Create", Modifier.weight(1f), on = true) {
                val b = if (background == "colour") app.editor.colour.hex else background
                app.create(size, NewCanvas(name, mode, depth, b, if (mode == "rgb") Profiles.getValue(profile) else if (profile == "None") "none" else "working", artboard))
            }
        }
    }

    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        TopBar(if (app.animates) "New animation" else "New image", "Choose a size", if (upright) Lines.ArrowLeft else Lines.LayoutGrid, "Back to gallery", { app.back() }) {}
        if (upright) {
            list(Modifier.fillMaxWidth().height(467.dp))
            Column(Modifier.fillMaxWidth().weight(1f).clip(RoundedCornerShape(28.dp)).background(p.panel).padding(18.dp), Arrangement.spacedBy(13.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                    Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) { Heading("Size"); main() }
                    Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) { colour() }
                }
                Column(Modifier.fillMaxWidth(.5f), Arrangement.spacedBy(6.dp)) { rest() }
                Label("About ${(size.width.toLong() * size.height * 4 * depth / 8 / 1_000_000).coerceAtLeast(1)} MB for each full layer.", size = 13, colour = p.secondary, lines = 2)
                Box(Modifier.weight(1f))
                end(Modifier.fillMaxWidth())
            }
        } else Row(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
            list(Modifier.weight(1f).fillMaxHeight())
            Column(Modifier.width(320.dp).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(14.dp), Arrangement.spacedBy(13.dp)) {
                Box(Modifier.height(36.dp).padding(start = 4.dp), Alignment.CenterStart) { Label("New image", size = 18, weight = Strong) }
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) { main(); colour(); rest() }
                end(Modifier.fillMaxWidth())
            }
        }
    }
}

private val ModeNames = mapOf("rgb" to "RGB", "gray" to "Greyscale", "cmyk" to "CMYK", "lab" to "Lab")

@Composable
private fun Pair2(a: @Composable (Modifier) -> Unit, b: @Composable (Modifier) -> Unit) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
    a(Modifier.weight(1f))
    b(Modifier.weight(1f))
}

/** A value that is typed, and only read when it makes sense. */
@Composable
private fun Typed(name: String, value: String, modifier: Modifier, unit: String = "", onChange: (String) -> Unit) {
    var typed by remember { mutableStateOf<String?>(null) }
    val good = typed?.toFloatOrNull()
    Field(typed?.takeIf { good == null || good == value.toFloatOrNull() } ?: value, name, modifier, number = true, unit = unit, onDone = { typed = null }) { typed = it; onChange(it) }
}

@Composable
private fun SizeCard(s: CanvasSize, on: Boolean, modifier: Modifier, onTap: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier.clip(shape).background(if (on) p.selectedRow else p.control).then(if (on) Modifier.border(3.dp, p.accent, shape) else Modifier)
            .tap("${s.name}, ${s.width} by ${s.height}", onTap = onTap),
    ) {
        Box(Modifier.fillMaxWidth().height(136.dp), Alignment.Center) {
            val k = 92f / max(s.width, s.height)
            Box(Modifier.size(max(4f, s.width * k).dp, max(4f, s.height * k).dp).shade(8.dp, 2.dp, .45f, RoundedCornerShape(5.dp)).background(Color(0xFFFDF6E6), RoundedCornerShape(5.dp)))
        }
        Column(Modifier.padding(start = 14.dp, end = 14.dp, bottom = 12.dp), Arrangement.spacedBy(3.dp)) {
            Label(s.name, weight = FontWeight.SemiBold)
            Label("${s.width} × ${s.height}", size = 13, colour = p.secondary)
        }
    }
}
