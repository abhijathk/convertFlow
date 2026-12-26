package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.LocalFont
import app.brushflow.ui.style
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.float
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** A part of the picture that is exported as a file of its own. Those without an [id] fill the gaps between the others. */
class Slice(val o: JsonObject) {
    val number = o["number"]?.jsonPrimitive?.int ?: 0
    val id = (o["id"] as? JsonPrimitive)?.longOrNull
    val mine = o.word("origin") == "user"
    val rect = o["rect"]!!.jsonArray.map { it.jsonPrimitive.float }.let { (x, y, w, h) -> Rect(Offset(x, y), Size(w, h)) }
}

/** Cutting the picture into slices, and what each of them is called and links to. */
class SliceTask(private val e: Editor) : Task("Slice") {
    override val buttons get() = false
    private var picked by mutableStateOf<Int?>(null)
    private var all by mutableStateOf<List<Slice>>(emptyList())
    private var locked by mutableStateOf(false)

    /** The slice as the finger pulls it, before the engine has it. */
    private var pulled by mutableStateOf<Rect?>(null)
    private var handle: Int? = null
    private var start = Offset.Zero
    private var first = Rect.Zero
    private var drawing = false
    private var measurer: TextMeasurer? = null
    private var look = TextStyle.Default

    private val slice get() = all.firstOrNull { it.number == picked }
    override val title get() = slice?.let { "Slice ${it.number}" } ?: "Slices"

    override fun finish() = Unit
    override fun cancel() = Unit

    private fun corners(r: Rect) = Corners.box(r.left, r.top, r.width, r.height)

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        start = e.view.toPicture(at)
        handle = null
        drawing = false
        pulled = null
        if (locked) return true.also { e.say("The slices are locked") }
        val s = slice
        if (s != null) handle = corners(s.rect).grab(e, at, reach)
        if (handle != null) first = s!!.rect
        else if (e.tool == Tool.Slice) drawing = true
        else {
            val at1 = all.filter { start in it.rect }.maxByOrNull { if (it.id == null) 0 else 1 }
            picked = at1?.number
            first = at1?.rect ?: Rect.Zero
        }
        return true
    }

    override fun move(e: Editor, to: Offset) {
        if (locked) return
        val p = e.view.toPicture(to)
        val h = handle
        val size = e.view.picture
        fun box(a: Offset, b: Offset) = Rect(max(0f, min(a.x, b.x)), max(0f, min(a.y, b.y)), min(size.width, max(a.x, b.x)), min(size.height, max(a.y, b.y)))
        pulled = when {
            h != null -> corners(first).pulled(h, p, false).let { box(it.a, it.c) }
            drawing -> if ((p - start).getDistance() * e.view.scale > 8) box(start, p) else null
            slice != null -> (p - start).let { d -> first.translate(d.x.coerceIn(-first.left, size.width - first.right), d.y.coerceIn(-first.top, size.height - first.bottom)) }.takeIf { (p - start).getDistance() * e.view.scale > 8 }
            else -> null
        }
    }

    override fun up(e: Editor) {
        val r = pulled ?: return
        if (r.width < 1 || r.height < 1) return
        if (drawing) make("slice.new") { put("rect", r.json()) } else set { put("rect", r.json()) }
    }

    private fun Rect.json() = buildJsonArray { for (v in listOf(left, top, max(1f, width), max(1f, height))) add(v.roundToInt()) }

    /** Runs a command on a slice. The one it answers with, or the same place, is in hand afterwards. */
    private fun make(id: String, params: JsonObjectBuilder.() -> Unit) = e.command(id, { r ->
        val n = ((r as? JsonObject)?.get("number") as? JsonPrimitive)?.int
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) { if (n != null) picked = n }
    }, params)

    private fun set(id: String = "slice.set", change: JsonObjectBuilder.() -> Unit = {}) {
        val s = slice ?: return e.say("Tap a slice first")
        make(id) {
            if (s.id != null) put("slice", s.id) else put("number", s.number)
            change()
        }
    }

    override fun DrawScope.over(e: Editor) {
        val m = measurer ?: return
        val now = slice
        for (s in all) {
            val a = e.view.toScreen(s.rect.topLeft)
            val b = e.view.toScreen(s.rect.bottomRight)
            drawRect(HandleYellow, a, Size(b.x - a.x, b.y - a.y), style = Stroke((if (s.id == null) 1.5f else 2f).dp.toPx()))
        }
        (pulled ?: now?.rect)?.let { frame(e, corners(it), Color.White) }
        for (s in all) tag("${s.number}", e.view.toScreen(s.rect.topLeft) + Offset(8.dp.toPx(), 8.dp.toPx()), m, look)
    }

    @Composable
    private fun Follow() {
        measurer = rememberTextMeasurer()
        look = style(13, FontWeight.SemiBold).copy(color = TagInk, fontFamily = LocalFont.current)
        val list = e.told("slice.list")
        remember(this, list) {
            all = (list?.get("slices") as? JsonArray).orEmpty().map { Slice(it.jsonObject) }.filter { it.rect.width > 0 }
            locked = list?.on("locked") == true
            pulled = null
        }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Follow()
        for (t in listOf(Tool.Slice, Tool.SliceSelect)) Choice(t.label, on = e.tool == t, side = 13.dp) { swap(t) }
        Choice("Divide", side = 13.dp, enabled = slice != null) { dividing = true }
        Choice("Promote to User Slice", side = 13.dp, enabled = slice?.mine == false) { set("slice.promote") }
        if (dividing) Divide()
    }

    private var dividing by mutableStateOf(false)

    @Composable
    private fun Divide() = Window("Divide the slice", { dividing = false }) {
        var across by remember { mutableStateOf("2") }
        var down by remember { mutableStateOf("1") }
        Pairs({ Field(across, "Parts across", it, number = true) { t -> across = t } }, { Field(down, "Parts down", it, number = true) { t -> down = t } })
        WindowButtons("Divide", { dividing = false }) {
            dividing = false
            set("slice.divide") {
                put("vertical", (across.toIntOrNull() ?: 1).coerceIn(1, 1000))
                put("horizontal", (down.toIntOrNull() ?: 1).coerceIn(1, 1000))
            }
        }
    }

    /** The other slice tool with the same slice in hand. */
    private fun swap(t: Tool) {
        val n = picked
        e.pick(t)
        (e.task as? SliceTask)?.picked = n
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        Bar(e)
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val s = slice
        if (s == null) Hollow(if (e.tool == Tool.Slice) "Drag on the picture to cut a slice. Every slice exports as its own file." else "Tap a slice to change it.")
        else {
            var name by remember(s.o) { mutableStateOf(s.o.word("name")) }
            @Composable
            fun word(key: String, label: String, m: Modifier) {
                var t by remember(s.o) { mutableStateOf(s.o.word(key)) }
                Field(t, label, m, onDone = { if (t != s.o.word(key)) set { put(key, t) } }) { t = it }
            }
            fun place(change: (Rect) -> Rect) = set { put("rect", change(s.rect).json()) }
            Pairs(
                { Field(name, "Name", it, onDone = { set { put("name", name) } }) { t -> name = t } },
                { ChoicePicker("Type", s.o.word("kind"), listOf("image", "noImage", "table"), it, { k -> if (k == "image") "Image" else if (k == "table") "Table" else "No image" }) { k -> set { put("kind", k) } } },
                { NumberField("Left", s.rect.left, it, "px") { v -> place { r -> r.translate(v - r.left, 0f) } } },
                { NumberField("Top", s.rect.top, it, "px") { v -> place { r -> r.translate(0f, v - r.top) } } },
                { NumberField("Width", s.rect.width, it, "px") { v -> if (v >= 1) place { r -> Rect(r.topLeft, Size(v, r.height)) } } },
                { NumberField("Height", s.rect.height, it, "px") { v -> if (v >= 1) place { r -> Rect(r.topLeft, Size(r.width, v)) } } },
            )
            Heading("Link")
            Pairs({ word("url", "URL", it) }, { word("target", "Target", it) }, { word("message", "Message", it) }, { word("alt", "Alt text", it) })
        }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("All slices")
        Acts(
            2, Act("Slices from Guides") { e.command("slice.fromGuides") }, Act("New Layer Based Slice") { e.command("layer.newLayerBasedSlice") },
            Act(if (locked) "Unlock Slices" else "Lock Slices") { e.command("view.lockSlices") }, Act("Clear Slices", all.any { it.id != null }) { picked = null; e.command("view.clearSlices") },
        )
        Heading("Order")
        val mine = slice?.mine == true
        fun go(way: String) = set("slice.arrange") { put("direction", way) }
        Acts(
            2, Act("Bring to Front", mine) { go("front") }, Act("Bring Forward", mine) { go("forward") },
            Act("Send Backward", mine) { go("backward") }, Act("Send to Back", mine) { go("back") },
        )
        Acts(1, Act("Delete slice", slice?.id != null) { set("slice.delete"); picked = null })
        Heading("Export")
        Acts(2, Act("Save for Web (Legacy)") { e.menu("file.export.saveForWeb") }, Act("Export As") { e.menu("file.export.exportAs") })
    }
}

/** Four corners laid on something that should be square to the eye: a door, a page, a painting on a wall. */
class PerspectiveCropTask(private val e: Editor) : Task("Perspective Crop") {
    override val buttons get() = false
    private val whole = e.view.picture.let { Corners.box(0f, 0f, it.width, it.height) }
    private var frame by mutableStateOf(whole)
    private var untouched by mutableStateOf(true)
    private var grid by mutableStateOf(true)
    private var width by mutableStateOf("")
    private var height by mutableStateOf("")
    private var resolution by mutableStateOf("")
    private var sampling by mutableStateOf("bicubicAutomatic")
    private var grabbed: Int? = null
    private var last = Offset.Zero
    private var from = frame

    override fun finish() {
        if (untouched) return
        e.command("image.perspectiveCrop") {
            put("corners", JsonArray(frame.all.map { it.json() }))
            width.toIntOrNull()?.let { put("width", it) }
            height.toIntOrNull()?.let { put("height", it) }
            resolution.toFloatOrNull()?.let { put("resolution", it) }
            put("interpolation", sampling)
        }
    }

    override fun leave() = Unit

    private fun Corners.open() = all.indices.all { i ->
        val a = all[(i + 1) % 4] - all[i]
        val b = all[(i + 2) % 4] - all[(i + 1) % 4]
        a.x * b.y - a.y * b.x > 1
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        last = e.view.toPicture(at)
        from = frame
        grabbed = frame.grab(e, at, reach) ?: if (untouched) null else if (last in frame) INSIDE else null
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        val g = grabbed
        val next = when {
            // The first drag draws the frame.
            g == null -> if (untouched || drawn) Corners.box(min(last.x, p.x), min(last.y, p.y), kotlin.math.abs(p.x - last.x), kotlin.math.abs(p.y - last.y)).also { drawn = true } else return
            g == INSIDE -> from.moved(p - last)
            g % 2 == 0 -> from.with(g / 2, p)
            else -> (p - last).let { d -> from.with(g / 2, from.all[g / 2] + d).with((g / 2 + 1) % 4, from.all[(g / 2 + 1) % 4] + d) }
        }
        if (!next.open()) return
        frame = next
        untouched = false
    }

    private var drawn = false

    override fun up(e: Editor) {
        drawn = false
        grabbed = null
    }

    override fun DrawScope.over(e: Editor) {
        val s = frame.map(e.view::toScreen)
        if (grid) Plate(s).let { q ->
            for (t in 1..5) {
                val thin = Color.White.copy(alpha = .6f)
                drawLine(thin, q.at(t / 6f, 0f), q.at(t / 6f, 1f), 1.dp.toPx())
                drawLine(thin, q.at(0f, t / 6f), q.at(1f, t / 6f), 1.dp.toPx())
            }
        }
        frame(e, frame, Color.White)
    }

    private fun apply() {
        e.finishTask()
        e.toolBefore()
    }

    private fun reset() {
        frame = whole
        untouched = true
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Show the grid", on = grid, side = 13.dp) { grid = !grid }
        app.brushflow.ui.Label("Put a corner on each corner of a door, a page or a picture", Modifier.weight(1f), colour = app.brushflow.ui.LocalPalette.current.secondary, lines = 2)
        Choice("Reset", side = 13.dp) { reset() }
        Choice("Apply crop", side = 13.dp, enabled = !untouched) { apply() }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        Choice("Show the grid", Modifier.weight(1f), on = grid) { grid = !grid }
        Choice("Reset", Modifier.weight(1f)) { reset() }
        Choice("Apply crop", Modifier.weight(1f), on = true, enabled = !untouched) { apply() }
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Hollow("The part inside the frame becomes the whole picture, seen straight from the front.")
        Heading("Size of the new picture")
        Pairs(
            { Field(width, "Width", it, number = true, unit = if (width.isEmpty()) "" else "px") { t -> width = t } },
            { Field(height, "Height", it, number = true, unit = if (height.isEmpty()) "" else "px") { t -> height = t } },
            { Field(resolution, "Resolution", it, number = true, unit = if (resolution.isEmpty()) "" else "per inch") { t -> resolution = t } },
            { ChoicePicker("Sampling", sampling, listOf("bicubicAutomatic", "bicubic", "bicubicSmoother", "bicubicSharper", "bilinear", "nearest"), it, { n -> if (n == "bicubicAutomatic") "Automatic" else app.brushflow.engine.words(n) }) { n -> sampling = n } },
        )
        Hollow("Empty fields take what the frame shows.")
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Fill in")
        Acts(2, Act("Size of the layer") { e.picture?.active?.bounds?.let { b -> width = b[2].toInt().toString(); height = b[3].toInt().toString() } }, Act("Clear the fields") { width = ""; height = ""; resolution = "" })
        Heading("Other ways to crop")
        Acts(2, Act("Crop") { e.pick(Tool.Crop) }, Act("Perspective Warp") { e.leaveTask(); e.perspectiveWarp() })
    }

    private companion object {
        const val INSIDE = -1
    }
}

/** The unit square laid on four corners as the eye sees a flat plate. */
class Plate(c: Corners) {
    private val g: Float
    private val h: Float
    private val u: Offset
    private val v: Offset
    private val o = c.a

    init {
        val s = c.a - c.b + c.c - c.d
        val p = c.b - c.c
        val q = c.d - c.c
        val det = (p.x * q.y - p.y * q.x).let { if (kotlin.math.abs(it) < 1e-9f) 1e-9f else it }
        g = (s.x * q.y - s.y * q.x) / det
        h = (p.x * s.y - p.y * s.x) / det
        u = c.b - c.a + c.b * g
        v = c.d - c.a + c.d * h
    }

    fun at(x: Float, y: Float) = (o + u * x + v * y) / (g * x + h * y + 1)

    /** Where [p] lies on the plate, 0..1 along its sides. */
    fun back(p: Offset): Offset {
        val a = u - p * g
        val b = v - p * h
        val c = p - o
        val det = (a.x * b.y - a.y * b.x).let { if (kotlin.math.abs(it) < 1e-9f) 1e-9f else it }
        return Offset((c.x * b.y - c.y * b.x) / det, (a.x * c.y - a.y * c.x) / det)
    }
}
