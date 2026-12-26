package app.brushflow.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.editor.ChoicePicker
import app.brushflow.editor.NumberField
import app.brushflow.editor.Pairs
import app.brushflow.editor.TopBar
import app.brushflow.engine.imageOf
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.MainButton
import app.brushflow.ui.Strong
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.util.stamp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import kotlin.math.roundToInt

/** Something done with many files. [least] files are needed. [makes] a new picture, or files. */
enum class FileJob(val title: String, val about: String, val id: String, val go: String, val least: Int = 1, val makes: Boolean = false) {
    Batch("Batch", "Process many images at once", "file.automate.batch", "Run"),
    Processor("Image Processor", "One size and format for many images", "file.scripts.imageProcessor", "Run"),
    Sheet("Contact Sheet II", "Small pictures on pages", "file.automate.contactSheetII", "Make", makes = true),
    Merge("Photomerge", "Joins photos to one wide picture", "file.automate.photomerge", "Join", 2, true),
    Hdr("Merge to HDR Pro", "Joins photos of different brightness", "file.automate.mergeToHdrPro", "Merge", 2, true),
    Stack("Load Files into Stack", "One layer for each file", "file.scripts.loadFilesIntoStack", "Load", 1, true),
    Statistics("Statistics", "One picture from many of the same place", "file.scripts.statistics", "Make", 2, true),
    Lens("Lens Correction", "Straightens what the lens bent", "file.automate.lensCorrection", "Run"),
    Events("Script Events Manager", "Actions that run by themselves", "file.scripts.scriptEventsManager", "", 0),
}

/** What the job screen holds: the files, the job and its settings. */
@Stable
class Jobs(private val app: App) {
    var job by mutableStateOf(FileJob.Batch)
    var files by mutableStateOf<List<Picked>>(emptyList())
    val small = mutableStateMapOf<String, Pair<ImageBitmap, Pair<Int, Int>>>()
    var inside by mutableStateOf(false)

    var actions by mutableStateOf<List<Pair<String, String>>>(emptyList())
    var set by mutableStateOf("")
    var action by mutableStateOf("")
    var place by mutableStateOf("New folder")
    var names by mutableStateOf("Name")
    var exists by mutableStateOf("Keep both")
    var format by mutableStateOf("jpg")
    var quiet by mutableStateOf(true)
    var log by mutableStateOf(true)

    var quality by mutableStateOf(90f)
    var width by mutableStateOf(2048f)
    var height by mutableStateOf(2048f)
    var srgb by mutableStateOf(true)
    var columns by mutableStateOf(4f)
    var rows by mutableStateOf(5f)
    var page by mutableStateOf("A4")
    var gap by mutableStateOf(6f)
    var caption by mutableStateOf(true)
    var layout by mutableStateOf("auto")
    var blend by mutableStateOf(true)
    var vignette by mutableStateOf(true)
    var fill by mutableStateOf(false)
    var depth by mutableStateOf("32")
    var exposure by mutableStateOf(0f)
    var ghosts by mutableStateOf(true)
    var align by mutableStateOf(true)
    var smart by mutableStateOf(false)
    var mode by mutableStateOf("median")
    var events by mutableStateOf<List<String>>(emptyList())
    var event by mutableStateOf("openDocument")

    fun add(more: List<Picked>) {
        files = (files + more).distinctBy { it.path }
        app.editor.run {
            for (f in more) if (f.path !in small) app.device.photo(f.path, 480)?.let { (argb, w, h) ->
                val bytes = ByteArray(w * h * 4) { i -> (argb[i / 4] shr if (i % 4 == 3) 24 else 16 - i % 4 * 8).toByte() }
                val size = app.device.size(f.path) ?: (w to h)
                val image = imageOf(bytes, w, h)
                withContext(Dispatchers.Main) { small[f.path] = image to size }
            }
        }
    }

    fun read() = app.editor.run {
        val all = app.editor.engine.command("actions.list").jsonObject["actions"]?.jsonArray.orEmpty().map { it.jsonObject }
            .map { a -> a["set"]?.jsonPrimitive?.contentOrNull.orEmpty() to a.getValue("name").jsonPrimitive.content }
        val told = app.editor.engine.command("file.scripts.scriptEventsManager").jsonObject["bindings"]?.jsonArray.orEmpty().map { it.jsonObject }
            .map { b -> "${Events[b["event"]?.jsonPrimitive?.contentOrNull] ?: ""}: ${b["name"]?.jsonPrimitive?.contentOrNull ?: "Action"}" }
        withContext(Dispatchers.Main) {
            actions = all
            events = told
            if (all.none { it.first == set && it.second == action }) all.firstOrNull()?.let { set = it.first; action = it.second }
        }
    }.let {}

    private fun JsonObjectBuilder.action() {
        put("action", action)
        if (set.isNotEmpty()) put("set", set)
    }

    /** What the engine is asked to do with the [files], writing into the folder [out]. */
    private fun params(out: String, log: String): JsonObject = buildJsonObject {
        fun input(key: String) = putJsonArray(key) { files.forEach { add(it.path) } }
        when (job) {
            FileJob.Batch -> {
                input("input")
                action()
                put("output", out)
                put("format", format)
                put("naming", when (names) { "Name and number" -> "{name} {serial:3}"; "Date and name" -> "{yyyymmdd} {name}"; else -> "{name}" } + ".{ext}")
                put("suppressWarnings", quiet)
                if (this@Jobs.log) put("errorLog", log)
            }
            FileJob.Processor -> {
                input("input")
                put("output", out)
                put("format", format)
                put("quality", (quality * .12f).roundToInt())
                put("width", width.roundToInt())
                put("height", height.roundToInt())
                put("convertToSrgb", srgb)
            }
            FileJob.Lens -> {
                input("input")
                put("output", out)
                put("format", if (format == "tiff") "tif" else if (format in listOf("jpg", "png", "psd")) format else "same")
            }
            FileJob.Sheet -> {
                input("input")
                val (w, h) = Pages.getValue(page)
                put("units", "mm")
                put("width", w)
                put("height", h)
                put("resolution", 300)
                put("columns", columns.roundToInt())
                put("rows", rows.roundToInt())
                put("autoSpacing", false)
                put("horizontal", gap)
                put("vertical", gap)
                put("caption", caption)
            }
            FileJob.Merge -> {
                input("paths")
                put("layout", layout)
                put("blend", blend)
                put("vignetteRemoval", vignette)
                put("contentAwareFill", fill)
            }
            FileJob.Hdr -> {
                input("paths")
                put("mode", depth)
                put("align", align)
                put("removeGhosts", ghosts)
                put("exposure", exposure)
            }
            FileJob.Stack -> {
                input("paths")
                put("align", align && files.size > 1)
                put("createSmartObject", smart)
            }
            FileJob.Statistics -> {
                input("input")
                put("mode", mode)
                put("align", align)
            }
            FileJob.Events -> Unit
        }
    }

    fun run() {
        if (files.size < job.least) return app.editor.say(if (files.isEmpty()) "Add images first" else "${job.title} needs at least ${job.least} images")
        if (job == FileJob.Batch && action.isEmpty()) return app.editor.say("Pick an action first")
        val now = job
        val detail = "${files.size} ${if (files.size == 1) "image" else "images"}"
        if (now.makes) return app.make(now.title, detail, now.id, params("", ""))
        val out = app.files.passingFolder("batch")
        val note = app.files.passing("Batch errors.txt")
        var stopped = false
        app.busy = App.Busy(now.title, detail) { stopped = true; app.busy = null }
        app.editor.run {
            try {
                val r = app.editor.engine.command(now.id, params(out, note)).jsonObject
                val wrong = r["errors"]?.jsonArray.orEmpty()
                if (stopped) return@run
                val made = app.files.inside(out)
                val folder = if (place == "New folder") "${now.title} ${stamp().replace(':', '.')}" else ""
                var where = ""
                if (place == "In the gallery") for (f in made) app.adopt(f) else {
                    for (f in made) where = app.device.keep(f, app.settings.place, folder, exists == "Replace")
                    if (log && wrong.isNotEmpty()) app.device.keep(note, "Download", folder)
                }
                withContext(Dispatchers.Main) {
                    val good = "${made.size} ${if (made.size == 1) "image is" else "images are"} in ${where.ifEmpty { "the gallery" }}"
                    app.editor.say(if (wrong.isEmpty()) good else "$good. ${wrong.size} didn't work: ${wrong.first().reason()}")
                }
            } finally {
                withContext(Dispatchers.Main) { if (!stopped) app.busy = null }
            }
        }
    }

    private fun JsonElement.reason() = ((this as? JsonObject)?.let { it["error"] ?: it["message"] } as? JsonPrimitive)?.contentOrNull ?: toString()

    /** Keeps the chosen action as a small file that runs it on other images. */
    fun droplet() {
        if (action.isEmpty()) return app.editor.say("Pick an action first")
        app.links.keep("$action.pcdroplet", "file.automate.createDroplet", buildJsonObject { action(); put("name", action) })
    }

    fun openDroplet() = app.device.pickFile { p ->
        if (files.isEmpty()) return@pickFile app.editor.say("Add images first")
        app.editor.run {
            val out = app.files.passingFolder("batch")
            app.editor.engine.command("file.automate.runDroplet", buildJsonObject { put("droplet", p.path); put("output", out); putJsonArray("input") { files.forEach { add(it.path) } } })
            val all = app.files.inside(out)
            val where = all.map { app.device.keep(it, app.settings.place) }.lastOrNull()
            withContext(Dispatchers.Main) { app.editor.say(if (where == null) "The droplet made no files" else "${all.size} images are in $where") }
        }
    }

    fun addEvent() = app.editor.command("file.scripts.scriptEventsManager", { read() }) {
        put("enabled", true)
        putJsonObject("add") {
            put("event", event)
            put("name", action)
            putJsonArray("steps") { addJsonObject { put("command", "actions.play"); putJsonObject("params") { action() } } }
        }
    }

    fun removeEvent(i: Int) = app.editor.command("file.scripts.scriptEventsManager", { read() }) { put("remove", i) }

    companion object {
        val Pages = linkedMapOf("A4" to (210 to 297), "A4 lying" to (297 to 210), "A3" to (297 to 420), "A5" to (148 to 210), "Letter" to (216 to 279), "Square" to (210 to 210))
        val Events = linkedMapOf("newDocument" to "New image", "openDocument" to "Open", "saveDocument" to "Save", "closeDocument" to "Close", "print" to "Print", "export" to "Export", "everything" to "Everything")
    }
}

/** Many images on the left, what happens to them on the right. */
@Composable
fun JobsScreen(app: App, upright: Boolean) {
    val j = app.jobs
    LaunchedEffect(Unit) { j.read() }
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        TopBar(j.job.title, j.job.about, Lines.LayoutGrid, "Gallery", { app.back() }) {}
        if (upright) Column(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
            Chosen(app, j, 3, Modifier.fillMaxWidth().weight(1f))
            Settings(j, Modifier.fillMaxWidth().weight(1f), true)
        } else Row(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
            Chosen(app, j, 3, Modifier.weight(1f).fillMaxHeight())
            Settings(j, Modifier.width(320.dp).fillMaxHeight(), false)
        }
    }
}

@Composable
private fun Chosen(app: App, j: Jobs, columns: Int, modifier: Modifier) = Column(modifier.clip(RoundedCornerShape(23.dp)).background(LocalPalette.current.panel).padding(16.dp), Arrangement.spacedBy(14.dp)) {
    val p = LocalPalette.current
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Label("${j.files.size} ${if (j.files.size == 1) "image" else "images"} chosen", Modifier.weight(1f), 18, Strong)
        if (j.files.isNotEmpty()) Choice("Remove all", side = 16.dp) { j.files = emptyList() }
        Choice("Add images", icon = Lines.Plus, side = 16.dp) { app.device.pickMany(j::add) }
        Choice("Choose a folder", side = 16.dp) { app.device.pickFolder(j.inside, j::add) }
    }
    if (j.files.isEmpty()) Box(Modifier.fillMaxSize(), Alignment.Center) { Label("Add the images this job shall work on. The originals stay as they are.", size = 15, colour = p.secondary, lines = 3) }
    else LazyVerticalGrid(GridCells.Fixed(columns), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        items(j.files, { it.path }) { f ->
            val s = j.small[f.path]
            Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(3.dp)) {
                Box(Modifier.fillMaxWidth().padding(bottom = 6.dp).aspectRatio(217 / 166f).clip(RoundedCornerShape(16.dp)).background(p.control), Alignment.Center) {
                    if (s != null) Image(s.first, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) else Label(f.name.substringAfterLast('.').uppercase(), size = 20, weight = Strong, colour = p.secondary)
                    IconButton(Lines.X, "Leave ${f.name} out", Modifier.align(Alignment.TopEnd)) { j.files -= f }
                }
                Label(f.name.substringBeforeLast('.'), size = 15, weight = FontWeight.SemiBold)
                Label(s?.second?.let { "${it.first} × ${it.second}" } ?: "Opens when the job runs", size = 13, colour = p.secondary)
            }
        }
    }
}

@Composable
private fun Settings(j: Jobs, modifier: Modifier, upright: Boolean) = Column(modifier.clip(RoundedCornerShape(23.dp)).background(LocalPalette.current.panel).padding(horizontal = 14.dp, vertical = 16.dp), Arrangement.spacedBy(12.dp)) {
    Label("What to do", Modifier.padding(horizontal = 4.dp), 18, Strong)
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(9.dp)) {
        when (j.job) {
            FileJob.Batch -> {
                ActionPick(j)
                Where(j, true)
                Heading("Options")
                Toggle("Include folders inside", j.inside) { j.inside = it }
                Toggle("Skip colour warnings", j.quiet) { j.quiet = it }
                Toggle("Log errors to a file", j.log) { j.log = it }
                Pairs({ Choice("Create Droplet", it) { j.droplet() } }, { Choice("Run a droplet", it) { j.openDroplet() } })
            }
            FileJob.Processor -> {
                Pairs(
                    { FormatPick("Save as", j, it) }, { NumberField("Quality", j.quality, it, "%") { v -> j.quality = v.coerceIn(1f, 100f) } },
                    { NumberField("Fit width", j.width, it, "px") { v -> if (v >= 1) j.width = v } }, { NumberField("Fit height", j.height, it, "px") { v -> if (v >= 1) j.height = v } },
                )
                Toggle("Convert to sRGB", j.srgb) { j.srgb = it }
                Where(j, false)
            }
            FileJob.Sheet -> {
                Pairs(
                    { NumberField("Columns", j.columns, it) { v -> j.columns = v.coerceIn(1f, 20f) } }, { NumberField("Rows", j.rows, it) { v -> j.rows = v.coerceIn(1f, 20f) } },
                    { ChoicePicker("Page", j.page, Jobs.Pages.keys.toList(), it, { n -> n }) { n -> j.page = n } }, { NumberField("Gap", j.gap, it, "mm") { v -> j.gap = v.coerceIn(0f, 50f) } },
                )
                Toggle("File name under each", j.caption) { j.caption = it }
            }
            FileJob.Merge -> {
                ChoicePicker("Layout", j.layout, listOf("auto", "perspective", "cylindrical", "spherical", "collage", "reposition"), Modifier.fillMaxWidth(), { if (it == "auto") "Automatic" else it.replaceFirstChar(Char::uppercase) }) { j.layout = it }
                Toggle("Blend images together", j.blend) { j.blend = it }
                Toggle("Remove vignette", j.vignette) { j.vignette = it }
                Toggle("Fill empty edges", j.fill) { j.fill = it }
            }
            FileJob.Hdr -> {
                ChoicePicker("Depth", j.depth, listOf("32", "16", "8"), Modifier.fillMaxWidth(), { "$it bit" }) { j.depth = it }
                ValueSlider("Exposure", if (j.depth == "32") 0f else j.exposure, -5f..5f, Modifier.fillMaxWidth(), text = { ((it * 10).roundToInt() / 10f).toString() }) { if (j.depth != "32") j.exposure = it }
                Toggle("Remove ghosts", j.ghosts) { j.ghosts = it }
                Toggle("Line up photos", j.align) { j.align = it }
            }
            FileJob.Stack -> {
                Toggle("Line up photos", j.align) { j.align = it }
                Toggle("Make one smart object", j.smart) { j.smart = it }
            }
            FileJob.Statistics -> {
                ChoicePicker("Stack Mode", j.mode, listOf("median", "mean", "maximum", "minimum", "range", "summation", "variance", "standardDeviation", "skewness", "kurtosis", "entropy"), Modifier.fillMaxWidth()) { j.mode = it }
                Label("Median clears moving people from photos taken on a tripod.", size = 13, colour = LocalPalette.current.secondary, lines = 3)
                Toggle("Line up photos", j.align) { j.align = it }
            }
            FileJob.Lens -> {
                Label("Each photo is corrected with the profile of its own camera and lens.", size = 13, colour = LocalPalette.current.secondary, lines = 3)
                Where(j, false)
            }
            FileJob.Events -> {
                ActionPick(j)
                ChoicePicker("Runs at", j.event, Jobs.Events.keys.toList(), Modifier.fillMaxWidth(), Jobs.Events::getValue) { j.event = it }
                Choice("Add", Modifier.fillMaxWidth()) { j.addEvent() }
                if (j.events.isNotEmpty()) Heading("In use")
                j.events.forEachIndexed { i, n -> Row(verticalAlignment = Alignment.CenterVertically) { Label(n, Modifier.weight(1f).padding(horizontal = 4.dp), 15); IconButton(Lines.X, "Remove $n") { j.removeEvent(i) } } }
            }
        }
        Heading("Other jobs")
        Grid(FileJob.entries.filter { it != j.job }, if (upright) 4 else 2) { o, m -> Choice(o.title, m, side = 6.dp) { j.job = o } }
    }
    if (j.job.go.isNotEmpty()) MainButton(if (j.files.isEmpty()) j.job.go else "${j.job.go} ${if (j.job.makes) "from" else "on"} ${j.files.size} ${if (j.files.size == 1) "image" else "images"}", modifier = Modifier.fillMaxWidth(), enabled = j.files.size >= j.job.least) { j.run() }
}

@Composable
private fun ActionPick(j: Jobs) {
    val sets = j.actions.map { it.first }.distinct()
    fun name(s: String) = s.ifEmpty { "My actions" }
    if (j.actions.isEmpty()) Label("There are no actions yet. Record one in the Actions panel, or bring the built-in ones there.", size = 13, colour = LocalPalette.current.secondary, lines = 4)
    else Pairs(
        { ChoicePicker("Set", j.set, sets, it, ::name) { s -> j.set = s; j.action = j.actions.first { a -> a.first == s }.second } },
        { ChoicePicker("Action", j.action, j.actions.filter { a -> a.first == j.set }.map { a -> a.second }, it, { n -> n }) { a -> j.action = a } },
    )
}

@Composable
private fun FormatPick(name: String, j: Jobs, m: Modifier) =
    ChoicePicker(name, j.format, listOf("jpg", "png", "psd", "tiff", "webp"), m, { if (it == "jpg") "JPEG" else if (it == "webp") "WebP" else it.uppercase() }) { j.format = it }

@Composable
private fun Where(j: Jobs, batch: Boolean) {
    Heading("Where to save")
    val all = buildList<@Composable (Modifier) -> Unit> {
        add { ChoicePicker("Destination", j.place, listOf("New folder", "brushFlow folder", "In the gallery"), it, { n -> n }) { n -> j.place = n } }
        if (batch) add { ChoicePicker("File names", j.names, listOf("Name", "Name and number", "Date and name"), it, { n -> n }) { n -> j.names = n } }
        add { ChoicePicker("If a file exists", j.exists, listOf("Keep both", "Replace"), it, { n -> n }) { n -> j.exists = n } }
        if (batch || j.job == FileJob.Lens) add { FormatPick("Format", j, it) }
    }
    Pairs(*all.toTypedArray())
}
