package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import app.brushflow.engine.imageOf
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Picker
import app.brushflow.ui.Strong
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import kotlin.math.roundToInt
import kotlin.math.sqrt

internal fun JsonObject?.rows(key: String): List<JsonObject> = (this?.get(key) as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()

// --- the numbers of the picture ---

/** How often each brightness occurs. */
class Tones(val counts: IntArray) {
    private val n = counts.sum().coerceAtLeast(1)
    val mean = counts.withIndex().sumOf { (v, c) -> v.toDouble() * c } / n
    val median = counts.runningReduce(Int::plus).indexOfFirst { it * 2 >= n }.coerceAtLeast(0)
    val deviation = sqrt(counts.withIndex().sumOf { (v, c) -> (v - mean) * (v - mean) * c } / n)
}

/** The tones of a colour of the picture as shown, 0 to 2, or of its brightness. Counted on a small copy, as PhotoCraft does. */
@Composable
private fun tones(e: Editor, colour: Int?): Tones {
    val seen = e.overview
    return remember(seen, colour) {
        val counts = IntArray(256)
        e.small?.let { (px, w, h) ->
            for (i in 0 until w * h) {
                fun v(c: Int) = px[i * 4 + c].toInt() and 255
                if (v(3) > 0) counts[if (colour == null) (v(0) * 54 + v(1) * 183 + v(2) * 19) shr 8 else v(colour)]++
            }
        }
        Tones(counts)
    }
}

@Composable
private fun ToneGraph(t: Tones) {
    val p = LocalPalette.current
    Canvas(Modifier.fillMaxWidth().height(66.dp).clip(RoundedCornerShape(14.dp)).background(p.control)) {
        // Neighbours are taken together, so single tones don't turn the graph into a comb.
        val soft = FloatArray(256) { i -> (maxOf(0, i - 3)..minOf(255, i + 3)).map { t.counts[it] }.average().toFloat() }
        val top = soft.sorted()[252].coerceAtLeast(1f)
        val line = Path().apply {
            moveTo(0f, size.height)
            for (i in 0..255) lineTo(size.width * i / 255, size.height * (1 - .82f * sqrt((soft[i] / top).coerceAtMost(1f))))
            lineTo(size.width, size.height)
            close()
        }
        drawPath(line, p.accent.copy(alpha = .85f))
    }
}

/** A value that is only read. It looks like the fields beside it. */
@Composable
private fun Value(name: String, value: String, m: Modifier) = Picker(name, value, m) {}

private fun many(n: Long) = n.toString().reversed().chunked(3).joinToString(",").reversed()

@Composable
private fun ToneValues(e: Editor, t: Tones) {
    val p = e.picture ?: return
    Pairs(
        { Value("Mean", t.mean.roundToInt().toString(), it) }, { Value("Median", t.median.toString(), it) },
        { Value("Pixels", many(p.width.toLong() * p.height), it) }, { Value("Deviation", t.deviation.roundToInt().toString(), it) },
    )
}

private var histogramOf by mutableStateOf<Int?>(null)
private val Colours = listOf("RGB", "Red", "Green", "Blue")

@Composable
internal fun HistogramView(e: Editor) = ToneGraph(tones(e, histogramOf))

@Composable
internal fun HistogramNumbers(e: Editor) {
    ToneValues(e, tones(e, histogramOf))
    ChoicePicker("Channel", Colours[(histogramOf ?: -1) + 1], Colours, Modifier.fillMaxWidth(.5f), { it }) { histogramOf = (Colours.indexOf(it) - 1).takeIf { i -> i >= 0 } }
}

// --- channels ---

/** The channel in hand: "composite", a colour or a saved one. */
private class Held(val kind: String, val index: Int?)

private fun held(list: JsonObject?): Held = (list?.get("target") as? JsonObject)?.let { Held(it.word("kind"), (it["index"] as? JsonPrimitive)?.content?.toIntOrNull()) } ?: Held("composite", null)

/** One colour of the small picture in grey. */
@Composable
private fun plate(e: Editor, c: Int): ImageBitmap? {
    val seen = e.overview
    return remember(seen, c) {
        e.small?.let { (px, w, h) -> imageOf(ByteArray(w * h * 4) { i -> if (i % 4 == 3) px[i] else px[i - i % 4 + c] }, w, h) }
    }
}

@Composable
internal fun ChannelRows(e: Editor) {
    val list = e.told("channel.list")
    val now = held(list)
    val rgb = e.picture?.mode == "Rgb"
    var naming by remember { mutableStateOf<JsonObject?>(null) }
    Close {
        list?.word("composite")?.takeIf { it.isNotEmpty() }?.let { name ->
            val on = list.on("compositeVisible")
            PaneRow(name, if (on) "Visible" else "Hidden", now.kind == "composite", Lines.Layers3, e.overview, end = { EyeButton(name, on) { e.command("channel.setVisible") { put("channel", "composite") } } }) {
                e.command("channel.target") { put("channel", "composite") }
            }
        }
        list.rows("colors").forEachIndexed { i, c ->
            val name = c.word("name")
            val on = c.on("visible")
            PaneRow(name, if (on) "Visible" else "Hidden", now.kind == "color" && now.index == i, Lines.Circle, if (rgb && i < 3) plate(e, i) else null, tile = true, end = {
                EyeButton(name, on) { e.command("channel.setVisible") { putJsonObject("channel") { put("color", i) } } }
            }) { e.command("channel.target") { putJsonObject("channel") { put("color", i) } } }
        }
        list.rows("alpha").forEachIndexed { i, c ->
            val name = c.word("name")
            val what = if (c["spot"] is JsonObject) "Spot colour" else "Saved selection"
            PaneRow(name, what, now.kind == "alpha" && now.index == i, Lines.Lasso, tile = true, onLong = { naming = JsonObject(c + ("index" to JsonPrimitive(i))) }, end = {
                EyeButton(name, c.on("visible")) { e.command("channel.setVisible") { put("channel", i) } }
            }) { e.command("channel.target") { putJsonObject("channel") { put("alpha", i) } } }
        }
        if (list?.get("quickMask") is JsonObject) PaneRow("Quick Mask", "What will be selected", false, Lines.Lasso, tile = true, end = {
            EyeButton("Quick Mask", (list["quickMask"] as JsonObject).let { "visible" !in it || it.on("visible") }) { e.command("channel.setVisible") { put("channel", "quickMask") } }
        }) { e.command("channel.target") { put("channel", "quickMask") } }
    }
    naming?.let { c ->
        NameWindow("Rename channel", "", c.word("name"), { naming = null }) { name -> e.command("channel.rename") { put("channel", c.getValue("index")); put("name", name) } }
    }
    Heading("Histogram")
    val t = tones(e, now.index.takeIf { rgb && now.kind == "color" })
    ToneGraph(t)
    ToneValues(e, t)
}

private val Modes = listOf(
    "Rgb" to "RGB Colour" to "rgb", "Cmyk" to "CMYK Colour" to "cmyk", "Lab" to "Lab Colour" to "lab", "Grayscale" to "Greyscale" to "grayscale",
    "Indexed" to "Indexed Colour" to "indexedColor", "Bitmap" to "Bitmap" to "bitmap", "Duotone" to "Duotone" to "duotone", "Multichannel" to "Multichannel" to "multichannel",
)

@Composable
internal fun ChannelWork(e: Editor) {
    val list = e.told("channel.list")
    val now = held(list)
    Heading("Channels")
    var adding by remember { mutableStateOf(false) }
    Acts(3,
        Act("New channel") { adding = true },
        Act("Duplicate", now.kind != "composite") { e.command("channel.duplicate") { if (now.kind == "alpha") put("channel", now.index!!) else put("channel", list.rows("colors")[now.index!!].word("name").lowercase()) } },
        Act("Delete", now.kind == "alpha") { e.command("channel.delete") { put("channel", now.index!!) } },
    )
    if (adding) NameWindow("New channel", if (e.picture?.hasSelection == true) "It holds what is selected now." else "It starts empty. Paint on it to select with a brush.", "Alpha ${list.rows("alpha").size + 1}", { adding = false }, "Add") { name ->
        if (e.picture?.hasSelection == true) e.command("select.saveSelection") { put("name", name) } else e.command("channel.new") { put("name", name) }
    }
    fun can(id: String) = e.commands.firstOrNull { it.id == id }?.enabled == true
    Acts(2,
        Act("Apply Image") { e.menu("image.applyImage") }, Act("Calculations") { e.menu("image.calculations") },
        Act("Trap", can("image.trap")) { e.menu("image.trap") }, Act("Colour Table", can("image.mode.colorTable")) { e.menu("image.mode.colorTable") },
    )
    val p = e.picture ?: return
    val mode = Modes.firstOrNull { it.first.first.equals(p.mode, true) || it.first.first == "Grayscale" && p.mode.startsWith("Gray") }?.first?.second ?: p.mode
    Pairs(
        { m -> ChoicePicker("Mode", mode, Modes.map { it.first.second }, m, { it }) { w -> if (w != mode) e.menu("image.mode.${Modes.first { it.first.second == w }.second}") } },
        { m -> ChoicePicker("Depth", "${p.depth} Bits/Channel", listOf(8, 16, 32).map { "$it Bits/Channel" }, m, { it }) { w -> e.menu("image.mode.bits${w.substringBefore(' ')}") } },
    )
}

@Composable
internal fun RowScope.ChannelBar(e: Editor) {
    val list = e.told("channel.list")
    val now = held(list)
    Choice("Make selection", side = 12.dp) { e.command("select.loadSelection") { if (now.kind == "alpha") put("channel", now.index!!) else if (now.kind == "color") put("channel", list.rows("colors")[now.index!!].word("name").lowercase()) else put("channel", "composite"); put("operation", when (e.join) { Join.New -> "new"; else -> e.join.id }) } }
    Choice("Save selection as channel", side = 12.dp, enabled = e.picture?.hasSelection == true) { e.command("select.saveSelection") }
    val a = list.rows("alpha").getOrNull(now.index ?: 0)
    val at = a?.number("opacity") ?: .5f
    var v by remember(a?.word("name"), at) { mutableStateOf(at * 100) }
    ValueSlider("Overlay", v, 0f..100f, Modifier.weight(1f), onDone = { if (a != null) e.command("channel.options") { put("channel", now.index ?: 0); put("opacity", v) } }) { v = it }
}

// --- paths ---

/** The Shape group's work, which holds the path in hand. */
private val Editor.paths get() = task as? ShapeTask

@Composable
internal fun PathRows(e: Editor) {
    val list = e.told("path.list")
    val c = e.shape
    val hand = e.paths?.hand
    LaunchedEffect(e.picture?.revision, e.task, c.path, c.saved) { e.paths?.follow() }
    var naming by remember { mutableStateOf<Pair<String, Boolean>?>(null) }
    fun take(name: String?, saved: Boolean) {
        c.path = name
        c.saved = saved
        c.hidden = false
        if (e.paths == null) e.show(Pane.Paths)
        e.paths?.follow()
    }
    @Composable
    fun row(title: String, below: String, name: String, saved: Boolean, onLong: (() -> Unit)?) {
        val on = hand != null && hand.name == name && hand.saved == saved
        PaneRow(title, below, on, if (name == "layer") Lines.Hexagon else Lines.Spline, tile = true, onLong = onLong, end = { EyeButton(title, on && !c.hidden) { if (on) c.hidden = !c.hidden else take(name.takeIf { it != "layer" }, saved) } }) { take(name.takeIf { it != "layer" }, saved) }
    }
    Close {
        for (s in list.rows("paths")) s.word("name").let { n -> row(n, if (list?.word("clippingPath") == n) "Clipping path" else "Saved path", n, true) { naming = n to true } }
        if (list?.get("workPath") is JsonObject) row("Work path", "Not saved yet", "work", false) { naming = "Path ${list.rows("paths").size + 1}" to false }
        (list?.get("layerPath") as? JsonObject)?.let { l -> row(e.picture?.layers?.firstOrNull { it.id.toString() == l.word("layer") }?.name ?: l.word("name"), if (l.word("kind") == "shape") "Shape path" else "Mask path", "layer", false, null) }
    }
    if (list != null && list.rows("paths").isEmpty() && list["workPath"] !is JsonObject && list["layerPath"] !is JsonObject) Hollow("No paths yet. Draw one with a pen or a shape tool.")
    naming?.let { (old, saved) ->
        NameWindow(if (saved) "Rename path" else "Save path", "", old, { naming = null }) { name ->
            e.command("path.rename", { withContext(Dispatchers.Main) { c.path = name; c.saved = true } }) { put("name", if (saved) old else "work"); if (saved) put("saved", true); put("to", name) }
        }
    }
}

@Composable
internal fun PathWork(e: Editor, links: EditorLinks) {
    val t = e.paths
    val h = t?.hand
    val c = e.shape
    val has = h != null
    var defining by remember { mutableStateOf(false) }
    fun copy() = e.run {
        val name = "${h!!.name.takeIf { h.saved } ?: "Path"} copy"
        e.engine.command("path.set", buildJsonObject { put("name", name); put("saved", true); put("path", h.outline.json()) })
        withContext(Dispatchers.Main) { c.path = name; c.saved = true }
        e.strokeDone()
    }
    Heading("Do")
    Acts(3,
        Act("New path") { c.path = null; c.makes = Makes.Path; e.pick(Tool.Pen); e.say("Tap points in the picture") },
        Act("Duplicate", has) { copy() },
        Act("Delete", has && h!!.layer == null) { e.command("path.delete", { withContext(Dispatchers.Main) { c.path = null } }) { put("name", h!!.name); if (h.saved) put("saved", true) } },
    )
    Acts(2,
        Act("Fill path", has) { t!!.fillPath() }, Act("Stroke path", has) { t!!.strokePath() },
        Act("Make selection", has) { t!!.select() },
        Act("Path from selection", e.picture?.hasSelection == true) { e.command("select.toWorkPath", { withContext(Dispatchers.Main) { c.path = "work"; c.saved = false } }) },
        Act("Mask from path", has && h!!.layer == null) { e.command("layer.vectorMask.fromPath") { put("name", h!!.name); if (h.saved) put("saved", true) } },
        Act("Clipping path", h?.saved == true) { e.command("path.clippingPath.set", { withContext(Dispatchers.Main) { e.say("${h!!.name} cuts the picture out in a PSD") } }) { put("name", h!!.name) } },
        Act("Paths to Illustrator", has) { links.keep("${e.picture?.name ?: "Paths"}.ai", "file.export.pathsToIllustrator", JsonObject(emptyMap())) },
        Act("Define Custom Shape", has) { defining = true },
    )
    if (defining) NameWindow("Define Custom Shape", "It is kept with the other custom shapes.", "My shape", { defining = false }) { t?.define(it) }
    Heading("Stroke with")
    ChoicePicker("Brush", brushName(e.of(Tool.Brush).brush), BrushShelves.flatMap { it.second }.map { it.name }, Modifier.fillMaxWidth(), { it }) { w ->
        e.set(Tool.Brush) { copy(brush = BrushShelves.flatMap { it.second }.first { it.name == w }.preset) }
    }
    Toggle("Pen pressure", c.taper) { c.taper = it }
}

@Composable
internal fun RowScope.PathBar(e: Editor) {
    val t = e.paths
    val part = Modifier.weight(1f)
    fun take(tool: Tool) { e.pick(tool); e.paneBar = true }
    Choice("Path Selection", part, on = e.tool == Tool.PathSelection) { take(Tool.PathSelection) }
    Choice("Direct Selection", part, on = e.tool == Tool.DirectSelection) { take(Tool.DirectSelection) }
    val has = t?.hand != null
    Choice("Stroke path", part, enabled = has) { t?.strokePath() }
    Choice("Fill path", part, enabled = has) { t?.fillPath() }
    Choice("Make selection", part, enabled = has) { t?.select() }
}

// --- the view and what is under the finger ---

@Composable
internal fun NavigatorView(e: Editor) {
    val p = e.picture ?: return
    val look = LocalPalette.current
    val image = e.overview
    Box(
        Modifier.fillMaxWidth().aspectRatio((p.width / p.height.toFloat()).coerceIn(1f, 3f)).clip(RoundedCornerShape(14.dp)).background(look.control)
            .pointerInput(p.width, p.height) {
                awaitEachGesture {
                    val k = minOf(size.width / p.width.toFloat(), size.height / p.height.toFloat())
                    val corner = Offset((size.width - p.width * k) / 2, (size.height - p.height * k) / 2)
                    var c = awaitFirstDown()
                    while (true) {
                        c.consume()
                        e.centreOn((c.position - corner) / k)
                        if (!c.pressed) break
                        c = awaitPointerEvent().changes.firstOrNull { it.id == c.id } ?: break
                    }
                    e.viewSettled()
                }
            },
    ) {
        if (image != null) Image(image, "The whole picture", Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
        Canvas(Modifier.fillMaxSize()) {
            val k = minOf(size.width / p.width, size.height / p.height)
            val corner = Offset((size.width - p.width * k) / 2, (size.height - p.height * k) / 2)
            val s = e.view.screen
            val seen = listOf(Offset.Zero, Offset(s.width, 0f), Offset(s.width, s.height), Offset(0f, s.height)).map { corner + e.view.toPicture(it) * k }
            val all = Path().apply { moveTo(seen[0].x, seen[0].y); seen.drop(1).forEach { lineTo(it.x, it.y) }; close() }
            drawPath(all, look.accent, style = Stroke(2.dp.toPx()))
        }
    }
    Zoom(e, Modifier)
    val turn = ((e.view.turn + 180).mod(360f)) - 180
    ValueSlider("Turn", turn, -180f..180f, text = { "${it.roundToInt()}°" }, onDone = e::viewSettled) { e.turnView(it - turn) }
    Acts(2, Act("Flip view", new = true, on = e.view.flipped) { e.flipView() }, Act("Reset View") { e.view = e.view.copy(flipped = false); e.fit() })
}

@Composable
private fun Zoom(e: Editor, m: Modifier) = ValueSlider("Zoom", e.view.scale * 100, 2f..1600f, m, curve = 3f, onDone = e::viewSettled) { e.zoomTo(it / 100) }

/** Colours as numbers from 0 to 255 and inks in percent, as the Info panel of an image editor shows them. */
@Composable
internal fun InfoValues(e: Editor, links: EditorLinks) {
    val p = e.picture ?: return
    val at = e.touched
    val c = e.told(at) { at?.let { o -> e.engine.command("document.sampleColor", buildJsonObject { put("x", o.x); put("y", o.y) }).jsonArray.map { it.jsonPrimitive.float } } }
    val k = c?.let { 1 - maxOf(it[0], it[1], it[2]) } ?: 0f
    val inks = c?.take(3)?.map { if (k >= 1f) 0f else (1 - it - k) / (1 - k) }.orEmpty() + k
    val box = e.trace.takeIf { it.size == 2 }?.let { boxOf(it[0], it[1]).size } ?: p.selectionBounds?.takeIf { it.size == 4 }?.let { Size(it[2].toFloat(), it[3].toFloat()) }
    val bytes = p.width.toLong() * p.height * 3 * p.depth / 8
    val memory = links.memory()
    Pairs(
        { Value("X, Y", at?.let { "${it.x.toInt()}, ${it.y.toInt()}" } ?: "–", it) },
        { Value("W, H", box?.let { "${it.width.roundToInt()}, ${it.height.roundToInt()}" } ?: "–", it) },
        { Value("RGB", c?.take(3)?.joinToString(" ") { v -> (v * 255).roundToInt().toString() } ?: "–", it) },
        { Value("CMYK", if (c == null) "–" else inks.joinToString(" ") { v -> (v * 100).roundToInt().toString() }, it) },
        { Value("Document", megabytes(bytes), it) },
        { Value("Memory", memory?.let { (used, all) -> "${gigabytes(used)} of ${gigabytes(all).removeSuffix(".0")} GB" } ?: "–", it) },
    )
}

private fun megabytes(b: Long) = "${number(b / 1048576f)} MB"
private fun gigabytes(b: Long) = number(b / 1073741824f).toString()

@Composable
internal fun NavigatorInfo(e: Editor, links: EditorLinks) {
    Box(Modifier.padding(top = 2.dp)) { Label("Info", size = 16, weight = Strong) }
    InfoValues(e, links)
    Acts(2, Act("Reference picture") { e.show(Pane.Reference) }, Act("Colour Sampler") { e.pick(Tool.ColourSampler); e.show(Pane.Info) })
}

@Composable
internal fun Samplers(e: Editor) {
    Heading("Colour Sampler")
    val all = e.told("view.colorSamplers.list").rows("samplers")
    if (all.isEmpty()) Hollow("Take the Colour Sampler and tap the picture to keep an eye on up to ten colours.")
    for (s in all) {
        val c = s.getValue("rgb").jsonArray.map { it.jsonPrimitive.float.roundToInt() }
        PaneRow("${s.word("number")}   ${c.joinToString(" ")}", s.getValue("position").jsonArray.joinToString(", ") { it.jsonPrimitive.float.toInt().toString() }, end = {
            Box(Modifier.padding(end = 4.dp).clip(RoundedCornerShape(10.dp)).background(Color(c[0], c[1], c[2]))) { Box(Modifier.padding(13.dp)) }
            IconButton(Lines.X, "Remove colour ${s.word("number")}") { e.command("view.colorSamplers.delete") { put("index", s.getValue("index")) } }
        }) { e.centreOn(s.getValue("position").jsonArray.map { it.jsonPrimitive.float }.let { Offset(it[0], it[1]) }) }
    }
    Acts(2, Act("Take the sampler", on = e.tool == Tool.ColourSampler) { e.pick(Tool.ColourSampler) }, Act("Clear all", all.isNotEmpty()) { e.command("view.colorSamplers.clear") })
}

@Composable
internal fun RowScope.ViewBar(e: Editor) {
    Choice("Fit on Screen", side = 12.dp) { e.fit() }
    Choice("100%", side = 12.dp) { e.zoomTo(1f) }
    Choice("200%", side = 12.dp) { e.zoomTo(2f) }
    Zoom(e, Modifier.weight(1f))
    Choice("Rotate View Left", side = 12.dp) { e.turnView(-15f) }
    Choice("Rotate View Right", side = 12.dp) { e.turnView(15f) }
}
