package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import app.brushflow.engine.fontOf
import app.brushflow.ui.Label
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.int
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
    private var warp by mutableStateOf<JsonObject?>(null)
    private val bendNow get() = ((warp?.get("value") as? JsonPrimitive)?.floatOrNull ?: 0f)
    private var boxed by mutableStateOf(false)
    /** Block text the user made here. The engine does not tell it of older ones. */
    private var dynamic by mutableStateOf(false)
    private var antialias by mutableStateOf("smooth")
    private var upright by mutableStateOf(false)
    private var fonts by mutableStateOf<List<String>>(emptyList())
    var tab by mutableStateOf("Type")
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
            warp = i["warp"] as? JsonObject
            boxed = i["shape"]?.let { it !is JsonPrimitive || it.contentOrNull != "Point" } == true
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
        if (tab == "Paragraph") {
            for (c in Curves) Choice(c.first, on = lit(c), side = 13.dp) { curve(c) }
            val now = curve
            ValueSlider("Bend", if (now == null) 0f else bendNow, -100f..100f, Modifier.weight(1f), text = { "${it.roundToInt()}%" }, onDone = { e.keepLive() }) { bend(now ?: "arc", it, false) }
            Choice("Done", side = 13.dp) { e.finishTask() }
            return
        }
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
        Tabs(listOf("Type", "Paragraph", "Styles", "Glyphs"), tab, Modifier.fillMaxWidth(), side = 6.dp) { tab = it }
        if (tab == "Type" || tab == "Paragraph") Field(text, "Text", Modifier.fillMaxWidth(), lines = 6, focus = fresh) { t ->
            text = t
            if (t.isNotEmpty()) live("type.edit", false) { put("text", t) }
        }
        when (tab) {
            "Type" -> Letters()
            "Paragraph" -> Lines()
            "Styles" -> {
                Heading("Character Styles")
                TextStyles(e, "characterStyle")
                if (!LocalUpright.current) ParagraphStyles(e)
            }
            else -> {
                Signs()
                if (!LocalUpright.current) OpenType()
            }
        }
    }

    @Composable
    private fun ParagraphStyles(e: Editor) {
        Heading("Paragraph Styles")
        TextStyles(e, "paragraphStyle")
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
        Heading("Align")
        val marks = listOf(Triple("left", "Left", Lines.TextAlignStart), Triple("center", "Centre", Lines.TextAlignCenter), Triple("right", "Right", Lines.TextAlignEnd), Triple("justify", "Justify", Lines.AlignJustify))
        Grid(marks, 4) { (a, name, icon), m -> IconButton(icon, name, m, on = if (a == "justify") align.startsWith("justify") else a == align, ground = LocalPalette.current.control, iconSize = 20.dp) { set("align", a) } }
        val spaces = listOf(
            Triple("Left indent", "start_indent_pt", "startIndent"), Triple("Right indent", "end_indent_pt", "endIndent"),
            Triple("First line", "first_line_indent_pt", "firstLineIndent"), Triple("Space before", "space_before_pt", "spaceBefore"),
            Triple("Space after", "space_after_pt", "spaceAfter"),
        )
        val fields = spaces.map { (name, from, to) ->
            @Composable { m: Modifier -> NumberField(name, (paragraph[from]?.jsonPrimitive?.floatOrNull ?: 0f) * pxPerPt, m, "px") { set(to, JsonPrimitive(it / pxPerPt)) } }
        }
        Pairs(
            *fields.toTypedArray(),
            { ChoicePicker("Hyphenate", if (paragraph["hyphenate"]?.jsonPrimitive?.booleanOrNull == true) "On" else "Off", listOf("Off", "On"), it) { h -> set("hyphenate", JsonPrimitive(h == "On")) } },
        )
        val ends = linkedMapOf("justify" to "Left", "justifyCenter" to "Centre", "justifyRight" to "Right", "justifyAll" to "Full width")
        if (align in ends) ChoicePicker("Last line", align, ends.keys.toList(), Modifier.fillMaxWidth(), ends::getValue) { set("align", it) }
    }

    private var signs by mutableStateOf(BASIC)
    private var signFont by mutableStateOf<FontFamily?>(null)
    private var part by mutableStateOf("Entire font")
    private var lastSign by mutableStateOf("")

    /** Every sign the font can write. A tapped one goes to the end of the text. */
    @Composable
    private fun Signs() {
        val family = value("font_family")?.contentOrNull.orEmpty()
        LaunchedEffect(family) {
            val r = e.ask { e.engine.command("brushflow.glyphs", buildJsonObject { put("family", family); putJsonArray("added") { e.fontFiles.forEach { add(it) } } }) }?.jsonObject
            val path = r?.get("path")?.jsonPrimitive?.contentOrNull
            signs = r?.get("signs")?.jsonPrimitive?.contentOrNull?.ifEmpty { null } ?: BASIC
            signFont = path?.let(::fontOf)
        }
        Pairs(
            { ChoicePicker("Font", family, fonts, it, { f -> f }) { f -> set("font", f) } },
            { ChoicePicker("Show", part, Parts.keys.toList(), it, { n -> n }) { n -> part = n } },
        )
        val shown = remember(signs, part) { signs.codes().sortedBy { "LNPS".indexOf(it.kind.group).let { g -> if (g < 0) 9 else g } }.filterSigns(Parts.getValue(part)) }
        val p = LocalPalette.current
        LazyVerticalGrid(
            GridCells.Fixed(if (LocalUpright.current) 9 else 6), Modifier.fillMaxWidth().height(306.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            items(shown) { s ->
                val on = s == lastSign
                Box(Modifier.height(46.dp).clip(RoundedCornerShape(12.dp)).background(if (on) p.accent else p.control).tap("Write $s") {
                    lastSign = s
                    text += s
                    e.command("type.insertText") { put("layer", layer); put("text", s) }
                    read()
                }, Alignment.Center) { Label(s, size = 18, weight = FontWeight.SemiBold, colour = if (on) p.onAccent else p.text, more = { signFont?.let { copy(fontFamily = it) } ?: this }) }
            }
        }
        if (shown.isEmpty()) Label("This font has none of these.", size = 13, colour = p.secondary)
    }

    /** True when the letters carry the OpenType feature [tag]. */
    private fun feature(tag: String) = (style["features"] as? JsonArray).orEmpty().any { it.jsonObject["tag"]?.jsonPrimitive?.content == tag && it.jsonObject["value"]?.jsonPrimitive?.content != "0" }

    @Composable
    private fun OpenType() {
        fun on(name: String): Boolean = when (name) {
            "standardLigatures" -> value("ligatures")?.booleanOrNull != false
            "discretionaryLigatures" -> value("discretionary_ligatures")?.booleanOrNull == true
            // The font uses it unless it was switched off.
            "contextualAlternates" -> (style["features"] as? JsonArray).orEmpty().none { it.jsonObject["tag"]?.jsonPrimitive?.content == "calt" && it.jsonObject["value"]?.jsonPrimitive?.content == "0" }
            else -> feature(Features.getValue(name).second)
        }
        Heading("OpenType")
        Grid(Features.entries.toList(), 2) { (id, how), m -> Choice(how.first, m, on = on(id)) { live("type.openType.$id", true) { put("on", !on(id)) } } }
        val lining = feature("lnum")
        val old = feature("onum")
        val wide = feature("tnum")
        val slim = feature("pnum")
        val numerals = when {
            wide && lining -> "tabularLining"
            wide && old -> "tabularOldstyle"
            slim && lining -> "proportionalLining"
            slim && old -> "proportionalOldstyle"
            wide -> "tabular"
            slim -> "proportional"
            lining -> "lining"
            old -> "oldstyle"
            else -> "default"
        }
        val sets = (1..20).filter { feature("ss" + it.toString().padStart(2, '0')) }
        Pairs(
            { ChoicePicker("Numerals", numerals, listOf("default", "lining", "oldstyle", "proportional", "tabular", "proportionalLining", "tabularLining", "proportionalOldstyle", "tabularOldstyle"), it) { n -> live("type.openType.numerals.$n", true) {} } },
            { ChoicePicker("Stylistic Sets", if (sets.isEmpty()) "None" else sets.joinToString(), listOf("None") + (1..20).map { n -> n.toString() }, it, { n -> n }) { n ->
                if (n == "None") for (s in sets) live("type.openType.stylisticSets.set$s", true) { put("on", false) }
                else live("type.openType.stylisticSets.set$n", true) { put("on", n.toInt() !in sets) }
            } },
        )
    }

    /** Text on a curve. Its bend shows on the bar. */
    private val curve get() = (warp?.get("style") as? JsonPrimitive)?.contentOrNull?.removePrefix("warp")?.replaceFirstChar(Char::lowercase)?.takeIf { it != "none" }
    private fun bend(style: String, by: Float, last: Boolean) = live("type.warpText", last) { put("style", style); put("bend", by) }

    private fun lit(c: Triple<String, String, Float>) = if (c.second.isEmpty()) dynamic else curve == c.second && (c.second != "arc" || (bendNow > 75) == (c.first == "Circle"))

    private fun curve(c: Triple<String, String, Float>) = when {
        c.second.isEmpty() -> {
            live(if (dynamic) "type.dynamicText.off" else "type.dynamicText.block", true) {}
            dynamic = !dynamic
        }
        lit(c) -> bend("none", 0f, true)
        else -> bend(c.second, c.third, true)
    }

    @Composable
    private fun Shapes(e: Editor) {
        Heading("Convert to Dynamic Text")
        Grid(Curves, 4, 4.dp) { c, m -> Choice(c.first, m, on = lit(c), side = 4.dp) { curve(c) } }
        val now = curve
        if (now != null && LocalUpright.current) ValueSlider("Bend", bendNow, -100f..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}%" }, onDone = { e.keepLive() }) { bend(now, it, false) }
        Heading("Text box")
        Pairs(
            { Choice("Convert to Paragraph Text", it, enabled = !boxed) { live("type.convertToParagraphText", true) {} } },
            { Choice("Convert to Point Text", it, enabled = boxed) { live("type.convertToPointText", true) {} } },
            { Choice("Paste Lorem Ipsum", it) { live("type.pasteLoremIpsum", true) {} } },
            { Choice("Check Spelling", it, on = spelling != null) { if (spelling == null) check() else spelling = null } },
        )
        spelling?.let { all ->
            if (all.isEmpty()) Label("No misspelt words found.", size = 13, colour = LocalPalette.current.secondary)
            for (w in all.take(12)) {
                Heading(w.word)
                Grid(w.better.take(3), 3, 4.dp) { b, m ->
                    Choice(b, m, side = 4.dp) {
                        e.command("edit.checkSpelling", { check() }) { put("action", "change"); put("layer", layer); put("start", w.from); put("end", w.to); put("word", w.word); put("replace", b) }
                        read()
                    }
                }
            }
        }
        Pairs(
            { ChoicePicker("Orientation", if (upright) "Vertical" else "Horizontal", listOf("Horizontal", "Vertical"), it) { o -> e.command("type.orientation.${o.lowercase()}"); read() } },
            { ChoicePicker("Language", value("language")?.contentOrNull ?: "", Languages.keys.toList(), it, { l -> Languages[l] ?: l }) { l -> set("language", l.ifEmpty { null }.let { t -> if (t == null) kotlinx.serialization.json.JsonNull else JsonPrimitive(t) }) } },
        )
    }

    private class Misspelt(val word: String, val from: Int, val to: Int, val better: List<String>)

    private var spelling by mutableStateOf<List<Misspelt>?>(null)

    private fun check() = e.run {
        val r = e.engine.command("edit.checkSpelling", buildJsonObject { put("layer", layer) }).jsonObject["misspellings"]?.jsonArray.orEmpty().map { it.jsonObject }
        val all = r.map { w -> Misspelt(w.getValue("word").jsonPrimitive.content, w.getValue("start").jsonPrimitive.int, w.getValue("end").jsonPrimitive.int, w["suggestions"]?.jsonArray.orEmpty().map { it.jsonPrimitive.content }) }
        withContext(Dispatchers.Main) { spelling = all }
    }.let {}

    @Composable
    override fun ColumnScope.More(e: Editor) {
        if (tab == "Styles" || tab == "Glyphs") {
            if (LocalUpright.current) if (tab == "Styles") ParagraphStyles(e) else OpenType()
            return
        }
        if (tab == "Paragraph") return Shapes(e)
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

        /** What nearly every font has, for one whose file is not known. */
        val BASIC = "ÀÁÂÄÃÅÆÇÉÑÖØŠŽ&@©®™€£¥§¶†•…«»½¼¾→↑∞" + (33..126).map(Int::toChar).joinToString("") + (161..383).map(Int::toChar).joinToString("") + "–—‘’“”‹›·←↓≈≠≤≥−×÷√∑∏µπΩ°‰№"
        val Parts: Map<String, (Int) -> Boolean> = linkedMapOf(
            "Entire font" to { _ -> true },
            "Letters" to { c -> c.kind.isLetter },
            "Accented letters" to { c -> c.kind.isLetter && c in 0xC0..0x24F },
            "Numbers" to { c -> c.kind.group == 'N' },
            "Punctuation" to { c -> c.kind.group == 'P' },
            "Currency" to { c -> c.kind == CharCategory.CURRENCY_SYMBOL },
            "Symbols and arrows" to { c -> c.kind.group == 'S' },
        )
        val Features = linkedMapOf(
            "standardLigatures" to ("Standard Ligatures" to "liga"), "contextualAlternates" to ("Contextual Alternates" to "calt"),
            "discretionaryLigatures" to ("Discretionary Ligatures" to "dlig"), "swash" to ("Swash" to "swsh"),
            "stylisticAlternates" to ("Stylistic Alternates" to "salt"), "fractions" to ("Fractions" to "frac"),
            "ordinals" to ("Ordinals" to "ordn"), "titlingAlternates" to ("Titling Alternates" to "titl"),
        )
        val Curves = listOf(Triple("Block", "", 0f), Triple("Circle", "arc", 100f), Triple("Arch", "arc", 40f), Triple("Bow", "arcLower", 50f))
        val Languages = linkedMapOf(
            "" to "Not set", "en-US" to "English: USA", "en-GB" to "English: UK", "de" to "German", "fr" to "French", "es" to "Spanish", "it" to "Italian", "pt" to "Portuguese", "nl" to "Dutch",
            "pl" to "Polish", "sv" to "Swedish", "tr" to "Turkish", "ru" to "Russian", "el" to "Greek", "ar" to "Arabic", "he" to "Hebrew", "hi" to "Hindi", "ja" to "Japanese", "zh" to "Chinese", "ko" to "Korean",
        )
        val Weights = mapOf(
            100 to "Thin", 200 to "Extra light", 300 to "Light", 400 to "Regular", 500 to "Medium", 600 to "Semi bold", 700 to "Bold", 800 to "Extra bold", 900 to "Black",
        )
    }
}

/** What a sign is. Those beyond the first 65536 count as symbols. */
private val Int.kind get() = if (this < 0x10000) toChar().category else CharCategory.OTHER_SYMBOL
private val CharCategory.group get() = code[0]
private val CharCategory.isLetter get() = group == 'L'

/** The signs whose code [fits], each as a text of its own. */
private inline fun List<Int>.filterSigns(fits: (Int) -> Boolean): List<String> = filter(fits).map { c -> if (c < 0x10000) c.toChar().toString() else charArrayOf(((c - 0x10000 shr 10) + 0xD800).toChar(), ((c - 0x10000 and 0x3FF) + 0xDC00).toChar()).concatToString() }

private fun String.codes(): List<Int> = buildList {
    var i = 0
    while (i < this@codes.length) {
        val c = this@codes[i++]
        add(if (c.isHighSurrogate() && i < this@codes.length) ((c.code - 0xD800 shl 10) + (this@codes[i++].code - 0xDC00) + 0x10000) else c.code)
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
