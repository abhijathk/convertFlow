package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.dp
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.max
import kotlin.math.roundToInt

// --- the panel ---

@Composable
internal fun GuideSwitches(e: Editor) {
    val r = e.rulers
    val c = r.choice
    Heading("Rulers and guides")
    Toggle("Rulers", c.rulers) { r.toggle(it) }
    Toggle("Guide lines", c.lines) { on -> r.set { copy(lines = on) } }
    Toggle("Snap", c.snap) { on -> r.set { copy(snap = on) } }
    Toggle("Show distances", c.distances) { on -> r.set { copy(distances = on) } }
}

@Composable
internal fun GuideActions(e: Editor) {
    val r = e.rulers
    if (!r.choice.rulers && !r.choice.lines) {
        Label(
            "Rulers are off until you turn them on here, in the View menu or from Search. brushFlow remembers your choice for each picture.",
            Modifier.padding(horizontal = 4.dp), size = 13, colour = LocalPalette.current.secondary, lines = 6,
        )
        return
    }
    var asking by remember { mutableStateOf(false) }
    Box {
        Grid(listOf("New guide", "Columns", "From shape", if (r.choice.lockAll) "Unlock all" else "Lock all"), 2) { name, m ->
            when (name) {
                "New guide" -> Choice(name, m, icon = Lines.Plus) { asking = true }
                "Columns" -> Choice(name, m, icon = Lines.LayoutGrid) { e.start(ColumnsTask(e)) }
                "From shape" -> Choice(name, m, icon = Lines.Shapes) { e.command("view.newGuidesFromShape") }
                else -> Choice(name, m, on = r.choice.lockAll, icon = if (r.choice.lockAll) Lines.LockOpen else Lines.Lock) { r.set { copy(lockAll = !lockAll) } }
            }
        }
        if (asking) NewGuideWindow(e) { asking = false }
    }
}

@Composable
internal fun DrawingGuides(e: Editor) {
    if (e.rulers.choice.lines && e.rulers.guides.isNotEmpty()) Toggle("Paint along guide lines", e.guide.now.alongLines) { on -> e.guide.set { copy(alongLines = on) } }
    Heading("Drawing guides")
    GuideKinds(e, GuideKind.entries.reversed())
    if (e.tool == Tool.Ruler) Measuring(e)
}

/** Everything about guides in one column. A drawing guide that is shown comes first. */
@Composable
internal fun GuidePanel(e: Editor) {
    if (e.guide.now.kind != null) {
        GuideKinds(e)
        GuideSettings(e)
        GuideSwitches(e)
        GuideActions(e)
    } else {
        GuideSwitches(e)
        GuideActions(e)
        DrawingGuides(e)
    }
}

// --- the windows ---

private const val CANT_READ = "That isn't a length. Try 3000, 20 mm, 50%, 1/3 or 6000/4."

/** A field that keeps what is typed until Done, and says so when it can't be read. */
@Composable
internal fun PlaceField(e: Editor, name: String, value: String, modifier: Modifier, onPlace: (String) -> Boolean) {
    var typed by remember(value) { mutableStateOf<String?>(null) }
    fun done() {
        val t = typed ?: return
        if (!onPlace(t)) e.say(CANT_READ)
        typed = null
    }
    Field(typed ?: value, name, modifier, onDone = ::done) { typed = it }
}

/** Everything that can be done to one guide. */
@Composable
internal fun GuideWindow(e: Editor, g: GuideAt) = Floating({ e.rulers.open = null }) {
    val r = e.rulers
    var asking by remember(g.key) { mutableStateOf<String?>(null) }
    var colours by remember { mutableStateOf(false) }
    val p = LocalPalette.current
    Column(Modifier.width(276.dp).heightIn(max = 620.dp).verticalScroll(rememberScrollState()).padding(5.dp), Arrangement.spacedBy(8.dp)) {
        Label("This guide", Modifier.padding(start = 1.dp, bottom = 2.dp), size = 18, weight = Strong)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            fun go(at: Double?): Boolean {
                if (at == null || at < 0 || at > r.length(g.vertical)) return false
                r.move(g, at)
                return true
            }
            PlaceField(e, "Position", r.placeText(g.vertical, g.at), Modifier.weight(1f)) { go(r.place(g.vertical, it)) }
            val part = short(g.at / r.length(g.vertical) * 100, 2) + "%"
            ChoicePicker("Same as", part, listOf("Start", "25%", "One third", "Centre", "Two thirds", "75%", "End"), Modifier.weight(1f), { it }) { w ->
                go(r.length(g.vertical) * mapOf("Start" to .0, "25%" to .25, "One third" to 1 / 3.0, "Centre" to .5, "Two thirds" to 2 / 3.0, "75%" to .75, "End" to 1.0).getValue(w))
            }
        }
        Grid(listOf("Mirror", "Copy", "Repeat"), 3) { name, m ->
            Choice(name, m, on = asking == name) { if (name == "Mirror") { r.mirror(g); r.open = null } else asking = if (asking == name) null else name }
        }
        asking?.let { what ->
            var by by remember(what) { mutableStateOf(r.distanceText(g.vertical, r.length(g.vertical) / 10)) }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                fun done() {
                    val d = r.distance(g.vertical, by)
                    if (d == null || d == 0.0) {
                        e.say(CANT_READ)
                        return
                    }
                    if (what == "Copy") r.copy(g, d) else r.repeat(g, d)
                    r.open = null
                }
                Field(by, "Distance", Modifier.weight(1f), onDone = ::done) { by = it }
                Choice("Add", Modifier.width(88.dp), on = true, onTap = ::done)
            }
        }
        val locked = r.locked(g)
        Grid(listOf("Lock", "Colour", "Delete", "Select between"), 2) { name, m ->
            when (name) {
                "Lock" -> Choice(if (locked) "Unlock" else "Lock", m, on = locked, icon = if (locked) Lines.LockOpen else Lines.Lock) { if (r.choice.lockAll) r.set { copy(lockAll = false) } else r.lock(g) }
                "Colour" -> Choice(name, m, on = colours, icon = Lines.Palette) { colours = !colours }
                "Delete" -> Choice(name, m, icon = Lines.Trash) { r.delete(g) }
                else -> Choice(name, m) { r.selectBetween(g) }
            }
        }
        if (colours) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
            for ((name, hex) in GuideColours) Box(
                Modifier.size(44.dp).tap(name) { r.recolour(g, hex) }, Alignment.Center,
            ) { Box(Modifier.size(if (g.colour == hex) 36.dp else 28.dp).background(colourOf(hex) ?: GuideColour, CircleShape)) }
        }
        Label("Type a number, a unit or a sum: 20 mm, 1/3 or 6000/4.", size = 13, colour = p.secondary, lines = 3)
    }
}

private val GuideColours = listOf("Teal" to "#45b3b6", "Blue" to "#2f7fc1", "Violet" to "#8f8ff0", "Pink" to "#dc6bb0", "Red" to "#ef6058", "Green" to "#6fbf5f")

@Composable
private fun NewGuideWindow(e: Editor, close: () -> Unit) = Floating(close) {
    var vertical by remember { mutableStateOf(true) }
    var at by remember { mutableStateOf("50%") }
    Column(Modifier.width(276.dp).padding(5.dp), Arrangement.spacedBy(8.dp)) {
        Label("New guide", Modifier.padding(start = 1.dp, bottom = 2.dp), size = 18, weight = Strong)
        Grid(listOf("Vertical", "Horizontal"), 2) { name, m -> Choice(name, m, on = (name == "Vertical") == vertical) { vertical = name == "Vertical" } }
        fun done() {
            val v = e.rulers.place(vertical, at)
            if (v == null) {
                e.say(CANT_READ)
                return
            }
            if (!e.rulers.choice.lines) e.rulers.set { copy(lines = true) }
            e.rulers.add(vertical, v)
            close()
        }
        Field(at, "Position", Modifier.fillMaxWidth(), onDone = ::done) { at = it }
        Choice("Add guide", Modifier.fillMaxWidth(), on = true, onTap = ::done)
    }
}

/** What opens from the corner between the rulers. */
@Composable
internal fun RulerWindow(e: Editor) = Floating({ e.rulers.cornerOpen = false }) {
    val r = e.rulers
    val c = r.choice
    val p = e.picture ?: return@Floating
    Column(Modifier.width(244.dp).padding(5.dp), Arrangement.spacedBy(8.dp)) {
        Label("Rulers", Modifier.padding(start = 1.dp, bottom = 2.dp), size = 18, weight = Strong)
        Grid(RulerUnit.entries, 3) { u, m -> Choice(u.label, m, on = u == c.unit) { r.set { copy(unit = u) } } }
        val now = short(p.resolution, 2) + " px per inch"
        ChoicePicker("Picture print size", now, listOf("72 px per inch", "96 px per inch", "150 px per inch", "240 px per inch", "300 px per inch", "600 px per inch"), Modifier.fillMaxWidth(), { it }) { w ->
            // Only what a pixel measures changes, never the pixels.
            e.command("image.imageSize") { put("resolution", w.substringBefore(' ').toInt()); put("resample", false) }
        }
        Heading("Start counting from")
        val centre = listOf(p.width / 2.0, p.height / 2.0)
        Grid(listOf("Top left", "Centre", "Drag to set"), 2) { name, m ->
            Choice(name, m, on = when (name) {
                "Top left" -> p.zero == listOf(0.0, 0.0)
                "Centre" -> p.zero == centre
                else -> p.zero != listOf(0.0, 0.0) && p.zero != centre
            }) {
                when (name) {
                    "Top left" -> r.zero(0.0, 0.0)
                    "Centre" -> r.zero(centre[0], centre[1])
                    else -> {
                        r.cornerOpen = false
                        r.zeroAsked = true
                        e.say("Touch the picture where counting should start.")
                    }
                }
            }
        }
        Toggle("Mark the selected layer", c.shade) { on -> r.set { copy(shade = on) } }
        Grid(listOf("Hide rulers"), 2) { name, m -> Choice(name, m) { r.cornerOpen = false; r.toggle(false) } }
    }
}

// --- columns and margins ---

/** Guides for columns, rows and margins, tried on the picture before they are placed. */
class ColumnsTask(private val e: Editor) : Task("Columns and margins") {
    private val p = e.picture
    private val most = max(1, minOf(p?.width ?: 1, p?.height ?: 1))
    private var kind by mutableStateOf("4 columns")
    private var columns by mutableStateOf(4)
    private var rows by mutableStateOf(1)
    private var gap by mutableStateOf(nice(most / 27f))
    private var same by mutableStateOf(true)
    private var margins by mutableStateOf(List(4) { nice(most / 13f) })
    private var centre by mutableStateOf(false)
    private var clear by mutableStateOf(false)
    private var place by mutableStateOf("Canvas")
    private var shown by mutableStateOf(true)

    override val buttons get() = false

    init {
        if (!e.rulers.choice.lines) e.rulers.set { copy(lines = true) }
    }

    private fun nice(v: Float): Float {
        val s = if (v > 200) 50 else if (v > 40) 10 else 1
        return ((v / s).roundToInt() * s).toFloat()
    }

    private fun pick(name: String) {
        kind = name
        when (name) {
            "3 columns", "4 columns", "6 columns" -> { columns = name.first().digitToInt(); rows = 1 }
            "Thirds", "Golden" -> { columns = 3; rows = 3; gap = 0f; margins = List(4) { 0f } }
        }
    }

    /** Top, left, bottom and right, with the way from the canvas to the frame in them. */
    private fun frame(): List<Double> {
        val b = p?.active?.bounds?.takeIf { place == "Layer" && it.size == 4 && it[2] > 0 }
        val off = if (b == null) List(4) { 0.0 } else {
            listOf(b[1], b[0], p.height - b[1] - b[3], p.width - b[0] - b[2]).map { it.coerceAtLeast(0.0) }
        }
        return off.zip(margins) { a, m -> a + m }
    }

    private fun layout(): JsonObject = buildJsonObject {
        put("columns", columns)
        put("rows", if (rows > 1) rows else 0)
        put("gutter", gap)
        putJsonArray("margin") { frame().forEach { add(it) } }
        put("centerColumns", centre)
        put("target", if (place == "Artboard") "selectedArtboards" else "document")
    }

    private fun golden(): List<GuideAt> {
        val (top, left, bottom, right) = frame()
        val w = (p?.width ?: 0) - left - right
        val h = (p?.height ?: 0) - top - bottom
        return listOf(.381966, .618034).flatMap { listOf(GuideAt(true, left + w * it), GuideAt(false, top + h * it)) }
    }

    /** The columns themselves, to be tinted. */
    private fun fields(): List<Rect> {
        val q = p ?: return emptyList()
        if (place == "Artboard" || kind == "Golden" || gap == 0f) return emptyList()
        val (top, left, bottom, right) = frame().map { it.toFloat() }
        val w = (q.width - left - right - gap * (columns - 1)) / columns
        val h = (q.height - top - bottom - gap * (rows - 1)) / rows
        if (w <= 0 || h <= 0) return emptyList()
        return (0 until rows).flatMap { y -> (0 until columns).map { x -> Rect(Offset(left + x * (w + gap), top + y * (h + gap)), Size(w, h)) } }
    }

    private fun tryOut() {
        e.rulers.tint = if (shown) fields() else emptyList()
        if (!shown) {
            e.rulers.preview = emptyList()
            return
        }
        if (kind == "Golden") {
            e.rulers.preview = golden()
            return
        }
        e.run {
            val o = e.engine.command("brushflow.guideLayout", layout()).jsonObject
            fun list(name: String, vertical: Boolean) = o.getValue(name).jsonArray.map { GuideAt(vertical, it.jsonPrimitive.double) }
            if (e.task === this@ColumnsTask && shown) e.rulers.preview = list("vertical", true) + list("horizontal", false)
        }
    }

    override fun finish() {
        cancel()
        if (kind == "Golden") e.rulers.add("Golden Guides", golden()) else e.command("view.newGuideLayout", JsonObject(layout() + ("clearExisting" to JsonPrimitive(clear))))
    }

    override fun cancel() {
        e.rulers.preview = emptyList()
        e.rulers.tint = emptyList()
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        LaunchedEffect(kind, columns, rows, gap, margins, place, centre, shown) { tryOut() }
        Grid(listOf("3 columns", "4 columns", "6 columns", "Thirds", "Golden", "Custom"), 3) { name, m -> Choice(name, m, on = name == kind) { pick(name) } }
        val r = e.rulers
        fun px(v: Float) = r.distanceText(true, v.toDouble())
        fun own(set: () -> Unit) {
            kind = "Custom"
            set()
        }
        ValueSlider("Columns", columns.toFloat(), 1f..12f, text = { it.roundToInt().toString() }) { v -> if (v.roundToInt() != columns) own { columns = v.roundToInt() } }
        ValueSlider("Gap", gap, 0f..most / 4f, curve = 2f, text = ::px) { v -> own { gap = v.roundToInt().toFloat() } }
        ValueSlider("Rows", rows.toFloat(), 1f..12f, text = { it.roundToInt().toString() }) { v -> if (v.roundToInt() != rows) own { rows = v.roundToInt() } }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        val r = e.rulers
        fun px(v: Float) = r.distanceText(true, v.toDouble())
        Heading("Margins")
        Toggle("Same on every side", same) { same = it; if (it) margins = List(4) { margins[0] } }
        if (same) {
            ValueSlider("Margin", margins[0], 0f..most / 3f, curve = 2f, text = ::px) { v -> margins = List(4) { v.roundToInt().toFloat() } }
        } else for ((i, name) in listOf("Top", "Left", "Bottom", "Right").withIndex()) key(name) {
            ValueSlider(name, margins[i], 0f..most / 3f, curve = 2f, text = ::px) { v -> margins = margins.mapIndexed { j, m -> if (i == j) v.roundToInt().toFloat() else m } }
        }
        Toggle("Centre the columns", centre) { centre = it }
        Toggle("Clear old guides", clear) { clear = it }
        Heading("Place on")
        Grid(listOf("Canvas", "Layer", "Artboard"), 3) { name, m -> Choice(name, m, on = name == place) { place = name } }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Preview", on = shown) { shown = !shown }
        Choice("Cancel") { e.cancelTask() }
        Choice("Apply", on = true) { e.finishTask() }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        Choice("Preview", Modifier.weight(1f), on = shown) { shown = !shown }
        Choice("Cancel", Modifier.weight(1f)) { e.cancelTask() }
        Choice("Apply", Modifier.weight(1f), on = true) { e.finishTask() }
    }
}
