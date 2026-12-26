package app.brushflow.editor

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.brushflow.app.mainColours
import app.brushflow.engine.imageOf
import app.brushflow.engine.words
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Tabs
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.shade
import app.brushflow.ui.tap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.roundToInt

// --- patterns and styles ---

private var pattern by mutableStateOf<String?>(null)
private var style by mutableStateOf<String?>(null)

/** One picture to tap in a grid of three. */
@Composable
private fun Cell(name: String, image: ImageBitmap?, on: Boolean, m: Modifier, onTap: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(12.dp)
    Box(m.height(54.dp).clip(shape).background(p.control).then(if (on) Modifier.border(3.dp, p.accent, shape) else Modifier).tap(name, onTap = onTap), Alignment.Center) {
        if (image != null) Image(image, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    }
}

private val sheet = "file.new" to buildJsonObject { put("width", 96); put("height", 54); put("background", "transparent") }

@Composable
internal fun PatternCells(e: Editor) {
    val list = e.told("pattern.presets.list")
    for (g in list.rows("groups")) {
        Heading(g.word("name"))
        Grid(g.rows("patterns"), 3, 4.dp) { t, m ->
            val id = t.word("id")
            Cell(t.word("name"), e.sample("pattern $id", 96, 54, "edit.fill" to buildJsonObject { put("contents", "pattern"); put("pattern", id) }), id == pattern, m) {
                pattern = id
                e.say(t.word("name"))
                e.command("pattern.presets.select") { put("pattern", id); put("applyToLayer", false) }
            }
        }
    }
}

@Composable
internal fun PatternWork(e: Editor, links: EditorLinks) {
    var naming by remember { mutableStateOf(false) }
    val on = pattern
    Acts(2,
        Act("Define Pattern") { naming = true }, Act("Fill a new layer", on != null) { e.command("pattern.presets.apply") { put("pattern", on!!) } },
        Act("Import") { links.pick { path -> e.command("pattern.import", { kept(e) }) { put("path", path) } } },
        Act("Export", on != null) { links.keep("brushFlow patterns.pat", "pattern.export", buildJsonObject { putJsonArray("patterns") { add(on!!) } }) },
        Act("Delete", on != null) { e.command("pattern.delete", { withContext(Dispatchers.Main) { pattern = null }; kept(e) }) { put("pattern", on!!) } },
    )
    if (naming) NameWindow("Define Pattern", "The picture, or the part of it that is selected, becomes a pattern.", "My pattern", { naming = false }) { name ->
        e.command("edit.definePattern", { e.book.read(); kept(e) }) { put("name", name) }
    }
}

private suspend fun kept(e: Editor) { e.engine.command("brushflow.keepLibrary") }

@Composable
internal fun StyleCells(e: Editor) {
    val list = e.told("style.presets.list")
    for (g in list.rows("groups")) {
        Heading(g.word("name"))
        Grid(g.rows("presets"), 3, 4.dp) { s, m ->
            val name = s.word("name")
            val image = e.sample(
                "style $name", 96, 54,
                "shape.create" to buildJsonObject { put("kind", "roundedRect"); putJsonArray("rect") { add(16); add(10); add(64); add(34) }; putJsonArray("radii") { repeat(4) { add(9) } }; put("fill", "#8d8fae") },
                "style.presets.apply" to buildJsonObject { put("preset", name); put("group", g.word("name")) },
            )
            Cell(name, image, name == style, m) {
                style = name
                e.command("style.presets.apply", { withContext(Dispatchers.Main) { e.say(name) } }) { put("preset", name); put("group", g.word("name")) }
            }
        }
    }
}

@Composable
internal fun StyleWork(e: Editor, links: EditorLinks) {
    var naming by remember { mutableStateOf(false) }
    val on = style
    Acts(2,
        Act("New style") { naming = true }, Act("Clear Layer Style") { style = null; e.command("layer.layerStyle.clear") },
        Act("Import") { links.pick { path -> e.command("style.presets.importAsl", { kept(e) }) { put("path", path) } } },
        Act("Export", on != null) { links.keep("$on.asl", "style.presets.exportAsl", buildJsonObject { putJsonArray("styles") { add(on!!) } }) },
        Act("Edit this layer's style") { e.menu("layer.layerStyle.blendingOptions") },
        Act("Delete", on != null) { e.command("style.presets.edit", { withContext(Dispatchers.Main) { style = null }; kept(e) }) { put("action", "delete"); put("preset", on!!) } },
    )
    if (naming) NameWindow("New style", "It keeps the look of the picked layer.", "My style", { naming = false }) { name -> e.command("style.presets.new", { withContext(Dispatchers.Main) { style = name }; kept(e) }) { put("name", name) } }
}

// --- text styles ---

@Composable
internal fun TextStyles(e: Editor, kind: String) {
    val list = e.told("type.$kind.list", kind)
    val now = (list?.get("current") as? JsonObject)?.word(if (kind == "characterStyle") "character" else "paragraph")
    val type = e.picture?.active?.kind.let { it == "Text" || it == "Type" }
    var naming by remember { mutableStateOf<String?>(null) }
    Close {
        for (s in list.rows("styles")) {
            val id = s.word("id")
            val how = (s["resolved"] as? JsonObject)?.let { r ->
                if (kind == "characterStyle") "${r.word("font_family")} ${number(r.number("size_pt")).toString().removeSuffix(".0")}" else words(r.word("align")).ifEmpty { "Left" }
            }.orEmpty()
            PaneRow(s.word("name"), how, id == now && type, if (kind == "characterStyle") Lines.Type else Lines.AlignJustify, onLong = if (id == "0") null else ({ naming = id })) {
                if (type) e.command("type.$kind.apply") { put("id", s.getValue("id")) } else e.say("Pick a text layer first")
            }
        }
    }
    val own = now != null && now != "0" && now.isNotEmpty()
    Acts(2,
        Act("New style", type) { naming = "" }, Act("Redefine", type && own) { e.command("type.$kind.redefine") },
        Act("Clear changes", type) { e.command("type.$kind.clearOverride") }, Act("Delete", own) { e.command("type.$kind.delete") { put("id", now!!.toInt()) } },
    )
    naming?.let { id ->
        NameWindow(if (id.isEmpty()) "New style" else "Rename style", "", list.rows("styles").firstOrNull { it.word("id") == id }?.word("name") ?: "My style", { naming = null }) { name ->
            if (id.isNotEmpty()) e.command("type.$kind.rename") { put("id", id.toInt()); put("name", name) }
            else e.command("type.$kind.new", { r ->
                // It starts with the look of the text in hand.
                val made = (r as JsonObject).getValue("id")
                e.engine.command("type.$kind.apply", buildJsonObject { put("id", made); put("clearOverrides", false) })
                e.engine.command("type.$kind.redefine", buildJsonObject { put("id", made) })
            }) { put("name", name) }
        }
    }
}

// --- where Clone Stamp copies from ---

@Composable
internal fun CloneSources(e: Editor) {
    val list = e.told("cloneSource.list")
    val now = list?.word("active")?.toIntOrNull() ?: 0
    val s = list.rows("sources").getOrNull(now)
    Tabs((0..4).toList(), now, Modifier.fillMaxWidth(), { "${it + 1}" }) { i -> e.command("cloneSource.select", { withContext(Dispatchers.Main) { e.hand.slot(i) } }) { put("index", i) } }
    fun set(change: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit) = e.command("cloneSource.set") { put("index", now); change() }
    val at = e.hand.source
    val off = (s?.get("offset") as? JsonArray)?.map { it.jsonPrimitive.float }
    Pairs(
        { NumberField("Left", at?.x?.roundToInt()?.toFloat() ?: 0f, it, "px") { v -> e.hand.from(Offset(v, e.hand.source?.y ?: 0f)) } },
        { NumberField("Top", at?.y?.roundToInt()?.toFloat() ?: 0f, it, "px") { v -> e.hand.from(Offset(e.hand.source?.x ?: 0f, v)) } },
        { NumberField("Scale", s?.number("width") ?: 100f, it, "%") { v -> set { put("width", v) } } },
        { NumberField("Rotation", s?.number("rotation") ?: 0f, it, "°") { v -> set { put("rotation", v) } } },
    )
    Acts(2,
        Act("Flip across", on = s?.on("flipH") == true) { set { put("flipH", s?.on("flipH") != true) } }, Act("Flip down", on = s?.on("flipV") == true) { set { put("flipV", s?.on("flipV") != true) } },
        Act("Set by a tap") { if (e.tool != Tool.CloneStamp && e.tool != Tool.HealingBrush) { e.pick(Tool.CloneStamp) }; e.hand.newSource(); e.say("Tap where to copy from") },
        Act("Reset") { e.command("cloneSource.resetTransform") { put("index", now) } },
    )
    if (off != null) Hollow("The last stroke copied from ${off[0].roundToInt()}, ${off[1].roundToInt()} px beside the finger.")
}

@Composable
internal fun CloneOverlay(e: Editor) {
    val o = e.told("cloneSource.list")?.get("overlay") as? JsonObject
    Toggle("Show overlay", o?.on("show") == true) { on -> e.command("cloneSource.overlay") { put("show", on) } }
    val at = o?.number("opacity") ?: 100f
    var v by remember(at) { mutableStateOf(at) }
    ValueSlider("Overlay opacity", v, 0f..100f, onDone = { e.command("cloneSource.overlay") { put("opacity", v) } }) { v = it }
}

// --- the place of a layer ---

@Composable
internal fun LayerPlace(e: Editor) {
    val l = e.picture?.active ?: return Hollow("Pick a layer to see its place.")
    val b = l.bounds
    Label("${l.name} · ${l.kind}", colour = LocalPalette.current.secondary)
    if (b.size < 4 || b[2] <= 0) return Hollow("Nothing is on this layer yet.")
    val (x, y, w, h) = b
    fun size(kx: Double, ky: Double) = e.live("edit.transform", buildJsonObject { put("layer", l.id); put("scaleX", kx * 100); put("scaleY", ky * 100); put("reference", "topLeft") }, true)
    Pairs(
        { Typed("X", x, it) { v -> e.live("layer.translate", buildJsonObject { put("layer", l.id); put("dx", (v - x).roundToInt()); put("dy", 0) }, true) } },
        { Typed("Y", y, it) { v -> e.live("layer.translate", buildJsonObject { put("layer", l.id); put("dx", 0); put("dy", (v - y).roundToInt()) }, true) } },
        { Typed("Width", w, it) { v -> if (v >= 1) size(v / w, 1.0) } },
        { Typed("Height", h, it) { v -> if (v >= 1) size(1.0, v / h) } },
    )
}

/** A number that counts once it is finished, because each change is a step of its own. */
@Composable
private fun Typed(name: String, value: Double, m: Modifier, act: (Double) -> Unit) {
    var typed by remember(value) { mutableStateOf(value.roundToInt().toString()) }
    Field(typed, name, m, number = true, onDone = { typed.toDoubleOrNull()?.takeIf { it != value }?.let(act) }) { typed = it }
}

@Composable
internal fun LayerPlaceWork(e: Editor) {
    val l = e.picture?.active ?: return
    if (l.hasMask) {
        var linked by remember(l.id) { mutableStateOf(true) }
        Toggle("Mask linked", linked) { on -> linked = on; e.command("layer.layerMask.linked") { put("layer", l.id); put("linked", on) } }
    }
    Acts(2, Act("Select and Mask") { e.menu("select.selectAndMask") }, Act("Colour Range") { e.menu("select.colorRange") })
    // The settings of an adjustment, a shape or text stand with their own tools.
    when (l.kind) {
        "Adjustment" -> Choice("Adjustment settings", Modifier.fillMaxWidth()) { e.pane = null; e.tab = PanelTab.Adjust }
        "Shape" -> Choice("Shape settings", Modifier.fillMaxWidth()) { e.pane = null; e.pick(Tool.PathSelection) }
        "Text", "Type" -> Choice("Text settings", Modifier.fillMaxWidth()) { e.pane = null; e.pick(Tool.HorizontalType) }
    }
}

// --- notes ---

private var note by mutableStateOf(0)

@Composable
internal fun NoteRows(e: Editor) {
    val all = e.told("notes.list").rows("notes")
    if (all.isEmpty()) Hollow("Notes stay with the picture and never show in an export.")
    Close {
        all.forEachIndexed { i, n ->
            PaneRow(n.word("text").ifBlank { "Empty note" }, on = i == note, icon = Lines.StickyNote) { note = i; e.centreOn(n.place()) }
        }
    }
    val n = all.getOrNull(note) ?: return
    var text by remember(note, n.word("text")) { mutableStateOf(n.word("text")) }
    Field(text, "Note", Modifier.fillMaxWidth(), lines = 6) { text = it }
    if (text != n.word("text")) Choice("Keep the text", Modifier.fillMaxWidth(), on = true) { e.command("notes.set") { put("index", note); put("text", text) } }
}

internal fun JsonObject.place() = getValue("position").jsonArray.map { it.jsonPrimitive.float }.let { Offset(it[0], it[1]) }

@Composable
internal fun NoteWork(e: Editor) {
    val n = e.told("notes.list").rows("notes").size
    fun go(to: Int) = e.command("notes.list", { r -> (r as? JsonObject).rows("notes").getOrNull(to)?.let { withContext(Dispatchers.Main) { note = to; e.centreOn(it.place()) } } })
    Acts(2,
        Act("New note") {
            val at = e.view.toPicture(Offset(e.view.screen.width / 2, e.view.screen.height / 2))
            val p = e.picture!!
            e.command("notes.add", { withContext(Dispatchers.Main) { note = n } }) { put("x", at.x.coerceIn(0f, p.width - 1f)); put("y", at.y.coerceIn(0f, p.height - 1f)) }
        },
        Act("Delete", note < n) { e.command("notes.delete", { withContext(Dispatchers.Main) { note = (note - 1).coerceAtLeast(0) } }) { put("index", note) } },
        Act("Previous", note > 0) { go(note - 1) }, Act("Next", note < n - 1) { go(note + 1) },
    )
}

// --- measurements ---

@Composable
internal fun MeasureRows(e: Editor) {
    val rows = e.told("measurementLog.list").rows("rows")
    if (rows.isEmpty()) Hollow("Measure with the Ruler or Count tool, or select a part, then record it here.")
    Close {
        for (r in rows) {
            val v = r.getValue("values") as JsonObject
            val say = listOf("length" to " px", "area" to " px²", "count" to "").firstNotNullOfOrNull { (k, u) -> (v[k] as? JsonPrimitive)?.contentOrNull?.toFloatOrNull()?.let { "${number(it).toString().removeSuffix(".0")}$u" } }.orEmpty()
            val turn = (v["angle"] as? JsonPrimitive)?.contentOrNull?.toFloatOrNull()?.let { "${number(it)}°" }.orEmpty()
            PaneRow(v.word("label"), listOf(say, turn).filter { it.isNotEmpty() }.joinToString(" · "), end = {
                IconButton(Lines.X, "Remove ${v.word("label")}") { e.command("measurementLog.delete") { putJsonArray("rows") { add(r.getValue("id")) } } }
            }) {}
        }
    }
}

@Composable
internal fun MeasureWork(e: Editor, links: EditorLinks) {
    val any = e.told("measurementLog.list").rows("rows").isNotEmpty()
    Acts(2,
        Act("Record Measurements") { e.command("image.analysis.recordMeasurements") }, Act("Export", any) { links.keep("Measurements.csv", "measurementLog.export", JsonObject(emptyMap())) },
        Act("Measurement scale") { e.menu("image.analysis.setMeasurementScale") }, Act("Clear all", any) { e.command("measurementLog.delete") { put("all", true) } },
    )
}

// --- keys a tablet doesn't have ---

enum class Key { Shift, Alt, Ctrl }

/** Keys held down for the next touch, or until they are tapped again. */
@Stable
class HeldKeys {
    var down by mutableStateOf<Set<Key>>(emptySet())
    var stay by mutableStateOf(false)
    var inFocus by mutableStateOf(true)

    /** The small bar with the keys is over the picture. */
    var shown by mutableStateOf(false)

    operator fun contains(k: Key) = k in down
    fun tap(k: Key) { down = if (k in down) down - k else down + k }
    fun used() { if (!stay) down = emptySet() }
}

@Composable
internal fun KeyChoices(e: Editor) {
    val k = e.keys
    Hollow("For work without a keyboard.")
    Grid(Key.entries, 3) { key, m -> Choice(key.name, m, on = key in k) { k.tap(key) } }
    Toggle("Stay on until tapped again", k.stay) { k.stay = it }
    Toggle("Keep them over the picture", k.shown) { k.shown = it }
    Toggle("Show in focus mode", k.inFocus) { k.inFocus = it }
    Hollow("Shift adds to a selection, keeps shapes even and joins a stroke to the last one with a straight line. Alt takes away from a selection, picks a colour while painting and sets where Clone Stamp copies from. Ctrl moves the layer.")
}

// --- the next steps ---

@Stable
class NextStepsChoice {
    var shown by mutableStateOf(false)
    var pinned by mutableStateOf(false)
    var at by mutableStateOf(Offset.Zero)
}

@Composable
internal fun NextStepsSettings(e: Editor) {
    val s = e.steps
    Hollow("Shows the next likely steps next to your work.")
    Acts(2, *nextSteps(e).toTypedArray())
    Toggle("Show it", s.shown) { s.shown = it }
    Toggle("Pin its place", s.pinned) { s.pinned = it }
}

/** What is likely to come next, by what is picked and selected. */
private fun nextSteps(e: Editor): List<Act> {
    val p = e.picture ?: return emptyList()
    val kind = p.active?.kind
    return when {
        p.hasSelection -> listOf(
            Act("Mask") { e.command("layer.layerMask.revealSelection") }, Act("Fill") { e.command("edit.fill") { put("contents", "color"); put("color", e.colour.hex) } },
            Act("Invert") { e.command("select.inverse") }, Act("Deselect") { e.command("select.deselect") },
        )
        kind == "Text" || kind == "Type" -> listOf(
            Act("Edit text") { e.pick(Tool.HorizontalType) }, Act("Layer style") { e.menu("layer.layerStyle.blendingOptions") },
            Act("Transform") { e.transform("scale") }, Act("Convert to Shape") { e.command("type.convertToShape") },
        )
        kind == "Shape" -> listOf(
            Act("Edit shape") { e.pick(Tool.DirectSelection) }, Act("Layer style") { e.menu("layer.layerStyle.blendingOptions") },
            Act("Transform") { e.transform("scale") }, Act("Make selection") { e.command("path.toSelection") { put("name", "layer") } },
        )
        else -> listOf(
            Act("Select Subject") { e.command("select.subject") }, Act("Transform") { e.transform("scale") },
            Act("Mask") { e.command("layer.layerMask.revealAll") }, Act("Adjust") { e.pane = null; e.tab = PanelTab.Adjust; e.panelShown = true },
        )
    }
}

// --- a picture to look at while working ---

@Stable
class BesidePicture {
    var shown by mutableStateOf(false)
    var photo by mutableStateOf<ImageBitmap?>(null)
    var pixels: IntArray? = null
    var flipped by mutableStateOf(false)
    var wide by mutableStateOf(220f)
    var at by mutableStateOf(Offset(20f, 20f))
}

@Composable
internal fun ReferenceView(e: Editor, links: EditorLinks) {
    val b = e.besides
    val image = b.photo ?: e.overview
    val p = LocalPalette.current
    if (image != null) Image(image, "Reference picture", Modifier.fillMaxWidth().aspectRatio((image.width / image.height.toFloat()).coerceIn(.7f, 3f)).clip(RoundedCornerShape(14.dp)).background(p.control).scale(if (b.flipped) -1f else 1f, 1f))
    Acts(2,
        Act("Canvas", on = b.shown && b.photo == null, new = true) { b.photo = null; b.pixels = null; b.shown = true },
        Act("Photo", on = b.shown && b.photo != null, new = true) { links.photo { w, h, px -> b.photo = pictureOf(px, w, h); b.pixels = px; b.shown = true } },
        Act("Colours", new = true) { (b.pixels ?: e.small?.let { (px, w, h) -> argbOf(px, w * h) })?.let { e.newPalette(mainColours(it), "Reference") } },
        Act("Flip", on = b.flipped, new = true) { b.flipped = !b.flipped },
    )
    Toggle("Keep it over the picture", b.shown) { b.shown = it }
    Hollow("Drag it to where it doesn't hide your work. A tap on it takes the colour there.")
}

internal fun argbOf(px: ByteArray, count: Int) = IntArray(count) { i -> (255 shl 24) or ((px[i * 4].toInt() and 255) shl 16) or ((px[i * 4 + 1].toInt() and 255) shl 8) or (px[i * 4 + 2].toInt() and 255) }

internal fun pictureOf(argb: IntArray, w: Int, h: Int) = imageOf(ByteArray(w * h * 4) { i -> val c = argb[i / 4]; (if (i % 4 == 3) 255 else c shr (16 - i % 4 * 8)).toByte() }, w, h)

/** What floats over the picture: the reference picture, the keys and the next steps. */
@Composable
fun BoxScope.Beside(e: Editor) {
    val p = LocalPalette.current
    val b = e.besides
    val image = b.photo ?: e.overview
    if (b.shown && image != null) {
        val shape = RoundedCornerShape(14.dp)
        val high = b.wide * image.height / image.width
        Box(
            Modifier.offset { IntOffset(b.at.x.roundToInt(), b.at.y.roundToInt()) }.width(b.wide.dp).height(high.dp).shade(34.dp, 10.dp, .6f, shape).clip(shape).background(p.panel)
                .pointerInput(Unit) { detectDragGestures { c, d -> c.consume(); b.at += d } }
                .pointerInput(image, b.flipped) {
                    detectTapGestures { o ->
                        val x = ((if (b.flipped) size.width - o.x else o.x) / size.width * image.width).toInt().coerceIn(0, image.width - 1)
                        val y = (o.y / size.height * image.height).toInt().coerceIn(0, image.height - 1)
                        val c = b.pixels?.get(y * image.width + x) ?: e.small?.let { (px, w, _) -> val i = (y * w + x) * 4; (255 shl 24) or ((px[i].toInt() and 255) shl 16) or ((px[i + 1].toInt() and 255) shl 8) or (px[i + 2].toInt() and 255) }
                        if (c != null) e.pickColour(Color(c or (255 shl 24)))
                    }
                },
        ) {
            Image(image, "Reference picture", Modifier.fillMaxSize().scale(if (b.flipped) -1f else 1f, 1f), contentScale = ContentScale.FillBounds)
            IconButton(Lines.X, "Close the reference picture", Modifier.align(Alignment.TopEnd)) { b.shown = false }
            Box(
                Modifier.align(Alignment.BottomEnd).padding(4.dp).clip(RoundedCornerShape(10.dp)).background(p.panel.copy(alpha = .8f))
                    .pointerInput(Unit) { detectDragGestures { c, d -> c.consume(); b.wide = (b.wide + d.x / density).coerceIn(120f, 520f) } }.padding(8.dp),
            ) { LineIcon(Lines.Maximize, p.text, 16.dp) }
        }
    }
    val k = e.keys
    if (k.shown && (!e.focus || k.inFocus)) {
        val shape = RoundedCornerShape(22.dp)
        Row(Modifier.align(Alignment.BottomStart).padding(16.dp).shade(34.dp, 10.dp, .6f, shape).clip(shape).background(p.panel).padding(6.dp), Arrangement.spacedBy(6.dp)) {
            for (key in Key.entries) Choice(key.name, on = key in k, side = 14.dp) { k.tap(key) }
        }
    }
    val s = e.steps
    if (s.shown && e.task == null && !e.focus && e.picture != null) {
        val shape = RoundedCornerShape(22.dp)
        Row(
            Modifier.align(Alignment.BottomCenter).offset { IntOffset(s.at.x.roundToInt(), s.at.y.roundToInt()) }.padding(16.dp).shade(34.dp, 10.dp, .6f, shape).clip(shape).background(p.panel)
                .pointerInput(s.pinned) { if (!s.pinned) detectDragGestures { c, d -> c.consume(); s.at += d } }.padding(6.dp),
            Arrangement.spacedBy(6.dp),
        ) {
            for (a in nextSteps(e)) Choice(a.name, side = 14.dp, enabled = a.can, onTap = a.run)
            Choice("More", side = 14.dp) { e.show(Pane.NextSteps) }
        }
    }
}
