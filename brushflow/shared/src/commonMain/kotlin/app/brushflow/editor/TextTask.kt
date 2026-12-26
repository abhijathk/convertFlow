package app.brushflow.editor

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.dp
import app.brushflow.icons.Icon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Picker
import app.brushflow.ui.Tabs
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.roundToInt

/** Writing and shaping one text layer. */
class TextTask(private val e: Editor, private val layer: Long, private val fresh: Boolean) : Task("") {
    override val buttons get() = false
    private var text by mutableStateOf("")
    private var style by mutableStateOf(JsonObject(emptyMap()))
    private var paragraph by mutableStateOf(JsonObject(emptyMap()))
    private var antialias by mutableStateOf("smooth")
    private var upright by mutableStateOf(false)
    private var fonts by mutableStateOf<List<String>>(emptyList())
    private var tab by mutableStateOf("Type")
    private var frame by mutableStateOf<Corners?>(null)
    private var size by mutableStateOf(0f)
    private var pxPerPt = 1f
    private var grabbed: Int? = null
    private var last = Offset.Zero
    private var begin: Corners? = null
    private var beginSize = 0f
    private var moved = Offset.Zero

    init {
        e.run {
            val all = e.engine.command("type.fonts").jsonObject["families"]?.jsonArray?.map { it.jsonPrimitive.content }.orEmpty()
            withContext(Dispatchers.Main) { fonts = all }
        }
        read()
    }

    private fun read() = e.run {
        val i = e.engine.command("type.info", buildJsonObject { put("layer", layer) }).jsonObject
        withContext(Dispatchers.Main) {
            text = i["text"]?.jsonPrimitive?.content.orEmpty()
            style = i["runs"]?.jsonArray?.firstOrNull()?.jsonObject?.get("style")?.jsonObject ?: style
            paragraph = i["paragraphs"]?.jsonArray?.firstOrNull()?.jsonObject?.get("style")?.jsonObject ?: paragraph
            antialias = i["antialias"]?.jsonPrimitive?.content?.lowercase() ?: "smooth"
            upright = i["orientation"]?.jsonPrimitive?.content == "Vertical"
            pxPerPt = i["pxPerPt"]?.jsonPrimitive?.floatOrNull ?: 1f
            size = (style["size_pt"]?.jsonPrimitive?.floatOrNull ?: 12f) * pxPerPt
            val b = i["bounds"]?.jsonArray?.mapNotNull { it.jsonPrimitive.floatOrNull }
            // Room around the letters, so the handles don't cover them.
            frame = b?.takeIf { it.size == 4 }?.let { (l, t, r, d) -> (d - t) * .12f + 4f / e.view.scale.coerceAtLeast(.01f) to listOf(l, t, r, d) }
                ?.let { (room, v) -> Corners.box(v[0] - room, v[1] - room, v[2] - v[0] + room * 2, v[3] - v[1] + room * 2) }
        }
    }

    private fun live(id: String, last: Boolean, params: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit) {
        e.live(id, buildJsonObject { put("layer", layer); params() }, last)
        read()
    }

    private fun set(name: String, v: JsonElement, last: Boolean = true) = live("type.setStyle", last) { put(name, v) }
    private fun set(name: String, v: String) = set(name, JsonPrimitive(v))

    private fun size(px: Float, last: Boolean) {
        size = px.coerceIn(1f, 5000f)
        set("size", JsonPrimitive((size / pxPerPt).coerceIn(.01f, 1296f)), last)
    }

    override fun finish() {
        e.keepLive()
        if (text.isBlank()) e.command("layer.delete.layer")
    }

    override fun leave() = finish()
    override fun cancel() = finish()

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        val f = frame ?: return false
        last = e.view.toPicture(at)
        begin = f
        beginSize = size
        moved = Offset.Zero
        grabbed = f.grab(e, at, reach) ?: if (last in f) INSIDE else null
        if (grabbed == null) {
            // A tap beside the text ends it.
            e.finishTask()
            return true
        }
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val f = begin ?: return
        val p = e.view.toPicture(to)
        when (val g = grabbed) {
            null -> Unit
            INSIDE -> {
                moved = p - last
                live("type.edit", false) { putJsonArray("move") { add(moved.x); add(moved.y) } }
            }
            else -> size(beginSize * f.pulled(g, p, g % 2 == 0).let { if (g == 3 || g == 7) it.width / f.width else it.height / f.height }, false)
        }
    }

    override fun up(e: Editor) {
        if (grabbed != null) e.keepLive()
        grabbed = null
    }

    override fun DrawScope.over(e: Editor) {
        frame?.let { frame(e, it, Color(0xFFFFC53D)) }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Horizontal", on = !upright, side = 13.dp) { e.command("type.orientation.horizontal"); read() }
        Choice("Vertical", on = upright, side = 13.dp) { e.command("type.orientation.vertical"); read() }
        Choice("Type Mask", side = 13.dp) {
            e.finishTask()
            e.command("type.createSelection")
        }
        Choice("Warp Text", side = 13.dp) { e.finishTask(); e.menu("type.warpText") }
        ValueSlider("Size", size, 1f..2000f, Modifier.weight(1f), 3f, { "${it.roundToInt()} px" }, onDone = { e.keepLive() }) { size(it, false) }
        Choice("Done", side = 13.dp) { e.finishTask() }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) = ValueSlider("Size", size, 1f..2000f, Modifier.fillMaxWidth(), 3f, { "${it.roundToInt()} px" }, onDone = { e.keepLive() }) { size(it, false) }

    private fun value(name: String) = style[name]?.let { it as? JsonPrimitive }
    private fun on(name: String) = value(name)?.booleanOrNull == true

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Tabs(listOf("Type", "Paragraph"), tab, Modifier.fillMaxWidth()) { tab = it }
        Field(text, "Text", Modifier.fillMaxWidth(), lines = 6, focus = fresh) { t ->
            text = t
            if (t.isNotEmpty()) live("type.edit", false) { put("text", t) }
        }
        if (tab == "Type") Letters() else Lines()
    }

    @Composable
    private fun Letters() {
        val upright = LocalUpright.current
        val weight = value("weight")?.floatOrNull?.roundToInt() ?: 400
        val picks: List<@Composable (Modifier) -> Unit> = listOf(
            { ChoicePicker("Font", value("font_family")?.contentOrNull.orEmpty(), fonts, it, { f -> f }) { f -> set("font", f) } },
            { ChoicePicker("Style", weight.toString(), Weights.keys.map { w -> w.toString() }, it, { w -> Weights[w.toInt()] ?: w }) { w -> set("weight", JsonPrimitive(w.toInt())) } },
            { NumberField("Size", size, it, "px") { s -> if (s > 0) size(s, true) } },
            {
                val lead = (value("leading_pt")?.floatOrNull ?: 0f) * pxPerPt
                NumberField("Line height", lead, it, if (lead == 0f) "is automatic" else "px") { v -> set("leading", if (v > 0) JsonPrimitive(v / pxPerPt) else JsonPrimitive("auto")) }
            },
            { NumberField("Tracking", value("tracking")?.floatOrNull ?: 0f, it) { v -> set("tracking", JsonPrimitive(v.coerceIn(-1000f, 10000f))) } },
            { ChoicePicker("Kerning", value("kerning")?.contentOrNull?.lowercase() ?: "metrics", listOf("metrics", "optical", "off"), it) { k -> set("kerning", k) } },
            { Picker("Colour", "One in hand", it) { set("color", e.colour.hex) } },
            { ChoicePicker("Anti-Alias", antialias, listOf("none", "sharp", "crisp", "strong", "smooth"), it) { a -> live("type.edit", true) { put("antialias", a) } } },
        )
        Pairs(*picks.toTypedArray())
        if (!upright) {
            Heading("Style")
            Marks()
        }
    }

    @Composable
    private fun Marks() {
        class Mark(val name: String, val icon: Icon, val on: Boolean, val act: () -> Unit)
        val bold = (value("weight")?.floatOrNull ?: 400f) >= 600 || on("faux_bold")
        val base = value("baseline")?.contentOrNull
        val caps = value("caps")?.contentOrNull
        fun turn(name: String, on: Boolean) = set(name, JsonPrimitive(!on))
        val marks = listOf(
            Mark("Bold", Lines.Bold, bold) { set("weight", JsonPrimitive(if (bold) 400 else 700)) },
            Mark("Italic", Lines.Italic, on("italic") || on("faux_italic")) { turn("italic", on("italic") || on("faux_italic")) },
            Mark("Underline", Lines.Underline, on("underline")) { turn("underline", on("underline")) },
            Mark("Strikethrough", Lines.Strikethrough, on("strikethrough")) { turn("strikethrough", on("strikethrough")) },
            Mark("Superscript", Lines.Superscript, base == "Superscript") { set("baseline", if (base == "Superscript") "normal" else "superscript") },
            Mark("Subscript", Lines.Subscript, base == "Subscript") { set("baseline", if (base == "Subscript") "normal" else "subscript") },
            Mark("All capitals", Lines.CaseUpper, caps == "All") { set("caps", if (caps == "All") "normal" else "all") },
            Mark("Small capitals", Lines.CaseLower, caps == "Small") { set("caps", if (caps == "Small") "normal" else "small") },
        )
        Grid(marks, 4) { m, mod -> IconButton(m.icon, m.name, mod, on = m.on, ground = LocalPalette.current.control, iconSize = 20.dp, onTap = m.act) }
    }

    @Composable
    private fun Lines() {
        val align = paragraph["align"]?.jsonPrimitive?.contentOrNull?.replaceFirstChar(Char::lowercase) ?: "left"
        Heading("Alignment")
        Grid(listOf("left" to "Left", "center" to "Centre", "right" to "Right", "justify" to "Justify", "justifyCenter" to "Last centred", "justifyRight" to "Last right", "justifyAll" to "Every line"), 3) { (a, name), m ->
            Choice(name, m, on = a == align, side = 4.dp) { set("align", a) }
        }
        Heading("Spacing (pt)")
        val all = listOf(
            Triple("Left indent", "start_indent_pt", "startIndent"), Triple("Right indent", "end_indent_pt", "endIndent"),
            Triple("First line", "first_line_indent_pt", "firstLineIndent"), Triple("Space before", "space_before_pt", "spaceBefore"),
            Triple("Space after", "space_after_pt", "spaceAfter"),
        )
        Grid(all, 2) { (name, from, to), m -> NumberField(name, paragraph[from]?.jsonPrimitive?.floatOrNull ?: 0f, m) { set(to, JsonPrimitive(it)) } }
        Choice("Hyphenate", Modifier.fillMaxWidth(), on = paragraph["hyphenate"]?.jsonPrimitive?.booleanOrNull == true) {
            set("hyphenate", JsonPrimitive(paragraph["hyphenate"]?.jsonPrimitive?.booleanOrNull != true))
        }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        if (LocalUpright.current) {
            Marks()
            Pairs(
                { Choice("Warp Text", it) { e.finishTask(); e.menu("type.warpText") } },
                { Choice("Convert to Shape", it) { e.finishTask(); e.menu("type.convertToShape") } },
                { Choice(if (upright) "Vertical" else "Horizontal", it) { e.command(if (upright) "type.orientation.horizontal" else "type.orientation.vertical"); read() } },
                { Choice("Done", it, on = true) { e.finishTask() } },
            )
            return
        }
        Heading("Convert")
        Commands(
            e, "Create Work Path" to "type.createWorkPath", "Convert to Shape" to "type.convertToShape", "Rasterise Type Layer" to "type.rasterizeTypeLayer",
            "Match Font" to "type.matchFont",
        )
        Heading("Fonts and language")
        Commands(
            e, "Update All Text Layers" to "type.updateAllTextLayers", "Replace All Missing Fonts" to "type.replaceAllMissingFonts",
            "Load Default Type Styles" to "type.loadDefaultTypeStyles", "Save Default Type Styles" to "type.saveDefaultTypeStyles",
        )
    }

    private companion object {
        const val INSIDE = -1
        val Weights = mapOf(
            100 to "Thin", 200 to "Extra light", 300 to "Light", 400 to "Regular", 500 to "Medium", 600 to "Semi bold", 700 to "Bold", 800 to "Extra bold", 900 to "Black",
        )
    }
}

/** Opens the text under [p], or starts a new one there. */
fun Editor.writeAt(p: Offset, vertical: Boolean) {
    val old = picture?.layers?.firstOrNull { l ->
        l.kind == "Type" && l.visible && l.bounds.size == 4 && p.x >= l.bounds[0] && p.x <= l.bounds[0] + l.bounds[2] && p.y >= l.bounds[1] && p.y <= l.bounds[1] + l.bounds[3]
    }
    if (old != null) {
        command("layer.select") { put("layer", old.id) }
        start(TextTask(this, old.id, false))
        return
    }
    val size = now.size
    val points = size * 72 / (picture?.resolution?.toFloat() ?: 72f)
    command("type.create", { made ->
        val id = made.jsonObject["layer"]?.jsonPrimitive?.contentOrNull?.toLongOrNull()
        if (id != null) withContext(Dispatchers.Main) { start(TextTask(this@writeAt, id, true)) }
    }) {
        put("x", p.x)
        put("y", p.y)
        put("text", "Text")
        put("size", points.coerceIn(.01f, 1296f))
        put("color", colour.hex)
        if (vertical) put("orientation", "vertical")
    }
}
