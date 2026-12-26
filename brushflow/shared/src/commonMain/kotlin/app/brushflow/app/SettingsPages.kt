package app.brushflow.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import app.brushflow.editor.ChoicePicker
import app.brushflow.editor.ColourField
import app.brushflow.editor.ColourWay
import app.brushflow.editor.NumberField
import app.brushflow.editor.Pairs
import app.brushflow.editor.Prefs
import app.brushflow.editor.RawTask
import app.brushflow.editor.Rest
import app.brushflow.editor.RulerUnit
import app.brushflow.editor.colourOf
import app.brushflow.editor.hex
import app.brushflow.editor.one
import app.brushflow.engine.EngineJson
import app.brushflow.res.Res
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

private val Greys = listOf(0x1F1F1F, 0x414141, 0x7A7A7A, 0xD2D2D2)
private val PrefsOf = { a: App -> a.editor.prefs }

/** The pages that do something in this version, in the design's order. */
internal val SettingsPages: List<SettingsPage> = listOf(
    SettingsPage("General", "colour picker resample open last image paste layer", { General(it) }),
    SettingsPage("Interface", "theme grey text size tools names edge sliders haptic focus panel", { Look(it) }, { Bars(it) }),
    SettingsPage("Workspace", "start panel places narrow tool bar reset lock", { Workspace(it) }),
    SettingsPage("Pen and touch", "finger pinch zoom twist turn hold time undo redo quick ring snap", { Fingers(it) }, { Holding(it) }),
    SettingsPage("Touch shortcuts", "gestures"),
    SettingsPage("Tools", "names zoom scroll edge snap pixels toolbar", { ToolsPage(it) }),
    SettingsPage("Notifications", "sound long job memory", { Notices(it) }),
    SettingsPage("History Log", "steps export clear", { HistoryLog(it) }),
    SettingsPage("File Handling", "psd formats compatibility", { FilesPage(it) }, { FormatsPage(it) }),
    SettingsPage("Export", "quick folder srgb contact", { ExportPage(it) }),
    SettingsPage("Performance", "memory history states limit too big smaller copy warn", { Memory(it) }, { Speed(it) }),
    SettingsPage("Scratch Disks", "storage free clear", { Storage(it) }),
    SettingsPage("Transparency & Gamut", "checker grid warning colour", { Gamut(it) }),
    SettingsPage("Units & Rulers", "pixels mm print", { Units(it) }),
    SettingsPage("Guides, Grid & Slices", "guide colour grid smart guides", { GuidesPage(it) }),
    SettingsPage("Plugins", "plug-in install remove run", { Plugins(it) }),
    SettingsPage("Type", "font add", { Fonts(it) }),
    SettingsPage("Enhanced Controls", "haptic feedback", { Enhanced(it) }),
    SettingsPage("RAW Defaults", "raw develop camera start load save", { RawPage(it) }),
    SettingsPage("Keyboard Shortcuts", "keys"),
    SettingsPage("Menus and Toolbar", "hide menu tool groups"),
    SettingsPage("Preset Manager", "brushes contours patterns shapes tools"),
    SettingsPage("Licences", "open source", { Licences() }),
)

private fun SettingsPage(name: String, words: String) = SettingsPage(name, words, {})

/** A picker for one of the engine's own settings. */
@Composable
private fun PrefPicker(app: App, name: String, path: String, all: Map<String, String>, m: Modifier) =
    ChoicePicker(name, PrefsOf(app).word(path), all.keys.toList(), m, { all[it] ?: it }) { PrefsOf(app).put(path, it) }

@Composable
private fun General(app: App) {
    val s = app.settings
    Pairs(
        { ChoicePicker("Colour picker", s.colourWay.name, ColourWay.entries.map { w -> w.name }, it, { n -> if (n == "Wheel") "Flow wheel" else n }) { n -> app.set { copy(colourWay = ColourWay.valueOf(n)) }; app.editor.colourWay = app.settings.colourWay } },
        { PrefPicker(app, "Resample", "general.imageInterpolation", Resample, it) },
    )
    Toggle("Open the last image", s.reopen) { app.set { copy(reopen = it) } }
    Toggle("Paste as a new layer", s.habits.pasteAsLayer) { app.habit { copy(pasteAsLayer = it) } }
}

private val Resample = linkedMapOf(
    "bicubicAutomatic" to "Automatic", "bicubicSmoother" to "Smoother", "bicubicSharper" to "Sharper", "bicubic" to "Bicubic", "bilinear" to "Bilinear", "nearestNeighbor" to "Hard edges",
)

@Composable
private fun Look(app: App) {
    val p = LocalPalette.current
    val s = app.settings
    Heading("Colour theme")
    Grid(listOf("dark" to "Studio dark", "light" to "Studio light", "system" to "Sync with System"), 3) { (id, name), m -> Choice(name, m, on = s.theme == id) { app.set { copy(theme = id) } } }
    Heading("Around the picture")
    val now = s.around ?: if (p.light) Greys[3] else Greys[1]
    Grid(Greys, 4, 4.dp) { g, m -> Around(now, g, "Grey ${Greys.indexOf(g) + 1}", m) { app.set { copy(around = g) } } }
    if (s.anyAround) ColourField(app.editor, "Another colour", Color(0xFF000000L or now.toLong()), Modifier.fillMaxWidth()) { c -> app.set { copy(around = c.toArgb() and 0xFFFFFF) } }
    Toggle("Plain grey only, so colours look right", !s.anyAround) { on -> app.set { copy(anyAround = !on, around = if (on) null else around) } }
    Heading("Text")
    ChoicePicker("Size", Sizes.entries.minBy { kotlin.math.abs(it.value - s.textSize) }.key, Sizes.keys.toList(), Modifier.fillMaxWidth(.5f)) { n -> app.set { copy(textSize = Sizes.getValue(n)) } }
}

private val Sizes = linkedMapOf("Small" to .9f, "Standard" to 1f, "Large" to 1.12f, "Very large" to 1.25f)

@Composable
private fun Bars(app: App) {
    val h = app.settings.habits
    Heading("Tools")
    Grid(listOf(false to "Tools on the left", true to "Tools on the right"), 2) { (right, name), m -> Choice(name, m, on = h.toolsRight == right) { app.habit { copy(toolsRight = right) } } }
    Toggle("Names under the icons", h.toolNames) { app.habit { copy(toolNames = it) } }
    Toggle("Edge sliders when the bar is minimised", h.edgeSliders) { app.habit { copy(edgeSliders = it) } }
    Toggle("Haptic tick when sliding over tools", h.ticks) { app.habit { copy(ticks = it) } }
    Heading("Right panel")
    Toggle("Open with the last panel", app.settings.lastPanel) { app.set { copy(lastPanel = it) } }
    Toggle("Minimise when drawing starts", h.minimiseOnDraw) { app.habit { copy(minimiseOnDraw = it) } }
    Heading("Focus mode")
    Toggle("Four finger tap", h.fourFingerFocus) { app.habit { copy(fourFingerFocus = it) } }
    Toggle("Keep the quick ring", h.ringInFocus) { app.habit { copy(ringInFocus = it) } }
}

@Composable
private fun Workspace(app: App) {
    val s = app.settings
    ChoicePicker("Start with", s.workspace, listOf("Essentials", "Painting", "Photography"), Modifier.fillMaxWidth(.5f)) { w -> app.set { copy(workspace = w) }; app.startWorkspace(true) }
    Toggle("Remember panel places", s.lastPanel) { app.set { copy(lastPanel = it) } }
    Toggle("Narrow tool bar", s.habits.narrowTools) { app.habit { copy(narrowTools = it) } }
    Pairs(
        { Choice("Reset Workspace", it) { app.startWorkspace(true); app.habit { copy(narrowTools = false, toolsRight = false, toolNames = true, hiddenGroups = emptySet(), locked = false) }; app.editor.say("The panels are back where they were at first") } },
        { Choice("Lock Workspace", it, on = s.habits.locked) { app.habit { copy(locked = !locked) } } },
    )
}

@Composable
private fun Fingers(app: App) {
    val h = app.settings.habits
    Heading("Fingers")
    Toggle("Pinch to zoom", h.pinch) { app.habit { copy(pinch = it) } }
    Toggle("Twist to turn", h.twist) { app.habit { copy(twist = it) } }
    Toggle("Swipe three fingers down: cut, copy, paste", h.swipeClipboard) { app.habit { copy(swipeClipboard = it) } }
    Heading("Undo")
    Toggle("Two finger tap undoes", h.twoFingerUndo) { app.habit { copy(twoFingerUndo = it) } }
    Toggle("Three finger tap redoes", h.threeFingerRedo) { app.habit { copy(threeFingerRedo = it) } }
}

@Composable
private fun Holding(app: App) {
    val h = app.settings.habits
    Heading("Hold")
    Pairs(
        { ChoicePicker("Hold a tool", if (h.toolWindow) "Tool window" else "Nothing", listOf("Tool window", "Nothing"), it, { n -> n }) { n -> app.habit { copy(toolWindow = n == "Tool window") } } },
        { ChoicePicker("Hold the canvas", h.rest.name, Rest.entries.map { r -> r.name }, it, { n -> Rest.valueOf(n).label }) { n -> app.habit { copy(rest = Rest.valueOf(n)) } } },
        { ChoicePicker("Draw, then hold", if (h.holdToSnap) "Snap to shape" else "Nothing", listOf("Snap to shape", "Nothing"), it, { n -> n }) { n -> app.habit { copy(holdToSnap = n != "Nothing") } } },
    )
    ValueSlider("Hold time", (h.restTime * 10).roundToInt() / 10f, .2f..1f, Modifier.fillMaxWidth(), text = { "${(it * 10).roundToInt() / 10f} s" }) { app.habit { copy(restTime = (it * 10).roundToInt() / 10f) } }
}

@Composable
private fun ToolsPage(app: App) {
    val h = app.settings.habits
    Toggle("Show tool names on hold", h.nameWhileSliding) { app.habit { copy(nameWhileSliding = it) } }
    Toggle("Zoom with two fingers", h.pinch) { app.habit { copy(pinch = it) } }
    Toggle("Scroll past the edge", h.overscroll) { app.habit { copy(overscroll = it) } }
    val snap = "tools.snapVectorToolsAndTransformsToPixelGrid"
    Toggle("Snap vector tools to pixels", PrefsOf(app).on(snap)) { PrefsOf(app).put(snap, it) }
    Choice("Edit Toolbar", Modifier.fillMaxWidth(.5f)) { app.settingsPage = "Menus and Toolbar" }
}

@Composable
private fun Notices(app: App) {
    val s = app.settings
    Toggle("When a long job ends", s.ding) { app.set { copy(ding = it) }; if (it) app.device.ding() }
    Toggle("When memory runs low", s.warnLow) { app.set { copy(warnLow = it) } }
}

@Composable
private fun HistoryLog(app: App) {
    val s = app.settings
    val names = linkedMapOf("off" to "Off", "sessions" to "Opened and saved pictures", "steps" to "Every step")
    ChoicePicker("Write down", s.history, names.keys.toList(), Modifier.fillMaxWidth(), names::getValue) { h -> app.set { copy(history = h) } }
    Pairs(
        { Choice("Export log", it) { app.exportLog() } },
        { Choice("Clear", it) { app.files.clearLog(); app.editor.say("The log is empty") } },
    )
}

@Composable
private fun FilesPage(app: App) {
    PrefPicker(app, "PSD for other apps", "fileHandling.maximizePsdCompatibility", linkedMapOf("ask" to "Best match", "always" to "Best match, always", "never" to "Smaller file"), Modifier.fillMaxWidth())
    Note("The app saves the picture with all its layers shortly after each change, while you keep working.")
}

@Composable
private fun FormatsPage(app: App) {
    Heading("File formats in Save As")
    val all = SaveAsTask.Formats.filterKeys { it != SaveAsTask.GALLERY }
    val now = app.settings.formats.ifEmpty { all.keys }
    Grid(all.entries.toList(), 3) { (id, name), m -> Choice(name, m, on = id in now, side = 6.dp) { app.set { copy(formats = (if (id in now) now - id else now + id).let { if (it.size == all.size) emptySet() else it }) } } }
}

@Composable
private fun ExportPage(app: App) {
    val s = app.settings
    Pairs(
        { ChoicePicker("Quick export", s.quickFormat, listOf("png", "jpg", "webp", "tiff", "psd", "pdf"), it, { f -> if (f == "webp") "WebP" else f.uppercase() }) { f -> app.set { copy(quickFormat = f) } } },
        { ChoicePicker("Place", s.place, listOf("Pictures", "Download"), it) { f -> app.set { copy(place = f) } } },
    )
    Toggle("Convert to sRGB", s.exportSrgb) { app.set { copy(exportSrgb = it) } }
    Toggle("Ask where to save", s.askWhere) { app.set { copy(askWhere = it) } }
    Toggle("Add contact details", s.contact) { app.set { copy(contact = it) } }
}

@Composable
private fun Memory(app: App) {
    val total = app.device.memory()?.second ?: (8L shl 30)
    Heading("Memory")
    val most = (total / 3 shr 20).toFloat().coerceAtLeast(1024f)
    ValueSlider("Memory for each image", app.limitMb.toFloat().coerceAtMost(most), 512f..most, Modifier.fillMaxWidth(), text = { gb(it.toLong() shl 20) }) { PrefsOf(app).put(MEMORY, JsonPrimitive((it / 128).roundToInt() * 128)) }
    val states = "performance.historyStates"
    ValueSlider("History states", PrefsOf(app).number(states), 5f..200f, Modifier.fillMaxWidth(), text = { it.roundToInt().toString() }) { PrefsOf(app).put(states, JsonPrimitive(it.roundToInt())) }
    Note("${((total + (512L shl 20)) shr 30)} GB tablet. This limit holds up to ${app.limitMb / 48} full layers of a 12-megapixel photo. Undo steps share the same memory.")
    Heading("When an image is too big")
    Grid(listOf("smaller" to "Offer a smaller copy", "ask" to "Ask each time"), 2) { (id, name), m -> Choice(name, m, on = app.settings.bigPicture == id) { app.set { copy(bigPicture = id) } } }
}

@Composable
private fun Speed(app: App) {
    Heading("Speed")
    val light = "performance.lowResolutionPreviews"
    Toggle("Lighter previews of large pictures", PrefsOf(app).on(light)) { PrefsOf(app).put(light, it) }
    Toggle("Warn before adding a layer", app.settings.warnLayer) { app.set { copy(warnLayer = it) } }
    Heading("While you draw")
    Toggle("Record time-lapse", app.settings.lapse) { app.set { copy(lapse = it) } }
}

@Composable
private fun Storage(app: App) {
    var round by remember { mutableStateOf(0) }
    var now by remember { mutableStateOf<Pair<Long, Long>?>(null) }
    LaunchedEffect(round) { now = withContext(Dispatchers.Default) { app.device.storage() } }
    Pairs(
        { Choice("Tablet storage", it, on = true) {} },
        { Choice(now?.let { n -> "Free: ${gb(n.first)}" } ?: "Measuring", it) { round++ } },
    )
    now?.let { Note("brushFlow uses ${gb(it.second)} for your pictures and its working files.") }
    Choice("Clear now", Modifier.fillMaxWidth(.5f)) {
        app.editor.run {
            val n = app.files.clearPassing()
            withContext(Dispatchers.Main) { round++; app.editor.say("Cleared ${gb(n)} of working files. Your pictures are untouched") }
        }
    }
}

/** Bytes as a person reads them. */
private fun gb(n: Long) = if (n < 1L shl 30) "${n shr 20} MB" else "${(n * 100 / (1L shl 30)) / 100f} GB"

@Composable
private fun Gamut(app: App) {
    val part = "transparencyAndGamut"
    val prefs = PrefsOf(app)
    Pairs(
        { PrefPicker(app, "Grid size", "$part.gridSize", linkedMapOf("none" to "None", "small" to "Small", "medium" to "Medium", "large" to "Large"), it) },
        { PrefPicker(app, "Colours", "$part.gridColors", linkedMapOf("light" to "Light", "medium" to "Medium", "dark" to "Dark"), it) },
    )
    ValueSlider("Warning opacity", prefs.number("$part.gamutWarningOpacity"), 0f..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}%" }) { prefs.put("$part.gamutWarningOpacity", JsonPrimitive(it.roundToInt())) }
    ColourField(app.editor, "Warning colour", colourOf(prefs.word("$part.gamutWarningColor")) ?: Color.Gray, Modifier.fillMaxWidth()) { c -> prefs.put("$part.gamutWarningColor", c.hex) }
}

@Composable
private fun Units(app: App) {
    val s = app.settings
    Pairs(
        { ChoicePicker("Rulers", s.rulerUnit.name, RulerUnit.entries.map { u -> u.name }, it, { n -> RulerNames.getValue(RulerUnit.valueOf(n)) }) { n -> app.set { copy(rulerUnit = RulerUnit.valueOf(n)) }; app.editor.rulers.set { copy(unit = RulerUnit.valueOf(n)) } } },
        { NumberField("Print", s.printDpi.toFloat(), it, "ppi") { n -> if (n >= 1) app.set { copy(printDpi = n.roundToInt()) } } },
    )
    Toggle("Show rulers on zoom", s.habits.rulersOnZoom) { app.habit { copy(rulersOnZoom = it) } }
}

private val RulerNames = mapOf(RulerUnit.Px to "Pixels", RulerUnit.Mm to "Millimetres", RulerUnit.Cm to "Centimetres", RulerUnit.In to "Inches", RulerUnit.Pt to "Points", RulerUnit.Percent to "Percent")

@Composable
private fun GuidesPage(app: App) {
    val h = app.settings.habits
    Heading("New guides")
    val now = colourOf(h.guideColour)!!.toArgb() and 0xFFFFFF
    fun pick(c: String) {
        app.habit { copy(guideColour = c) }
        PrefsOf(app).put("guidesGridAndSlices.guideColor", c)
    }
    Grid(listOf("#4a9fe3" to "Blue", "#45b3b6" to "Teal", "#dc6bb0" to "Pink", "#ffc53d" to "Yellow"), 4, 4.dp) { (c, name), m -> Around(now, colourOf(c)!!.toArgb() and 0xFFFFFF, name, m) { pick(c) } }
    Heading("Grid")
    ChoicePicker("Grid line every", h.gridSize.roundToInt().toString(), listOf("25", "50", "100", "120", "200", "400"), Modifier.fillMaxWidth(.5f), { "$it px" }) { n ->
        app.habit { copy(gridSize = n.toFloat()) }
        app.editor.guide.set { copy(size = n.toFloat()) }
    }
    Toggle("Smart guides", h.smartGuides) { app.habit { copy(smartGuides = it) } }
}

private class PlugIn(val id: String, val name: String, val path: String)

@Composable
private fun Plugins(app: App) {
    var all by remember { mutableStateOf<List<PlugIn>>(emptyList()) }
    LaunchedEffect(app.settings.plugins) {
        val found = app.editor.ask { app.editor.engine.command("plugin.list") }?.jsonObject?.get("plugins")?.jsonArray.orEmpty().map { it.jsonObject }
        fun Map<String, JsonElement>.word(k: String) = (this[k] as? JsonPrimitive)?.content.orEmpty()
        all = found.map { PlugIn(it.word("id"), it.word("name").ifEmpty { it.word("id") }, it.word("path")) }
    }
    Heading("Installed: ${all.size}")
    for (one in all) Pairs(
        { Choice(one.name, it) { app.editor.command("plugin.run", one("id", one.id)) } },
        { Choice("Remove", it) {
            app.editor.command("plugin.remove", { withContext(Dispatchers.Main) { app.set { copy(plugins = plugins.filter { p -> p != one.path && !p.endsWith("${one.id}.wasm") }) } } }) { put("id", one.id) }
        } },
    )
    Choice("Install Plug-in", Modifier.fillMaxWidth(.5f)) { app.add("plugin.install") { copy(plugins = plugins - it + it) } }
    Note("Plug-ins are PhotoCraft .wasm files. They run closed off from your files and the internet.")
}

@Composable
private fun Fonts(app: App) {
    Heading("Your fonts: ${app.settings.fonts.size}")
    for (f in app.settings.fonts) Pairs(
        { Choice(f.substringAfterLast('/'), it) {} },
        { Choice("Remove", it) { app.set { copy(fonts = fonts - f) }; app.editor.say("The font is gone after the next start") } },
    )
    Choice("Add a font", Modifier.fillMaxWidth(.5f)) { app.add("brushflow.addFont") { copy(fonts = fonts - it + it) } }
}

@Composable
private fun Enhanced(app: App) = Toggle("Haptic feedback", app.settings.habits.ticks) { app.habit { copy(ticks = it) } }

@Composable
private fun RawPage(app: App) {
    val names = RawTask.Presets.map { it.first }
    val now = app.settings.raw
    val shown = if (now.isEmpty()) "As taken" else names.firstOrNull { RawTask.preset(it) == now } ?: "My settings"
    ChoicePicker("Raw Develop starts", shown, listOf("As taken") + names, Modifier.fillMaxWidth(), { it }) { n -> app.editor.keepRaw(if (n == "As taken") emptyMap() else RawTask.preset(n)) }
    Note("Raw Develop can keep any settings as its start: open it, set them, and pick Presets, Always start with this.")
    Pairs(
        { Choice("Load Settings", it) {
            app.editor.readText { t ->
                val read = runCatching { EngineJson.parseToJsonElement(t).jsonObject }.getOrNull()
                if (read == null) app.editor.say("This file holds no Raw Develop settings") else app.editor.keepRaw(read)
            }
        } },
        { Choice("Save Settings", it) { app.editor.writeText("Raw settings.json", EngineJson.encodeToString(now)) } },
    )
}

@Composable
private fun Licences() {
    val p = LocalPalette.current
    var text by remember { mutableStateOf(emptyList<String>()) }
    LaunchedEffect(Unit) { text = Res.readBytes("files/notices.txt").decodeToString().split("\n\n") }
    Label("brushFlow uses open source software. Each part stays under its own licence.", size = 15, lines = 4)
    for (t in text) Label(t.trim(), size = 13, colour = p.secondary, lines = Int.MAX_VALUE)
}

@Composable
private fun Note(text: String) = Label(text, size = 13, colour = LocalPalette.current.secondary, lines = 6)
