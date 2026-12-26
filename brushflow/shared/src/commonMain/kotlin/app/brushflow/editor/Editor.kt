package app.brushflow.editor

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import app.brushflow.engine.Damage
import app.brushflow.engine.Engine
import app.brushflow.engine.EngineError
import app.brushflow.engine.Picture
import app.brushflow.engine.imageOf
import app.brushflow.util.nowMillis
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class PanelTab(val label: String) {
    Layers("Layers"), Colour("Colour"), Brushes("Brushes"), Adjust("Adjust"), Guides("Guides"), History("History")
}

/** What the sliders of a tool say. Opacity, smoothing, hardness, strength and tolerance are percentages. */
@Serializable
data class ToolSettings(
    val size: Float = 24f,
    val opacity: Float = 90f,
    val smoothing: Float = 40f,
    val hardness: Float = 100f,
    val strength: Float = 50f,
    val tolerance: Float = 32f,
    val allLayers: Boolean = false,
    val brush: String? = null,
    /** What differs from [brush], in the engine's own words for a brush. */
    val edits: JsonObject = JsonObject(emptyMap()),
    val taper: Taper = Taper(),
    /** How much paint a smudging brush brings along, and how wet it is. */
    val load: Float = 20f,
    val wet: Float = 60f,
    /** The engine's own settings of the tool that differ from its defaults. */
    val more: JsonObject = JsonObject(emptyMap()),
)

/** A picture open beside the one that is edited, as the engine counts them. */
data class Guest(val document: Int, val name: String)

/** How a new selection joins the one there is. */
enum class Join(val label: String, val id: String) { New("New", "replace"), Add("Add", "add"), Subtract("Cut", "subtract"), Intersect("Both", "intersect") }

/** What a finger resting on the picture does. */
enum class Rest(val label: String) { Ring("Quick ring"), Pick("Eyedropper"), Nothing("Nothing") }

/** Which touches and helpers the user wants, and how the editor's bars lie. */
@Serializable
data class Habits(
    val edgeSliders: Boolean = true,
    val twoFingerUndo: Boolean = true,
    val threeFingerRedo: Boolean = true,
    val fourFingerFocus: Boolean = true,
    val swipeClipboard: Boolean = true,
    val rest: Rest = Rest.Ring,
    /** How long a finger rests before that, in seconds. */
    val restTime: Float = .4f,
    val ringInFocus: Boolean = true,
    /** Resting at the end of a stroke makes a clean shape of it. */
    val holdToSnap: Boolean = true,
    val pinch: Boolean = true,
    val twist: Boolean = true,
    /** The picture can be moved out of sight. */
    val overscroll: Boolean = true,
    val toolsRight: Boolean = false,
    val toolNames: Boolean = true,
    val narrowTools: Boolean = false,
    val toolWindow: Boolean = true,
    /** The name of the tool under a sliding finger. */
    val nameWhileSliding: Boolean = true,
    val ticks: Boolean = true,
    val minimiseOnDraw: Boolean = false,
    /** The panels stay where they are. */
    val locked: Boolean = false,
    val hiddenGroups: Set<Group> = emptySet(),
    val rulersOnZoom: Boolean = false,
    val smartGuides: Boolean = true,
    /** The colour of new guides. */
    val guideColour: String = "#45b3b6",
    /** How far the lines of a new drawing grid are apart, in pixels. */
    val gridSize: Float = 120f,
    val pasteAsLayer: Boolean = true,
)

/** One open picture and everything the screen around it shows. */
@Stable
private val NewMasks = listOf("revealAll", "hideAll", "revealSelection", "hideSelection", "fromTransparency").map { "layer.layerMask.$it" }

class Editor(val engine: Engine, private val scope: CoroutineScope) {
    /** The engine takes one call at a time, in the order of the user's actions. */
    private val line = Dispatchers.Default.limitedParallelism(1)

    var picture by mutableStateOf<Picture?>(null)
        private set
    var view by mutableStateOf(Viewport(Size(1f, 1f), Size(1f, 1f)))
    val pages = Pages(engine, scope)
    val thumbnails = mutableStateMapOf<Long, ImageBitmap>()

    /** The layers' masks as small pictures. */
    val masks = mutableStateMapOf<Long, ImageBitmap>()

    /** The edge of the selection in mask pixels, and how many picture pixels one of them stands for. */
    var ants by mutableStateOf<Pair<Path, Float>?>(null)
        private set

    var tool by mutableStateOf(Tool.Brush)
        private set
    private var lastTool = Tool.Brush

    /** The tool each group opens with: the one used last. */
    val lead = mutableStateMapOf<Group, Tool>()
    private val settings = mutableStateMapOf<Tool, ToolSettings>()

    val colours = mutableStateListOf(Color(0xFFFFC53D), Color(0xFFF0643F), Color(0xFF2F8F94), Color(0xFF5B62B8))
    var colourAt by mutableStateOf(0)
    var hsb by mutableStateOf(colours[0].hsb())
        private set
    val colour get() = colours[colourAt]

    var tab by mutableStateOf(PanelTab.Layers)

    /** A panel that stands in for the everyday ones. */
    var pane by mutableStateOf<Pane?>(null)

    /** Whether the bottom bar is the panel's or the tool's. The one touched last has it. */
    var paneBar by mutableStateOf(false)

    /** Counts answers of the engine, so panels know when to ask again. */
    var asked by mutableStateOf(0L)
        private set
    internal val samples = HashMap<String, ImageBitmap>()

    /** The whole picture, small. */
    var overview by mutableStateOf<ImageBitmap?>(null)
        private set
    internal var small: Triple<ByteArray, Int, Int>? = null
        private set

    /** Where the finger touched the picture last. */
    var touched by mutableStateOf<Offset?>(null)
    /** Whether strokes in a mask or a saved selection add to it or take away. */
    var paintsIn by mutableStateOf(true)

    /** The settings of Select and Mask that were kept for the next time. */
    var refining: Refining? = null

    /** The colour of a stroke. */
    val ink get() = if (picture?.masking == true) (if (paintsIn) "#ffffff" else "#000000") else colour.hex

    /** Puts the picture as it is now into the gallery as another one. The app sets it. */
    var branch: () -> Unit = {}

    /** The snapshots of this session by the engine's number. */
    val snapshots = mutableStateMapOf<Long, String>()
    val keys = HeldKeys()
    val steps = NextStepsChoice()
    val besides = BesidePicture()
    var panelShown by mutableStateOf(true)
    var barShown by mutableStateOf(true)
    var focus by mutableStateOf(false)
    var habits by mutableStateOf(Habits())
    var ring by mutableStateOf<Offset?>(null)

    /** The place of the ring the finger slides on. */
    var spoke by mutableStateOf<Int?>(null)
    val drop = ColourDrop(this)
    var join by mutableStateOf(Join.New)
    var clipboardAsked by mutableStateOf(false)

    /** What the finger draws over the picture while a tool is at work: a box, a line or an outline, in the picture. */
    var trace by mutableStateOf<List<Offset>>(emptyList())
    var finger by mutableStateOf<Offset?>(null)

    var note by mutableStateOf<String?>(null)
        private set
    private var noteJob: Job? = null
    private var antsJob: Job? = null
    private var thumbsJob: Job? = null

    /** The layer Fill looks at for its edges, whatever layer it paints on. */
    var reference by mutableStateOf<Long?>(null)
    /** Work that takes over the side panel and the bottom bar until it is applied or cancelled. */
    var task by mutableStateOf<Task?>(null)
        private set

    /** The window with everything a layer can do, open at this page. */
    var layerActions by mutableStateOf<LayerTab?>(null)

    /** Layers that a replay leaves out. */
    var hiddenFromReplay by mutableStateOf<Set<Long>>(emptySet())
    fun hideFromReplay(layer: Long, on: Boolean) {
        hiddenFromReplay = if (on) hiddenFromReplay + layer else hiddenFromReplay - layer
    }

    /** Puts text on the tablet's clipboard. The screen sets it. */
    internal var copyText: (String) -> Unit = {}

    // --- the contents of a smart object ---

    /** The names of the pictures around the one on screen, the outermost first: more than none while contents are edited. */
    var inside by mutableStateOf<List<String>>(emptyList())
        private set

    /** Opens what a smart object holds, to be edited like any picture. */
    fun openContents() {
        val l = picture?.active?.takeIf { it.smart } ?: return say("Pick a smart object first")
        val from = picture?.name.orEmpty()
        leaveTask()
        run {
            val r = engine.command("layer.smartObjects.editContents", buildJsonObject { put("layer", l.id) })
            if ((r as? JsonObject)?.get("document") == null) return@run withContext(Dispatchers.Main) { say("These contents can't be edited here") }
            withContext(Dispatchers.Main) {
                inside = inside + from
                pane = null
            }
            refresh()
            withContext(Dispatchers.Main) { fit(); say("Editing ${l.name}. The arrow at the top puts it back.") }
        }
    }

    /** Puts edited contents back into their smart object. */
    fun leaveContents() {
        if (inside.isEmpty()) return
        leaveTask()
        run {
            if (engine.inspect()?.canUndo == true) engine.command("layer.smartObjects.saveContents")
            engine.command("file.close")
            engine.command("document.activate", buildJsonObject { put("document", inside.size - 1) })
            withContext(Dispatchers.Main) { inside = inside.dropLast(1) }
            refresh()
            withContext(Dispatchers.Main) { fit() }
        }
    }

    /** Runs [work] with the outermost picture open, edited contents put into it first. Only from the engine's own thread. */
    suspend fun <T> outermost(work: suspend () -> T): T {
        val deep = inside.size
        for (i in deep downTo 1) {
            if (engine.inspect()?.canUndo == true) engine.command("layer.smartObjects.saveContents", one("coalesce", "contents"))
            engine.command("document.activate", buildJsonObject { put("document", i - 1) })
        }
        try {
            return work()
        } finally {
            if (deep > 0) engine.command("document.activate", buildJsonObject { put("document", deep) })
        }
    }

    /** All filters on one page, in place of the picture. */
    var everyFilter by mutableStateOf(false)
    var lastFilter by mutableStateOf<String?>(null)

    /** What the app does with files. The screen sets it. */
    internal var links: EditorLinks? = null

    /** Asks for a text file and gives what is in it. */
    internal fun readText(then: (String) -> Unit) = links?.pick?.invoke { path ->
        command("brushflow.readText", one("path", path)) { r -> withContext(Dispatchers.Main) { then(r.jsonPrimitive.content) } }
    }

    /** Writes a text file to where the user's files are. */
    internal fun writeText(name: String, text: String) = links?.keep?.invoke(name, "brushflow.writeText", one("text", text))

    /** Puts colours into the palette that are not there yet. */
    fun addToPalette(all: List<Color>) {
        palette = (palette + all).distinct()
        keepPalette()
    }

    fun start(t: Task, show: Boolean = true) {
        task?.cancel()
        task = t
        if (!show) return
        pane = null
        panelShown = true
        barShown = true
    }

    fun finishTask() {
        task?.finish()
        endTask()
    }

    fun leaveTask() {
        task?.leave()
        endTask()
    }

    fun cancelTask() {
        task?.cancel()
        endTask()
    }

    private fun endTask() {
        task = null
        guest?.let { sendHome() }
    }

    /** Another picture that the settings in hand take from. */
    var guest by mutableStateOf<Guest?>(null)
        private set

    /** Asks for a photo to take from. One that is [sized] fills this picture, cut where its shape differs. */
    fun invite(sized: Boolean, then: (Guest) -> Unit) = links?.pickPhoto?.invoke { path -> receive(path, sized, then) } ?: Unit

    fun receive(path: String, sized: Boolean, then: (Guest) -> Unit) {
        val host = picture ?: return
        if (guest != null) sendHome()
        run {
            val here = inside.size
            engine.command("file.openAs", one("path", path))
            try {
                val p = engine.inspect() ?: return@run
                if (sized) {
                    val k = maxOf(host.width / p.width.toDouble(), host.height / p.height.toDouble())
                    engine.command("image.imageSize", buildJsonObject {
                        put("width", (p.width * k).roundToInt())
                        put("height", (p.height * k).roundToInt())
                    })
                    engine.command("image.canvasSize", buildJsonObject { put("width", host.width); put("height", host.height) })
                }
                val made = Guest(here + 1, p.name)
                withContext(Dispatchers.Main) { guest = made; then(made) }
            } catch (x: EngineError) {
                engine.command("file.close")
                throw x
            } finally {
                engine.command("document.activate", buildJsonObject { put("document", here) })
            }
        }
    }

    private fun sendHome() {
        guest = null
        run {
            val here = inside.size
            engine.command("document.activate", buildJsonObject { put("document", here + 1) })
            engine.command("file.close")
            engine.command("document.activate", buildJsonObject { put("document", here) })
        }
    }

    val prefs = Prefs(this)

    /** The profile of the picture just opened and the working space, when they differ and the user wants to be asked. */
    var strangeProfile by mutableStateOf<Pair<String, String>?>(null)

    val rulers = Rulers(this)
    val move = LayerMove(this)
    val gradient = GradientChoice()
    val shape = ShapeChoice()

    /** The stroke that just became a clean shape. */
    var snapped by mutableStateOf<Snapped?>(null)

    /** Where the shape tools lead back to. */
    var toolBeforeShapes = Tool.Brush
        private set

    /** The library of custom shapes by group, with their outlines. */
    var shapes by mutableStateOf<List<Pair<String, List<Pair<String, Outline>>>>>(emptyList())
        private set

    fun readShapes() = run {
        val all = engine.command("brushflow.shapes").jsonArray.map { it.jsonObject }.map { g ->
            g.word("name") to g.getValue("shapes").jsonArray.map { it.jsonObject }.map { it.word("name") to outlineOf(it["path"]) }
        }
        withContext(Dispatchers.Main) { shapes = all }
    }
    val guide = DrawGuides(this)
    val reel = Reel(this, scope)

    /** The line of the Ruler tool, in the picture. */
    var measure by mutableStateOf<Pair<Offset, Offset>?>(null)
        private set

    fun measured(a: Offset, b: Offset) {
        measure = a to b
        command("image.analysis.rulerTool") {
            putJsonArray("start") { add(a.x); add(a.y) }
            putJsonArray("end") { add(b.x); add(b.y) }
        }
    }

    fun clearMeasure() {
        measure = null
        command("image.analysis.rulerTool") { put("clear", true) }
    }

    /** Runs a menu command by its id. The app sets it. */
    var menu: (String) -> Unit = {}

    var brushEditing by mutableStateOf(false)

    /** The panel that some groups of tools share is open. */
    var toolsOpen by mutableStateOf(false)

    /** How far a new selection fades at its edge in pixels, and whether that edge is smooth. */
    var feather by mutableStateOf(0f)
    var softEdge by mutableStateOf(true)

    /** Resting at the end of an outline makes a clean shape of it. */
    var snapsOutline by mutableStateOf(false)

    /** Sliding after a tap with the Magic Wand changes its threshold. */
    var wandSlides by mutableStateOf(true)

    /** The corners of an outline that is made by taps. */
    var corners by mutableStateOf<List<Offset>>(emptyList())

    /** How far what is selected is being dragged, in picture pixels. */
    var carry by mutableStateOf(Offset.Zero)
    var brushTab by mutableStateOf(BrushTab.Settings)
    var shelf by mutableStateOf("Painting")
    val book = BrushBook(this)

    /** The brush studio, while it is open. */
    var studio by mutableStateOf<BrushStudio?>(null)
    var paletteName by mutableStateOf("brushFlow palette")
        private set
    var palette by mutableStateOf(StartPalette)
        private set

    /** How many pixels of the picture have each brightness, 0..255, for the curve's background. */
    var histogram by mutableStateOf(IntArray(256))
        private set

    /** Whether everything drawn is on the tablet's storage. */
    var saved by mutableStateOf(true)

    /** Counts changes, for autosave. */
    var changes by mutableStateOf(0L)
        private set

    /** The tool under the finger. With a guide in hand that is the brush, so the guide can be tried at once. */
    val inHand get() = if (tool.group == Group.Guides && tool != Tool.Ruler) Tool.Brush else tool

    fun of(t: Tool): ToolSettings = settings[t] ?: defaults(t)
    val now get() = of(tool)

    fun set(t: Tool = tool, change: ToolSettings.() -> ToolSettings) {
        settings[t] = of(t).change()
    }

    private fun defaults(t: Tool) = when (t) {
        Tool.Pencil -> ToolSettings(size = 4f, opacity = 100f)
        Tool.PaintBucket, Tool.OutlineFill, Tool.Gradient -> ToolSettings(opacity = 100f, tolerance = 32 / 2.55f)
        // 32 of 255 levels, as the engine has it.
        Tool.MagicWand, Tool.MagicEraser -> ToolSettings(tolerance = 32 / 2.55f)
        Tool.Eraser -> ToolSettings(size = 40f, opacity = 100f, smoothing = 20f)
        Tool.Smudge, Tool.Blur, Tool.Sharpen, Tool.Dodge, Tool.Burn, Tool.Sponge -> ToolSettings(size = 60f, hardness = 0f, smoothing = 0f)
        Tool.SelectionBrush, Tool.QuickSelection -> ToolSettings(size = 60f, opacity = 100f)
        Tool.SpotHealing, Tool.Remove, Tool.HealingBrush, Tool.CloneStamp, Tool.PatternStamp ->
            ToolSettings(size = 60f, opacity = 100f, hardness = 50f, smoothing = 0f)
        Tool.Rectangle, Tool.Ellipse, Tool.Triangle, Tool.Polygon, Tool.Star, Tool.Line, Tool.CustomShape -> ToolSettings(size = 5f, opacity = 100f)
        Tool.HorizontalType, Tool.VerticalType, Tool.HorizontalTypeMask, Tool.VerticalTypeMask -> ToolSettings(size = 120f, opacity = 100f)
        else -> ToolSettings()
    }

    fun pick(t: Tool) {
        everyFilter = false
        layerActions = null
        reel.stop()
        leaveTask()
        paneBar = false
        if (t != tool) lastTool = tool
        tool = t
        lead[t.group] = t
        toolsOpen = true
        brushEditing = false
        corners = emptyList()
        trace = emptyList()
        if (t == Tool.Crop && picture != null) start(CropTask(this))
        if (t == Tool.PerspectiveCrop && picture != null) start(PerspectiveCropTask(this))
        if ((t == Tool.Slice || t == Tool.SliceSelect) && picture != null) start(SliceTask(this))
        if (t.group == Group.Shape && picture != null) {
            if (lastTool.group != Group.Shape) toolBeforeShapes = lastTool
            start(ShapeTask(this), false)
        }
        if (t == Tool.Gradient && picture != null) start(GradientTask(this))
        if (t.group == Group.Guides) tab = PanelTab.Guides
    }

    fun toolBefore() = pick(lastTool)

    fun pickColour(c: Color, keep: Hsb? = null) {
        hsb = keep ?: c.hsb(hsb)
        colours[colourAt] = c
        run { engine.command("tools.setColors", buildJsonObject { put("foreground", c.hex) }) }
    }

    fun useColour(i: Int) {
        colourAt = i
        pickColour(colours[i])
    }

    fun say(text: String) {
        note = text
        noteJob?.cancel()
        noteJob = scope.launch {
            delay(1600L + text.length * 30L)
            note = null
        }
    }

    // --- the engine's line ---

    /** The answer of the engine to [work], after everything before it, or null when it refuses. */
    suspend fun <T> ask(work: () -> T): T? = withContext(line) { runCatching(work).getOrNull() }

    /** Called when something the user waited long for is done. */
    var longDone: () -> Unit = {}

    /** The font files the user added. */
    var fontFiles: List<String> = emptyList()

    /** What Raw Develop begins with. */
    var rawStart: Map<String, JsonElement> = emptyMap()
    var keepRaw: (Map<String, JsonElement>) -> Unit = {}

    /** Runs [work] after everything before it and tells the user when the engine refuses. */
    fun run(work: suspend () -> Unit): Job = scope.launch(line) {
        val began = nowMillis()
        try {
            work()
            if (nowMillis() - began > 10_000) withContext(Dispatchers.Main) { longDone() }
        } catch (e: EngineError) {
            withContext(Dispatchers.Main) { say(sentence(e.message.orEmpty())) }
        }
    }

    /** One engine command, then the picture and panels as they are after it. */
    fun command(id: String, then: (suspend (JsonElement) -> Unit)? = null, params: JsonObjectBuilder.() -> Unit = {}): Job =
        command(id, buildJsonObject(params), then)

    fun command(id: String, params: JsonObject, then: (suspend (JsonElement) -> Unit)? = null): Job = run {
        try {
            val r = engine.command(id, params)
            // A new mask is painted next, not the layer it belongs to.
            if (id in NewMasks) engine.command("channel.target", one("channel", "mask"))
            then?.invoke(r)
        } finally {
            refresh()
        }
    }

    internal suspend fun refresh() {
        pages.damage(engine.takeDamage())
        val p = engine.inspect()
        withContext(Dispatchers.Main) {
            val before = picture
            picture = p
            asked++
            if (p != null) {
                if (before != null && p.revision != before.revision) {
                    changes++
                    saved = false
                }
                val size = Size(p.width.toFloat(), p.height.toFloat())
                if (size != view.picture) {
                    view = view.copy(picture = size).fitted(margin)
                    look()
                }
                if (p.revision != before?.revision) {
                    drawThumbnails(p)
                    drawAnts()
                }
                reel.seen(p, before)
            }
        }
    }

    /** Something kept beside the picture has changed. */
    internal fun touch() {
        changes++
        saved = false
    }

    private fun drawThumbnails(p: Picture) {
        thumbsJob?.cancel()
        thumbsJob = scope.launch(line) {
            delay(150)
            val made = p.layers.filter { it.kind == "Pixel" || it.kind == "Shape" || it.smart }.mapNotNull { l ->
                val bytes = ByteArray(THUMB * THUMB * 4)
                engine.thumbnail(l.id, THUMB, bytes)?.takeIf { (w, h) -> (0 until w * h).any { bytes[it * 4 + 3].toInt() != 0 } }?.let { (w, h) -> l.id to imageOf(bytes, w, h) }
            }
            val veils = p.layers.filter { it.hasMask }.mapNotNull { l ->
                val bytes = ByteArray(THUMB * THUMB * 4)
                engine.thumbnail(-1 - l.id, THUMB, bytes)?.let { (w, h) -> l.id to imageOf(bytes, w, h) }
            }
            val whole = ByteArray(256 * 256 * 4)
            val counts = IntArray(256)
            val size = engine.thumbnail(null, 256, whole)
            size?.let { (w, h) ->
                for (i in 0 until w * h) {
                    fun v(c: Int) = whole[i * 4 + c].toInt() and 255
                    if (v(3) > 0) counts[(v(0) * 54 + v(1) * 183 + v(2) * 19) shr 8]++
                }
            }
            withContext(Dispatchers.Main) {
                small = size?.let { (w, h) -> Triple(whole, w, h) }
                overview = size?.let { (w, h) -> imageOf(whole, w, h) }
                histogram = counts
                thumbnails.keys.retainAll(made.map { it.first }.toSet())
                thumbnails.putAll(made)
                masks.keys.retainAll(veils.map { it.first }.toSet())
                masks.putAll(veils)
            }
        }
    }

    /** Finds the selection's edge again: after it changed, and after the zoom did, so it stays sharp. */
    private fun drawAnts() {
        antsJob?.cancel()
        val p = picture
        if (p == null || !p.hasSelection) {
            ants = null
            return
        }
        antsJob = scope.launch(Dispatchers.Default) {
            val f = view.factor
            val side = max(p.width, p.height).ceilDiv(f)
            val bytes = ByteArray(side * side)
            // A page starts at a multiple of its size, so page 0 of the whole picture's size covers it all.
            val path = if (engine.selectionPage(f, 0, 0, side, bytes)) outline(bytes, side, side) else null
            withContext(Dispatchers.Main) { ants = path?.let { it to f.toFloat() } }
        }
    }

    // --- opening and closing ---

    /** The room around a fitted picture. More of it while the rulers take some. */
    var margin = 25f
        set(m) {
            if (m == field) return
            val fits = view.scale == view.fitted(field).scale && view.turn == 0f && view.shift == Offset.Zero
            field = m
            if (fits && picture != null) view = view.fitted(m).copy(flipped = view.flipped)
            if (fits && picture != null) look()
        }

    fun create(name: String, width: Int, height: Int, how: JsonObject = JsonObject(emptyMap())) = run {
        engine.closeAll()
        engine.command("file.new", buildJsonObject {
            put("name", name)
            put("width", width)
            put("height", height)
            how.forEach { (k, v) -> put(k, v) }
        })
        shown()
    }

    /** Shows no picture. What the engine holds is up to the caller. */
    fun forget() {
        picture = null
        pages.clear()
        thumbnails.clear()
    }

    fun open(path: String, name: String) = run {
        engine.closeAll()
        engine.open(path, name)
        shown()
    }

    private suspend fun shown() {
        withContext(Dispatchers.Main) {
            pages.clear()
            thumbnails.clear()
            masks.clear()
            ants = null
            picture = null
            measure = null
            touched = null
            snapshots.clear()
        }
        engine.command("tools.setColors", buildJsonObject { put("foreground", colour.hex) })
        // New guides take the design's colour. Those of a file keep theirs.
        engine.command("prefs.set", buildJsonObject { put("path", "guidesGridAndSlices.guideColor"); put("value", habits.guideColour) })
        engine.takeDamage()
        pages.damage(Damage.All)
        refresh()
        val strange = engine.command("brushflow.strangeProfile") as? JsonObject
        withContext(Dispatchers.Main) {
            strangeProfile = strange?.let { it.word("profile") to it.word("working") }
            fit()
            again()
        }
    }

    // --- the view ---

    fun look() = pages.look(view)

    fun screen(size: Size) {
        if (size == view.screen || size.width <= 0) return
        val fits = view.screen.width <= 1 || view.scale == view.copy().fitted(margin).scale
        view = view.copy(screen = size).let { if (fits) it.fitted(margin).copy(flipped = it.flipped) else it }
        look()
    }

    fun fit() {
        view = view.fitted(margin)
        look()
        drawAnts()
    }

    fun zoomBy(k: Float) {
        val middle = Offset(view.screen.width / 2, view.screen.height / 2)
        view = view.pinched(middle, middle, k, 0f)
        viewSettled()
    }

    fun zoomTo(scale: Float) = zoomBy(scale / view.scale)

    fun turnView(by: Float) {
        val middle = Offset(view.screen.width / 2, view.screen.height / 2)
        view = view.pinched(middle, middle, 1f, by)
        viewSettled()
    }

    /** Brings a place of the picture to the middle of the screen. */
    fun centreOn(p: Offset) {
        view = view.copy(shift = view.shift + Offset(view.screen.width / 2, view.screen.height / 2) - view.toScreen(p))
        look()
    }

    fun flipView() {
        view = view.copy(flipped = !view.flipped)
        look()
    }

    fun viewSettled() {
        view = view.settled()
        look()
        drawAnts()
    }

    // --- common actions ---

    fun undo() {
        if (task?.undo() == true) return
        command("edit.undo")
        trace = emptyList()
        again()
    }

    fun redo() = command("edit.redo").also { again() }

    /** A step back takes the engine's symmetry with it, but the guide is still shown. */
    private fun again() {
        if (guide.now.kind == GuideKind.Symmetry) guide.mirror()
    }

    fun props(layer: Long, change: JsonObjectBuilder.() -> Unit) = command("layer.setProps") {
        put("layer", layer)
        change()
    }

    fun useBrush(b: BrushKind) {
        val t = if (tool in Borrowing || tool in listOf(Tool.Brush, Tool.Eraser, Tool.MixerBrush)) tool else Tool.Brush
        if (t != tool) pick(t)
        // These tools have a round tip of their own, which comes back with a second tap.
        if (t in Borrowing && of(t).brush == b.preset) {
            settings[t] = of(t).copy(brush = null, edits = JsonObject(emptyMap()), taper = Taper())
            return
        }
        val s = of(t).copy(brush = b.preset, edits = JsonObject(emptyMap()), taper = book.tapers[b.preset] ?: Taper())
        settings[t] = s
        if (t in WholeBrush && t != Tool.Brush) settings[Tool.Brush] = of(Tool.Brush).copy(brush = s.brush, edits = s.edits, taper = s.taper)
        run {
            val size = book.sizeOf(b.preset)
            if (size != null) withContext(Dispatchers.Main) { set(t) { copy(size = size) } }
        }
    }

    /** Takes [t] in hand with the brush that paints now. */
    fun brushTo(t: Tool) {
        val s = of(if (inHand.hasBrush) inHand else Tool.Brush)
        pick(t)
        if (s.brush != null) set(t) { copy(brush = s.brush, edits = s.edits, taper = s.taper) }
    }

    /** Every tool that paints with [old] goes on with [new]. */
    fun swapBrush(old: String, new: String?) {
        for ((t, s) in settings.toMap()) if (s.brush == old) settings[t] = s.copy(brush = new)
    }

    /** Takes a tool in hand the way the user kept it. */
    fun useKit(k: ToolPreset) {
        pick(k.tool)
        settings[k.tool] = k.settings
    }

    /** Every palette by its name. The engine keeps them as groups of swatches. */
    var palettes by mutableStateOf<Map<String, List<Color>>>(emptyMap())
        private set

    /** Colours that were painted with, the last one first. */
    var lately by mutableStateOf<List<Color>>(emptyList())

    /** Remembers the colours for the next time; true when a palette itself changed. */
    var keepColours: (library: Boolean) -> Unit = {}
    var colourWay by mutableStateOf(ColourWay.Wheel)
    var harmony by mutableStateOf("Split")

    private suspend fun askPalettes() {
        val all = engine.command("swatches.list").jsonObject.getValue("groups").jsonArray.map { it.jsonObject }.associate { g ->
            g.getValue("name").jsonPrimitive.content to g.getValue("swatches").jsonArray.mapNotNull { colourOf(it.jsonObject.getValue("hex").jsonPrimitive.content) }
        }
        withContext(Dispatchers.Main) { palettes = all }
    }

    /** Takes up the palette of the last time. */
    internal suspend fun startPalette(name: String?) {
        askPalettes()
        withContext(Dispatchers.Main) { name?.let(::usePalette) }
    }

    /** After a palette was written. */
    private suspend fun palettesChanged() {
        askPalettes()
        withContext(Dispatchers.Main) { keepColours(true) }
    }

    fun readPalettes() = run { askPalettes() }

    fun usePalette(name: String) {
        palette = palettes[name] ?: return
        paletteName = name
        keepColours(false)
    }

    fun newPalette(from: List<Color>? = null, name: String = "New palette") {
        palette = from ?: colours.toList()
        paletteName = if (name !in palettes) name else (2..999).map { "$name $it" }.first { it !in palettes }
        keepPalette()
    }

    /** Writes the palette in use to the user's library. */
    fun keepPalette() {
        val name = paletteName
        val all = palette
        run {
            if (engine.command("swatches.list").jsonObject.getValue("groups").jsonArray.any { it.jsonObject.getValue("name").jsonPrimitive.content == name }) engine.command("swatches.deleteGroup", one("group", name))
            engine.command("swatches.newGroup", one("name", name))
            for (c in all) engine.command("swatches.add", buildJsonObject { put("color", c.hex); put("group", name) })
            palettesChanged()
        }
    }

    fun deletePalette(name: String) = run {
        engine.command("swatches.deleteGroup", one("group", name))
        palettesChanged()
    }

    fun renamePalette(name: String, to: String) = run {
        engine.command("swatches.renameGroup", buildJsonObject { put("group", name); put("name", to) })
        withContext(Dispatchers.Main) { if (paletteName == name) paletteName = to }
        palettesChanged()
    }

    fun importPalettes(path: String) = run {
        val before = palettes.keys
        engine.command("swatches.import", one("path", path))
        palettesChanged()
        withContext(Dispatchers.Main) { palettes.keys.firstOrNull { it !in before }?.let(::usePalette) }
    }

    fun dropFromPalette(c: Color) {
        palette = palette - c
        keepPalette()
    }

    /** Keeps the colour in use in the palette. */
    fun keepColour() = addToPalette(listOf(colour))

    /** Every command of the engine, read once. */
    var commands by mutableStateOf<List<app.brushflow.engine.Command>>(emptyList())
        private set

    init {
        readCommands()
    }

    /** Reads the commands again: which of them can be used now depends on the picture. */
    fun readCommands() = run {
        if (book.groups.isEmpty()) book.read()
        val all = engine.commands()
        withContext(Dispatchers.Main) { commands = all }
    }

    fun describe(id: String) = commands.firstOrNull { it.id == id }?.params.orEmpty()

    private var liveJob: Job? = null
    private var liveOpen = false
    private var shownLive: List<Pair<String, JsonObject>> = emptyList()

    /**
     * A command whose settings follow the finger. Each new value takes back the one before, so one undo is enough for
     * all of them. [last] marks the value that stays.
     */
    fun live(id: String, params: JsonObject, last: Boolean = false) = live(listOf(id to params), last)

    /** Several commands that count as one step. */
    fun live(steps: List<Pair<String, JsonObject>>, last: Boolean = false) {
        liveJob?.cancel()
        liveJob = scope.launch(line) {
            try {
                if (liveOpen) engine.command("edit.undo")
                liveOpen = false
                val all = if (last) reel.spread(steps) else null
                together(all ?: steps)
                shownLive = steps
                liveOpen = !last
            } catch (e: EngineError) {
                withContext(Dispatchers.Main) { say(sentence(e.message.orEmpty())) }
            } finally {
                refresh()
            }
        }
    }

    private var bundles = 0

    /** Runs all of [steps] as one step of the history, or none of them. Only from the engine's own thread. */
    fun together(steps: List<Pair<String, JsonObject>>): JsonElement {
        if (steps.size == 1) return engine.command(steps[0].first, steps[0].second)
        val key = JsonPrimitive("bundle ${bundles++}")
        var made = 0
        try {
            return steps.map { (id, params) -> engine.command(id, JsonObject(params + ("coalesce" to key))).also { made++ } }.last()
        } catch (e: EngineError) {
            if (made > 0) engine.command("edit.undo")
            throw e
        }
    }

    /** What a finger works on now in place of the tool: a place that was asked for, the task, or a slide. */
    val grip: Finger? get() = wanted ?: task ?: slide

    var wanted by mutableStateOf<Finger?>(null)
        private set

    /** Asks for a place on the picture. */
    fun askPlace(text: String, then: (Offset) -> Unit) {
        say(text)
        wanted = object : Finger {
            private var at = Offset.Zero
            override fun down(e: Editor, at: Offset, reach: Float) = true.also { this.at = at }
            override fun move(e: Editor, to: Offset) { at = to }
            override fun up(e: Editor) {
                wanted = null
                then(view.toPicture(at))
            }
        }
    }

    /** True while an adjustment layer is in hand and its panel open. */
    val adjusting get() = task == null && pane == null && panelShown && tab == PanelTab.Adjust && !showsBrush && picture?.quickMask != true && picture?.active?.adjustment != null

    /** With an adjustment in hand a finger sets how strong it is, unless it paints. */
    var slides by mutableStateOf(true)
    private val strength = Slide({ picture?.active?.name.orEmpty() }, { (picture?.active?.opacity ?: 1f) * 100 }, 0f..100f) { v, last ->
        picture?.active?.let { l -> live("layer.setProps", buildJsonObject { put("layer", l.id); put("opacity", v / 100) }, last) }
    }
    val slide: Slide? get() = strength.takeIf { adjusting && slides && picture?.masking != true }

    /** Takes back what [live] last showed. */
    fun dropLive() = run {
        if (liveOpen) {
            engine.command("edit.undo")
            liveOpen = false
            refresh()
        }
    }

    fun keepLive() = run {
        val all = if (liveOpen) reel.spread(shownLive) else null
        if (all != null) {
            engine.command("edit.undo")
            together(all)
            refresh()
        }
        liveOpen = false
    }

    /** What strokes go to: the mask of a layer, or the layer itself. */
    fun maskInHand(layer: Long, on: Boolean) = run {
        engine.command("layer.select", buildJsonObject { put("layer", layer) })
        engine.command("channel.target", one("channel", if (on) "mask" else "composite"))
        refresh()
    }

    fun copy() = command("edit.copy", { withContext(Dispatchers.Main) { say("Copied") } })
    fun cut() = command("edit.cut", { withContext(Dispatchers.Main) { say("Cut") } })
    fun paste() = if (habits.pasteAsLayer) command("edit.paste") else run {
        together(listOf("edit.paste" to JsonObject(emptyMap()), "layer.mergeDown" to JsonObject(emptyMap())))
        strokeDone()
    }

    fun pickAt(p: Offset) = run {
        val c = engine.command("document.sampleColor", buildJsonObject {
            put("x", p.x)
            put("y", p.y)
            put("size", 1)
        }).jsonArray.map { it.jsonPrimitive.float }
        if (c.size >= 4 && c[3] > 0f) withContext(Dispatchers.Main) { pickColour(Color(c[0].coerceIn(0f, 1f), c[1].coerceIn(0f, 1f), c[2].coerceIn(0f, 1f))) }
    }

    /** The strokes of the tool in hand. */
    val hand = Hand(this)

    internal fun strokeChanged(d: Damage) = pages.damage(d)
    internal suspend fun strokeDone() {
        refresh()
        withContext(Dispatchers.Main) {
            if (inHand.usesColour && lately.firstOrNull() != colour) {
                lately = (listOf(colour) + (lately - colour)).take(12)
                keepColours(false)
            }
        }
    }

    companion object {
        const val THUMB = 112

        fun sentence(s: String): String {
            val t = s.trim().removePrefix("error: ")
            val why = Regex("^Command `[^`]*` is not available right now: ").replace(t, "")
            return when {
                t.isEmpty() -> "That didn't work"
                "need a pixel layer" in why -> "Pick a layer with a picture on it first"
                else -> why.replaceFirstChar(Char::uppercase)
            }
        }
    }
}

private val StartPalette = listOf(
    0xFF24365E, 0xFF3C4F82, 0xFF7A6F9E, 0xFFD98B84, 0xFFF4B27C, 0xFFFBF0CF,
    0xFFFFC53D, 0xFFE0483E, 0xFF1F5F74, 0xFF2F8F94, 0xFF3FA6A4, 0xFF4D6B57,
).map { Color(it) }

internal fun Int.ceilDiv(n: Int) = (this + n - 1) / n

fun boxOf(a: Offset, b: Offset) = Rect(min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y))

fun number(v: Float): Float = (v * 10).roundToInt() / 10f

internal val clock get() = nowMillis()
