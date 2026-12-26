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
import app.brushflow.menu.MenuPages
import app.brushflow.menu.MenuRunner
import app.brushflow.util.nowMillis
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
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

enum class Screen { Gallery, New, Editor, Settings }
enum class Over { Nothing, Menu, Search }

/** What the user chose for the whole app. */
@Serializable
data class Settings(
    val theme: String = "dark",
    /** The grey around the picture as 0xRRGGBB. Null takes the one of the theme. */
    val around: Int? = null,
    val edgeSliders: Boolean = true,
    val twoFingerUndo: Boolean = true,
    val threeFingerRedo: Boolean = true,
    val fourFingerFocus: Boolean = true,
    val swipeClipboard: Boolean = true,
    val quickRing: Boolean = true,
    val ringInFocus: Boolean = true,
    val holdToSnap: Boolean = true,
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

    /** A sentence under the ring while something long runs. */
    var busy by mutableStateOf<Busy?>(null)

    class Busy(val title: String, val detail: String, val cancel: () -> Unit)

    fun set(change: Settings.() -> Settings) {
        settings = settings.change()
        editor.habits = habits()
        val text = EngineJson.encodeToString(settings)
        scope.launch(disk) { files.settings = text }
    }

    private fun habits() = with(settings) {
        app.brushflow.editor.Habits(edgeSliders, twoFingerUndo, threeFingerRedo, fourFingerFocus, swipeClipboard, quickRing, ringInFocus, holdToSnap)
    }

    /** The tablet's screen in pixels, lying down. */
    var screenSize = 2560 to 1600

    private val disk = Dispatchers.Default.limitedParallelism(1)

    init {
        editor.habits = habits()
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
        editor.lately = settings.colours.mapNotNull(::colourOf)
        editor.keepColours = { library ->
            set { copy(colours = editor.lately.map { it.hex }, palette = editor.paletteName) }
            if (library) keepLibrary()
        }
        editor.rulers.keep = { c -> open?.id?.let { id -> set { copy(rulers = if (c == RulerChoice()) rulers - id else rulers + (id to c)) } } }
        readWorks()
    }

    private fun readWorks() = scope.launch(disk) {
        val all = files.works().sortedByDescending { it.changed }
        withContext(Dispatchers.Main) { works = all }
        for (w in all) if (w.id !in thumbnails) files.thumbnail(w.id)?.let { withContext(Dispatchers.Main) { thumbnails[w.id] = it } }
    }

    // --- opening ---

    fun openWork(w: Work) = show(w.name, w) { editor.open(files.path(w.id), "${w.name}.pcraft") }

    /** Opens a picture from outside as a new one in the gallery. The original stays as it is. */
    fun bring(p: Picked) = show(p.name.substringBeforeLast('.'), null) { editor.open(p.path, p.name) }

    fun create(s: CanvasSize, how: NewCanvas) {
        set { copy(sizes = (listOf(s) + sizes).distinctBy { it.name to (it.width to it.height) }.take(12)) }
        show(s.name, null) { editor.create(how.name.trim().ifEmpty { "Untitled" }, s.width, s.height, how.params(s)) }
    }

    private fun show(name: String, w: Work?, start: () -> Job) {
        val before = saveNow()
        scope.launch {
            before?.join()
            open = null
            editor.rulers.load(w?.let { settings.rulers[it.id] } ?: RulerChoice())
            screen = Screen.Editor
            start().join()
            val p = editor.picture
            if (p == null) {
                screen = Screen.Gallery
                return@launch
            }
            open = w ?: Work("w${nowMillis()}", p.name.ifBlank { name }, p.width, p.height, p.layers.size)
            editor.saved = w != null
            if (w == null) saveNow()
        }
    }

    // --- keeping ---

    private var watch: Job? = null

    /** Called after each change. Saves once the hand has rested for a moment. */
    fun changed() {
        watch?.cancel()
        watch = scope.launch {
            delay(2500)
            saveNow()
        }
    }

    /** Writes the user's brushes, patterns and other presets when one changed. */
    private fun keepLibrary() = editor.run { editor.engine.command("brushflow.keepLibrary") }

    fun saveNow(): Job? {
        watch?.cancel()
        keepLibrary()
        val w = open ?: return null
        if (editor.picture == null || editor.saved) return null
        val at = editor.changes
        return editor.run {
            val side = 640
            val bytes = ByteArray(side * side * 4)
            val (p, size) = editor.outermost {
                editor.engine.save(files.path(w.id))
                editor.engine.inspect() to editor.engine.thumbnail(null, side, bytes)
            }
            if (p == null) return@run
            val now = w.copy(name = p.name.ifBlank { w.name }, width = p.width, height = p.height, layers = p.layers.size, changed = nowMillis())
            files.write(now)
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
        editor.focus = false
        editor.leaveTask()
        saveNow()
        screen = Screen.Gallery
    }

    fun new() {
        over = Over.Nothing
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
            screen == Screen.New -> screen = Screen.Gallery
            screen == Screen.Editor && editor.studio != null -> editor.studio = null
            screen == Screen.Editor && editor.ring != null -> editor.ring = null
            screen == Screen.Editor && editor.focus -> editor.focus = false
            screen == Screen.Editor && editor.layerActions != null -> editor.layerActions = null
            screen == Screen.Editor && editor.everyFilter -> editor.everyFilter = false
            screen == Screen.Editor && editor.task != null -> editor.cancelTask()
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
        val made = w.copy(id = "w${nowMillis()}", name = name)
        editor.run {
            editor.engine.save(files.path(made.id))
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

    private fun later() = editor.say("The timeline comes with a later build")

    val menu = MenuRunner(
        editor,
        AppActions(
            new = ::new, newAnimation = ::later, open = ::openFile,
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
        search = { over = Over.Search }, timeline = ::later, export = ::export,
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
            val where = device.keep(path)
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

    fun shareAs(format: String) = editor.run {
        val path = files.passing(fileName(format))
        editor.engine.export(path, format, buildJsonObject { put("quality", 90); put("srgb", true) })
        withContext(Dispatchers.Main) { device.share(listOf(path)) }
    }

    fun fileName(format: String) = "${editor.picture?.name.orEmpty().filter { it !in "\\/:*?\"<>|" }.trim().ifEmpty { "Picture" }}.$format"
}

/** On A4 and as large as the paper takes. */
private val PrintStart = buildJsonObject { put("paper", "a4"); put("scaleToFit", true) }
