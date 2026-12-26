package app.brushflow.app

import app.brushflow.editor.hex
import app.brushflow.editor.colourOf
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import app.brushflow.editor.Editor
import app.brushflow.editor.Taper
import app.brushflow.editor.ToolPreset
import app.brushflow.editor.RulerChoice
import app.brushflow.editor.EditorLinks
import app.brushflow.engine.Engine
import app.brushflow.engine.EngineJson
import app.brushflow.menu.AppActions
import app.brushflow.menu.MenuItem
import app.brushflow.menu.MenuPages
import app.brushflow.menu.MenuRunner
import app.brushflow.util.nowMillis
import app.brushflow.util.stamp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.add
import app.brushflow.editor.Film
import app.brushflow.editor.Habits
import app.brushflow.editor.ReelNotes
import kotlin.math.roundToInt
import app.brushflow.editor.ColourWay
import app.brushflow.editor.PanelTab
import app.brushflow.editor.RulerUnit
import app.brushflow.editor.DrawGuide
import app.brushflow.editor.one
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

enum class Screen { Gallery, New, Editor, Settings, Jobs, Replay }
enum class Over { Nothing, Menu, Search }

/** What is kept beside a picture. */
@Serializable
data class Extras(val reel: ReelNotes = ReelNotes(), val hiddenFromReplay: Set<Long> = emptySet())

/** What the user chose for the whole app. */
@Serializable
data class Settings(
    val theme: String = "dark",
    /** The grey around the picture as 0xRRGGBB. Null takes the one of the theme. */
    val around: Int? = null,
    val habits: Habits = Habits(),
    val textSize: Float = 1f,
    /** Any colour can lie around the picture, not only grey. */
    val anyAround: Boolean = false,
    /** The colour panel begins with this way of choosing. */
    val colourWay: ColourWay = ColourWay.Wheel,
    /** The app begins with the picture that was open when it closed. */
    val reopen: Boolean = true,
    val lastOpen: String? = null,
    val workspace: String = "Essentials",
    val lastPanel: Boolean = true,
    val panel: PanelTab = PanelTab.Layers,
    val panelShown: Boolean = true,
    val barShown: Boolean = true,
    /** A sound when a job of more than ten seconds ends. */
    val ding: Boolean = false,
    /** Each step of the work is kept as a picture for a time-lapse, small or in 4K. */
    val lapse: Boolean = true,
    val lapse4k: Boolean = false,
    val warnLow: Boolean = true,
    val warnLayer: Boolean = true,
    val quickFormat: String = "png",
    /** The tablet's folder for finished pictures: Pictures or Download. */
    val place: String = "Pictures",
    val exportSrgb: Boolean = true,
    val askWhere: Boolean = false,
    val contact: Boolean = false,
    /** The formats Save As offers. Empty: all of them. */
    val formats: Set<String> = emptySet(),
    val bigPicture: String = "smaller",
    /** Keys by what they do, where they differ from [KeyMap.Start]. */
    val keys: Map<String, String> = emptyMap(),
    val keySets: Map<String, Map<String, String>> = emptyMap(),
    val keySet: String = "",
    val hiddenMenu: Set<String> = emptySet(),
    /** Files of plug-ins and fonts that are loaded at every start. */
    val plugins: List<String> = emptyList(),
    val fonts: List<String> = emptyList(),
    /** What Raw Develop begins with. */
    val raw: Map<String, JsonElement> = emptyMap(),
    val rulerUnit: RulerUnit = RulerUnit.Px,
    /** Pixels per inch of a new picture that has no size on paper. */
    val printDpi: Int = 300,
    val history: String = "off",
    val pinned: List<String> = emptyList(),
    val lately: List<String> = emptyList(),
    val sizes: List<CanvasSize> = emptyList(),
    val savedSizes: List<CanvasSize> = emptyList(),
    /** The rulers of each picture by its id. A picture without an entry has them off. */
    val rulers: Map<String, RulerChoice> = emptyMap(),
    /** The thinned ends of the user's own brushes. */
    val tapers: Map<String, Taper> = emptyMap(),
    val kits: List<ToolPreset> = emptyList(),
    /** Colours painted with, the last one first, and the palette in use. */
    val colours: List<String> = emptyList(),
    val palette: String? = null,
    /** The engine's own settings that the user changed, by their path. */
    val engine: Map<String, JsonElement> = emptyMap(),
    /** How the last picture was printed. */
    val print: JsonObject = JsonObject(emptyMap()),
)

/** The app around the editor: which screen is open, the pictures it keeps, and what goes in and out. */
/** Films that the tablet has to take apart for the engine. */
private val Films = setOf("mp4", "m4v", "mov", "webm", "mkv", "3gp", "avi")

/** Premultiplied RGBA on white, as ARGB. */
internal fun onWhite(px: ByteArray, count: Int) = IntArray(count) { i ->
    val a = 255 - (px[i * 4 + 3].toInt() and 255)
    fun v(c: Int) = (px[i * 4 + c].toInt() and 255) + a
    (255 shl 24) or (v(0) shl 16) or (v(1) shl 8) or v(2)
}

@Stable
class App(engine: Engine, val files: Files, val device: Device, private val scope: CoroutineScope) {
    val editor = Editor(engine, scope)
    var screen by mutableStateOf(Screen.Gallery)
        private set
    var over by mutableStateOf(Over.Nothing)
    var settingsPage by mutableStateOf("Interface")
    private var behindSettings = Screen.Gallery

    /** Null until the list has been read. */
    var works by mutableStateOf<List<Work>?>(null)
        private set
    val thumbnails = mutableStateMapOf<String, ImageBitmap>()
    private var open: Work? = null

    var settings by mutableStateOf(runCatching { EngineJson.decodeFromString<Settings>(files.settings) }.getOrDefault(Settings()))
        private set

    val lapse = Lapse(this, scope)

    fun habit(change: Habits.() -> Habits) = set { copy(habits = habits.change()) }

    /** A sentence under the ring while something long runs. */
    var busy by mutableStateOf<Busy?>(null)

    class Busy(val title: String, val detail: String, val cancel: () -> Unit)

    fun set(change: Settings.() -> Settings) {
        settings = settings.change()
        editor.habits = settings.habits
        editor.fontFiles = settings.fonts
        val text = EngineJson.encodeToString(settings)
        scope.launch(disk) { files.settings = text }
    }

    /** The tablet's screen in pixels, lying down. */
    var screenSize = 2560 to 1600

    private val disk = Dispatchers.Default.limitedParallelism(1)

    init {
        editor.habits = settings.habits
        editor.fontFiles = settings.fonts
        editor.book.tapers = settings.tapers
        editor.book.kits = settings.kits
        editor.book.keep = { set { copy(tapers = editor.book.tapers, kits = editor.book.kits) }; keepLibrary() }
        editor.run {
            editor.engine.command("brushflow.library", buildJsonObject { put("dir", files.library) })
            editor.book.read()
            editor.startPalette(settings.palette)
        }
        editor.prefs.keep = { own -> set { copy(engine = own) } }
        editor.prefs.start(settings.engine)
        editor.run {
            // A file that is gone or broken only leaves its own fonts or plug-in out.
            for (f in settings.fonts) runCatching { editor.engine.command("brushflow.addFont", one("path", f)) }
            for (f in settings.plugins) runCatching { editor.engine.command("plugin.install", one("path", f)) }
        }
        editor.colourWay = settings.colourWay
        editor.rawStart = settings.raw
        editor.keepRaw = { r -> set { copy(raw = r) }; editor.rawStart = r }
        editor.longDone = { if (settings.ding) device.ding() }
        fairMemory()
        startWorkspace()
        editor.lately = settings.colours.mapNotNull(::colourOf)
        editor.keepColours = { library ->
            set { copy(colours = editor.lately.map { it.hex }, palette = editor.paletteName) }
            if (library) keepLibrary()
        }
        editor.rulers.keep = { c -> open?.id?.let { id -> set { copy(rulers = if (c == RulerChoice()) rulers - id else rulers + (id to c)) } } }
        readWorks()
    }

    private var first = true

    /** The panels as the chosen workspace has them, or as they were left. */
    fun startWorkspace(fresh: Boolean = false) {
        val last = settings.lastPanel && !fresh
        editor.tab = if (last) settings.panel else when (settings.workspace) {
            "Painting" -> PanelTab.Brushes
            "Photography" -> PanelTab.Adjust
            else -> PanelTab.Layers
        }
        editor.panelShown = !last || settings.panelShown
        editor.barShown = !last || settings.barShown
    }

    private fun readWorks() = scope.launch(disk) {
        val all = files.works().sortedByDescending { it.changed }
        withContext(Dispatchers.Main) {
            works = all
            if (first && screen == Screen.Gallery && settings.reopen) all.firstOrNull { it.id == settings.lastOpen }?.let(::openWork)
            first = false
        }
        for (w in all) if (w.id !in thumbnails) files.thumbnail(w.id)?.let { withContext(Dispatchers.Main) { thumbnails[w.id] = it } }
    }

    // --- opening ---

    fun openWork(w: Work) = show(w.name, w) { editor.open(files.path(w.id), "${w.name}.pcraft") }

    /** Opens a picture from outside as a new one in the gallery. The original stays as it is. */
    fun bring(p: Picked) = show(p.name.substringBeforeLast('.'), null) { editor.open(p.path, p.name) }

    fun create(s: CanvasSize, how: NewCanvas) {
        set { copy(sizes = (listOf(s) + sizes).distinctBy { it.name to (it.width to it.height) }.take(12)) }
        val moves = animates
        animates = false
        show(s.name, null, moves) { editor.create(how.name.trim().ifEmpty { "Untitled" }, s.width, s.height, how.params(s)) }
    }

    /** The next new canvas is meant for an animation. */
    var animates by mutableStateOf(false)
        private set

    fun newAnimation() {
        new()
        animates = true
    }

    private fun show(name: String, w: Work?, moves: Boolean = false, start: () -> Job) {
        val before = saveNow()
        scope.launch {
            before?.join()
            open = null
            editor.rulers.load(w?.let { settings.rulers[it.id] } ?: RulerChoice(unit = settings.rulerUnit, guide = DrawGuide(size = settings.habits.gridSize)))
            screen = Screen.Editor
            start().join()
            val p = editor.picture
            if (p == null) {
                screen = Screen.Gallery
                return@launch
            }
            open = w ?: Work("w${nowMillis()}", p.name.ifBlank { name }, p.width, p.height, p.layers.size)
            set { copy(lastOpen = open?.id) }
            val kept = w?.let { withContext(disk) { files.extra(it.id) } }?.let { runCatching { EngineJson.decodeFromString<Extras>(it) }.getOrNull() } ?: Extras()
            editor.hiddenFromReplay = kept.hiddenFromReplay
            editor.reel.load(if (moves) ReelNotes(animated = true) else kept.reel)
            lapse.load(open?.id)
            editor.saved = w != null
            warned = false
            logged = editor.changes.toInt()
            if (settings.history != "off") note("Opened ${p.name}, ${p.width} × ${p.height}")
            tooBig(p.width, p.height, w == null)
            if (w == null) saveNow()
        }
    }

    /** The picture that waits for the user's word on its size, with the size that would fit. */
    var big by mutableStateOf<Pair<Int, Int>?>(null)

    /** A picture needs room for itself, a layer and a step back. One without is offered smaller while it is new here. */
    private fun tooBig(w: Int, h: Int, new: Boolean) {
        val fits = (limitMb.toLong() shl 20) / 12.0
        val area = w.toDouble() * h
        if (!new || area <= fits) return
        val k = kotlin.math.sqrt(fits / area)
        val size = (w * k).toInt() to (h * k).toInt()
        if (settings.bigPicture == "ask") big = size else shrink(size)
    }

    fun shrink(size: Pair<Int, Int>) {
        big = null
        editor.command("image.imageSize", { withContext(Dispatchers.Main) { editor.fit(); editor.say("Opened at ${size.first} × ${size.second} to fit this tablet's memory. The original file is unchanged") } }) {
            put("width", size.first)
            put("height", size.second)
        }
    }

    // --- keeping ---

    private var watch: Job? = null

    /** Memory for one picture and its undo steps, in MB: what the user chose, or a sixth of the tablet's. */
    val limitMb: Int get() = settings.engine[MEMORY]?.jsonPrimitive?.content?.toFloatOrNull()?.toInt() ?: fairMb
    private val fairMb by lazy { ((device.memory()?.second ?: (8L shl 30)) / (6L shl 20)).toInt().coerceIn(512, 8192) }
    private fun fairMemory() = editor.run {
        if (MEMORY !in settings.engine) runCatching { editor.engine.command("prefs.set", buildJsonObject { put("path", MEMORY); put("value", fairMb) }) }
    }.let {}
    private var warned = false
    private var logged = 0

    /** Notes what was done, and tells the user when the picture outgrows its memory. */
    private fun look() {
        val p = editor.picture ?: return
        if (settings.history == "steps" && editor.changes > logged) p.history.lastOrNull()?.let { note("${p.name}: $it") }
        logged = editor.changes.toInt()
        if (warned || !settings.warnLayer && !settings.warnLow) return
        editor.run {
            val used = (editor.engine.command("brushflow.memory") as? JsonPrimitive)?.longOrNull ?: return@run
            val steps = (editor.engine.command("brushflow.historyBytes") as? JsonPrimitive)?.longOrNull ?: 0
            val limit = limitMb.toLong() shl 20
            val all = device.memory()
            withContext(Dispatchers.Main) {
                if (settings.warnLayer && used - steps + p.width.toLong() * p.height * 4 > limit) {
                    warned = true
                    editor.say("Another full layer needs more memory than this picture may use. Merge layers, or change Settings, Performance")
                } else if (settings.warnLow && all != null && all.first > all.second * .7) {
                    warned = true
                    editor.say("The tablet is running low on memory. Older undo steps go first")
                }
            }
        }
    }

    private fun note(text: String) = scope.launch(disk) { files.log("${stamp()}  $text") }.let {}

    /** Called after each change. Saves once the hand has rested for a moment. */
    fun changed() {
        lapse.follow()
        look()
        watch?.cancel()
        watch = scope.launch {
            delay(2500)
            saveNow()
        }
    }

    /** Writes the user's brushes, patterns and other presets when one changed. */
    private fun keepLibrary() = editor.run { editor.engine.command("brushflow.keepLibrary") }

    private fun extras() = Extras(editor.reel.notes, editor.hiddenFromReplay)

    fun saveNow(): Job? {
        watch?.cancel()
        keepLibrary()
        val w = open ?: return null
        if (editor.picture == null || editor.saved) return null
        val at = editor.changes
        val extras = extras()
        return editor.run {
            val side = 640
            val bytes = ByteArray(side * side * 4)
            val (p, size) = editor.outermost {
                editor.engine.save(files.path(w.id))
                editor.engine.inspect() to editor.engine.thumbnail(null, side, bytes)
            }
            if (p == null) return@run
            val now = w.copy(name = p.name.ifBlank { w.name }, width = p.width, height = p.height, layers = p.layers.size, frames = if (extras.reel.animated) editor.reel.frames(p).size else 0, changed = nowMillis())
            files.write(now)
            if (extras != Extras() || files.extra(w.id) != null) files.writeExtra(w.id, EngineJson.encodeToString(extras))
            if (size != null) files.writeThumbnail(w.id, size.first, size.second, bytes)
            val image = files.thumbnail(w.id)
            withContext(Dispatchers.Main) {
                if (open?.id == now.id) open = now
                if (editor.changes == at) editor.saved = true
                works = listOf(now) + works.orEmpty().filter { it.id != now.id }
                if (image != null) thumbnails[now.id] = image
            }
        }
    }

    fun rename(w: Work, name: String) = put(w.copy(name = name.trim().ifEmpty { w.name }))
    fun move(w: Work, folder: String?) = put(w.copy(folder = folder))

    private fun put(w: Work) {
        works = works?.map { if (it.id == w.id) w else it }
        scope.launch(disk) { files.write(w) }
    }

    fun duplicate(w: Work) {
        val c = w.copy(id = "w${nowMillis()}", name = "${w.name} copy", changed = nowMillis())
        scope.launch(disk) {
            files.duplicate(w.id, c.id)
            files.write(c)
            readWorks()
        }
    }

    fun delete(w: Work) {
        works = works?.filter { it.id != w.id }
        thumbnails.remove(w.id)
        scope.launch(disk) { files.delete(w.id) }
        if (w.id in settings.rulers) set { copy(rulers = rulers - w.id) }
    }

    // --- getting around ---

    fun gallery() {
        over = Over.Nothing
        set { copy(lastOpen = null, panel = if (editor.tab == PanelTab.Guides) panel else editor.tab, panelShown = editor.panelShown, barShown = editor.barShown) }
        editor.focus = false
        editor.leaveTask()
        saveNow()
        screen = Screen.Gallery
    }

    fun new() {
        over = Over.Nothing
        animates = false
        editor.leaveTask()
        saveNow()
        screen = Screen.New
    }

    fun settings(page: String = "Interface") {
        over = Over.Nothing
        if (screen != Screen.Settings) behindSettings = screen
        settingsPage = page
        screen = Screen.Settings
    }

    /** The back gesture. False when there is nothing to go back from. */
    fun back(): Boolean {
        when {
            busy != null -> busy?.cancel?.invoke()
            over != Over.Nothing -> over = Over.Nothing
            screen == Screen.Settings -> screen = behindSettings
            screen == Screen.Replay -> screen = Screen.Editor
            screen == Screen.Jobs -> screen = if (editor.picture != null) Screen.Editor else Screen.Gallery
            screen == Screen.New -> screen = Screen.Gallery
            screen == Screen.Editor && editor.studio != null -> editor.studio = null
            screen == Screen.Editor && editor.ring != null -> editor.ring = null
            screen == Screen.Editor && editor.focus -> editor.focus = false
            screen == Screen.Editor && editor.layerActions != null -> editor.layerActions = null
            screen == Screen.Editor && editor.everyFilter -> editor.everyFilter = false
            screen == Screen.Editor && editor.task != null -> editor.cancelTask()
            screen == Screen.Editor && editor.reel.playing -> editor.reel.stop()
            screen == Screen.Editor && editor.inside.isNotEmpty() -> editor.leaveContents()
            screen == Screen.Editor -> gallery()
            else -> return false
        }
        return true
    }

    val goesBack get() = busy != null || over != Over.Nothing || screen != Screen.Gallery

    fun export() {
        over = Over.Nothing
        if (editor.picture != null && editor.task !is ExportTask) editor.start(ExportTask(this))
    }

    fun openPhoto() = device.pickPhoto(::bring)
    fun openFile() = device.pickFile(::bring)
    fun takePhoto() = device.takePhoto(::bring)

    /** The picture as it is now, as a second one in the gallery. */
    fun branch(name: String = "${open?.name} copy") {
        val w = open ?: return
        val extras = extras()
        val made = w.copy(id = "w${nowMillis()}", name = name)
        editor.run {
            editor.engine.save(files.path(made.id))
            if (extras != Extras()) files.writeExtra(made.id, EngineJson.encodeToString(extras))
            val side = 640
            val bytes = ByteArray(side * side * 4)
            val size = editor.engine.thumbnail(null, side, bytes)
            val p = editor.engine.inspect()
            val now = made.copy(width = p?.width ?: w.width, height = p?.height ?: w.height, layers = p?.layers?.size ?: w.layers, changed = nowMillis())
            files.write(now)
            if (size != null) files.writeThumbnail(now.id, size.first, size.second, bytes)
            val image = files.thumbnail(now.id)
            withContext(Dispatchers.Main) {
                works = listOf(now) + works.orEmpty()
                if (image != null) thumbnails[now.id] = image
                editor.say("${now.name} is in the gallery")
            }
        }
    }

    /** The picture goes on under a new entry called [name]. The old one stays as it was last saved. */
    fun goOnAs(name: String) {
        val w = open ?: return
        editor.saved = false
        open = w.copy(id = "w${nowMillis()}", name = name)
        editor.command("brushflow.rename", { withContext(Dispatchers.Main) { saveNow() } }) { put("name", name) }
        editor.say("Saved as $name in the gallery")
    }

    /** Gives the open picture another name. */
    fun nameOpen(name: String) {
        open = open?.copy(name = name)
        editor.command("brushflow.rename") { put("name", name) }
    }

    /** Lays the picture out as a PDF for the tablet to print. An empty [how] takes the last settings. */
    private fun print(how: JsonObject) {
        if (how.isNotEmpty()) set { copy(print = how) }
        val path = files.passing(fileName("pdf"))
        val name = editor.picture?.name.orEmpty()
        editor.command("file.print", JsonObject(PrintStart + settings.print + ("output" to JsonPrimitive(path)))) { withContext(Dispatchers.Main) { device.print(path, name) } }
    }

    private fun timeline() = editor.reel.run { if (on) close() else open() }

    fun replay() {
        if (editor.picture == null) return
        over = Over.Nothing
        editor.leaveTask()
        editor.reel.stop()
        screen = Screen.Replay
    }

    /** Writes a film of [count] pictures and puts it where the user's films are. */
    fun film(name: String, w: Int, h: Int, fps: Float, count: Int, picture: (Int) -> IntArray?) {
        var stopped = false
        val stop = { stopped = true; busy = null }
        busy = Busy("Making the video", name, stop)
        scope.launch(Dispatchers.Default) {
            val path = files.passing(name)
            var told = 0
            val r = runCatching {
                device.film(path, w, h, fps, count) { i ->
                    val part = i * 100 / count
                    if (part != told) { told = part; scope.launch { if (!stopped) busy = Busy("Making the video", "$part% of $name", stop) } }
                    if (stopped) null else picture(i)
                }
            }
            val where = if (r.getOrDefault(false) && !stopped) store(path) else null
            withContext(Dispatchers.Main) {
                busy = null
                if (where != null) editor.say("Saved $name in $where") else if (!stopped) editor.say("This tablet couldn't make the video")
            }
        }
    }

    private fun film(kind: Film, frames: List<Pair<JsonObject, Int>>, rate: Float) {
        val p = editor.picture ?: return
        if (frames.isEmpty()) return
        val name = fileName(if (kind == Film.Gif) "gif" else "mp4")
        if (kind == Film.Video) {
            val (w, h) = Lapse.even(p.width.toFloat() / p.height, minOf(maxOf(p.width, p.height) / 2 * 2, 1920))
            val beats = frames.flatMapIndexed { i, (_, n) -> List(n) { i } }
            // A film of a moment would end before it is seen.
            val rounds = if (editor.reel.video) 1 else kotlin.math.ceil(3 * rate / beats.size).toInt().coerceAtLeast(1)
            var had: Pair<Int, IntArray>? = null
            val side = maxOf(w, h)
            return film(name, w, h, rate, beats.size * rounds) { i ->
                val f = beats[i % beats.size]
                had?.takeIf { it.first == f }?.second ?: ByteArray(side * side * 4).let { px ->
                    editor.engine.still(frames[f].first, side, px)?.let { (sw, sh) -> Lapse.filled(onWhite(px, sw * sh), sw, sh, w, h) }?.also { had = f to it }
                }
            }
        }
        val title = if (kind == Film.Gif) "Making the GIF" else "Writing the frames"
        busy = Busy(title, "${frames.size} ${if (frames.size == 1) "frame" else "frames"}") { busy = null }
        scope.launch(Dispatchers.Default) {
            val r = runCatching {
                if (kind == Film.Gif) {
                    val path = files.passing(name)
                    editor.engine.make(buildJsonObject {
                        put("path", path)
                        put("side", 1080)
                        putJsonArray("frames") { for ((how, n) in frames) add(JsonObject(how + ("cs" to JsonPrimitive((n * 100 / rate).roundToInt())))) }
                    })
                    if (busy == null) null else "Saved $name in ${store(path)}"
                } else {
                    val stem = name.substringBeforeLast('.')
                    val folder = files.passingFolder("frames")
                    var where = ""
                    for ((i, f) in frames.withIndex()) {
                        if (busy == null) return@runCatching null
                        val path = "$folder/$stem ${(i + 1).toString().padStart(4, '0')}.png"
                        editor.engine.make(JsonObject(f.first + mapOf("path" to JsonPrimitive(path), "side" to JsonPrimitive(maxOf(p.width, p.height)))))
                        where = device.keep(path, settings.place, "$stem frames")
                    }
                    "Saved ${frames.size} frames in $where"
                }
            }
            withContext(Dispatchers.Main) {
                val going = busy != null
                busy = null
                val text = r.getOrNull()
                if (text != null) editor.say(text) else if (going) editor.say(Editor.sentence(r.exceptionOrNull()?.message.orEmpty()))
            }
        }
    }

    /** Footage as the engine reads it: animated pictures as they are, films as a folder of frames. */
    private fun footage(then: (String) -> Unit) = device.pickFile { p ->
        if (p.name.substringAfterLast('.').lowercase() !in Films) return@pickFile then(p.path)
        val size = editor.picture?.let { maxOf(it.width, it.height) } ?: 1920
        val fps = editor.reel.timeline?.fps ?: 30f
        busy = Busy("Reading the video", p.name) { busy = null }
        scope.launch(Dispatchers.Default) {
            val folder = files.linked("${p.name.substringBeforeLast('.')} ${nowMillis()}")
            val n = runCatching { device.frames(p.path, folder, fps, minOf(size, 1920), 600) }.getOrDefault(0)
            withContext(Dispatchers.Main) {
                val going = busy != null
                busy = null
                if (n > 0 && going) then(folder) else if (going) editor.say("This video can't be read")
            }
        }
    }

    val menu = MenuRunner(
        editor,
        AppActions(
            new = ::new, newAnimation = ::newAnimation, open = ::openFile,
            takePhoto = { device.takePhoto { p -> editor.command("file.placeEmbedded") { put("path", p.path) } } },
            gallery = ::gallery,
            save = {
                editor.saved = false
                saveNow()
                editor.say("Saved in the gallery")
            },
            saveAs = { if (editor.picture != null) editor.start(SaveAsTask(this)) },
            export = ::export,
            share = { shareAs("jpg") },
            search = { over = Over.Search },
            settings = ::settings,
            workspace = { n -> if (n != null) set { copy(workspace = n) }; startWorkspace(true) },
            lock = { habit { copy(locked = !locked) }; editor.say(if (settings.habits.locked) "The panels stay where they are" else "The panels can be minimised again") },
            quickExport = ::quickExport,
            job = ::job,
            split = ::split,
            timeline = ::timeline,
            replay = ::replay,
            hidden = { it in settings.hiddenMenu },
            theme = { t -> set { copy(theme = t) } },
            pick = { then -> device.pickFile { then(it.path) } },
            filesFrom = ::filesFrom,
        ),
    )

    init {
        val all = MenuPages.flatMap { p -> p.sections.flatMap { it.items } }
        editor.branch = { branch() }
        editor.menu = { id -> all.firstOrNull { it.id.ifEmpty { it.name } == id }?.let(menu::run) ?: editor.command(id) }
    }

    val links = EditorLinks(
        back = ::gallery, menu = { over = if (over == Over.Menu) Over.Nothing else Over.Menu },
        search = { over = Over.Search }, timeline = ::timeline, export = ::export,
        film = ::film, footage = ::footage, replay = ::replay, saveReplay = lapse::save,
        records = { settings.lapse }, record = { on -> set { copy(lapse = on) } },
        importBrush = { device.pickFile { p -> editor.command(if (p.name.endsWith(".abr", true)) "brush.presets.importAbr" else "brush.presets.importImage", { editor.book.read(); editor.engine.command("brushflow.keepLibrary") }) { put("path", p.path) } } },
        exportBrush = { exportBrush(it) },
        pick = { then -> device.pickFile { then(it.path) } },
        linked = { files.linked(it) },
        pickPhoto = { then -> device.pickPhoto { then(it.path) } },
        keep = ::keep,
        print = ::print,
        memory = device::memory,
        photo = { then -> device.pickPhoto { p -> scope.launch(disk) {
            val c = device.photo(p.path, 900)
            withContext(Dispatchers.Main) { if (c == null) editor.say("This photo can't be read") else then(c.second, c.third, c.first) }
        } } },
        photoPalette = { device.pickPhoto(::paletteFrom) },
        cameraPalette = { device.takePhoto(::paletteFrom) },
    )

    private fun paletteFrom(p: Picked) = scope.launch(disk) {
        val c = device.pixels(p.path, 96)?.let(::mainColours)
        withContext(Dispatchers.Main) { if (c == null) editor.say("This photo can't be read") else editor.newPalette(c, p.name.substringBeforeLast('.')) }
    }.let {}

    private fun exportBrush(name: String) = editor.run {
        val path = files.passing("$name.abr")
        editor.engine.command("brush.presets.exportAbr", buildJsonObject {
            put("path", path)
            putJsonArray("presets") { add(name) }
        })
        withContext(Dispatchers.Main) { device.share(listOf(path)) }
    }

    private fun keep(name: String, id: String, params: JsonObject) {
        val path = files.passing(name)
        editor.command(id, JsonObject(params + ("path" to JsonPrimitive(path)))) {
            val where = store(path)
            withContext(Dispatchers.Main) { editor.say("Saved $name in $where") }
        }
    }

    private fun filesFrom(name: String, id: String) {
        val folder = files.passingFolder("files")
        editor.command(id, {
            val made = files.inside(folder)
            val where = made.map(device::keep).lastOrNull()
            withContext(Dispatchers.Main) {
                editor.say(if (where == null) "$name made no files" else "Saved ${made.size} ${if (made.size == 1) "file" else "files"} in $where")
            }
        }) { put("dir", folder) }
    }

    /** Puts a finished file where the user wants such files and says where that is. */
    suspend fun store(path: String): String {
        if (settings.history != "off") note("Saved ${path.substringAfterLast('/')}")
        if (!settings.askWhere) return device.keep(path, settings.place)
        withContext(Dispatchers.Main) { device.ask(path) { editor.say("Saved") } }
        return "the place you choose"
    }

    /** One tap: the chosen format at full size. */
    fun quickExport() {
        if (editor.picture == null) return
        editor.run {
            val path = files.passing(fileName(settings.quickFormat))
            editor.engine.export(path, settings.quickFormat, buildJsonObject { put("quality", 95); put("srgb", settings.exportSrgb); put("contact", settings.contact) })
            val where = store(path)
            withContext(Dispatchers.Main) { editor.say("Saved in $where") }
        }
    }

    /** The list of what was done, as a file for the user. */
    fun exportLog() = editor.run {
        val to = files.passing("brushFlow history.txt")
        editor.engine.command("brushflow.copyFile", buildJsonObject { put("from", files.logFile); put("to", to) })
        val where = device.keep(to)
        withContext(Dispatchers.Main) { editor.say("Saved the log in $where") }
    }

    /** Keeps a font or plug-in the user picks and loads it now and at every start. */
    fun add(command: String, kept: Settings.(path: String) -> Settings) = device.pickFile { p ->
        val to = files.linked(p.name)
        editor.run {
            editor.engine.command("brushflow.copyFile", buildJsonObject { put("from", p.path); put("to", to) })
            editor.engine.command(command, one("path", to))
            withContext(Dispatchers.Main) {
                set { kept(to) }
                editor.say("Added ${p.name}")
            }
        }
    }

    val keys = KeyMap(this)
    val jobs = Jobs(this)

    fun job(j: FileJob) {
        over = Over.Nothing
        editor.leaveTask()
        saveNow()
        jobs.job = j
        screen = Screen.Jobs
    }

    /** Runs a command that makes new pictures, keeps each in the gallery and opens the first. */
    fun make(name: String, detail: String, id: String, params: JsonObject) {
        val before = saveNow()
        busy = Busy(name, detail) { busy = null }
        scope.launch {
            before?.join()
            open = null
            editor.forget()
            var first: Work? = null
            editor.run {
                try {
                    editor.engine.closeAll()
                    editor.engine.command(id, params)
                    first = keepAll(name)
                } finally {
                    withContext(Dispatchers.Main) { busy = null }
                }
            }.join()
            first?.let(::openWork)
        }
    }

    /** Pictures that a command added beside the open one, each as its own in the gallery. */
    fun split(id: String) {
        val before = saveNow()
        scope.launch {
            before?.join()
            var made: Work? = null
            val w = open
            editor.run {
                editor.engine.command(id)
                made = keepAll(editor.picture?.name ?: "Photo", 1)
            }.join()
            if (made == null) editor.say("No separate photos were found") else editor.say("Each photo is in the gallery")
            w?.let(::openWork)
        }
    }

    /** Writes every open document from the number [from] on into the gallery. Gives the first. */
    private suspend fun keepAll(name: String, from: Int = 0): Work? {
        var first: Work? = null
        var i = from
        while (runCatching { editor.engine.command("document.activate", buildJsonObject { put("document", i) }) }.isSuccess) {
            val w = keepOpen("w${nowMillis()}x$i", if (i == from) name else "$name ${i - from + 1}")
            if (first == null) first = w
            i++
        }
        return first
    }

    /** The active document of the engine as a picture of the gallery. */
    private suspend fun keepOpen(id: String, name: String): Work {
        val side = 640
        val bytes = ByteArray(side * side * 4)
        editor.engine.save(files.path(id))
        val size = editor.engine.thumbnail(null, side, bytes)
        val p = editor.engine.inspect()
        val w = Work(id, name, p?.width ?: 0, p?.height ?: 0, p?.layers?.size ?: 1, changed = nowMillis())
        files.write(w)
        if (size != null) files.writeThumbnail(id, size.first, size.second, bytes)
        val image = files.thumbnail(id)
        withContext(Dispatchers.Main) {
            works = listOf(w) + works.orEmpty()
            if (image != null) thumbnails[id] = image
        }
        return w
    }

    /** Brings a file into the gallery without showing it. Call it on the engine's line. */
    internal suspend fun adopt(path: String) {
        editor.engine.closeAll()
        editor.engine.open(path, path.substringAfterLast('/'))
        keepOpen("w${nowMillis()}", path.substringAfterLast('/').substringBeforeLast('.'))
        editor.engine.closeAll()
        withContext(Dispatchers.Main) { open = null; editor.forget() }
    }

    /** Runs a menu item once the engine has said what it can do now. */
    fun runItem(i: MenuItem) = scope.launch {
        editor.readCommands().join()
        if (menu.ready(i)) menu.run(i)
    }.let {}

    /** Everything as it was at first, but no picture, size, brush, colour, font or plug-in is lost. */
    fun resetSettings() {
        val own = settings.engine.keys
        set {
            Settings(
                pinned = pinned, lately = lately, sizes = sizes, savedSizes = savedSizes, rulers = rulers, tapers = tapers, kits = kits, colours = colours,
                palette = palette, plugins = plugins, fonts = fonts, keySets = keySets, print = print, lastOpen = lastOpen,
            )
        }
        editor.prefs.reset(*own.toTypedArray())
        editor.rawStart = emptyMap()
        editor.colourWay = settings.colourWay
        fairMemory()
    }

    fun shareAs(format: String) = editor.run {
        val path = files.passing(fileName(format))
        editor.engine.export(path, format, buildJsonObject { put("quality", 90); put("srgb", true) })
        withContext(Dispatchers.Main) { device.share(listOf(path)) }
    }

    fun fileName(format: String) = "${editor.picture?.name.orEmpty().filter { it !in "\\/:*?\"<>|" }.trim().ifEmpty { "Picture" }}.$format"
}

internal const val MEMORY = "performance.memoryUsageMb"

/** On A4 and as large as the paper takes. */
private val PrintStart = buildJsonObject { put("paper", "a4"); put("scaleToFit", true) }
