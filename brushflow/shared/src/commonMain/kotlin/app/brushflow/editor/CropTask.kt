package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.unit.dp
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** The crop frame on the picture, and everything about the picture's size beside it. */
class CropTask(private val e: Editor) : Task("Size") {
    override val buttons get() = false
    private val size = e.view.picture
    private var frame by mutableStateOf(Corners.box(0f, 0f, size.width, size.height))
    private var ratio by mutableStateOf<Float?>(null)
    private var angle by mutableStateOf(0f)
    private var thirds by mutableStateOf(true)
    var follows by mutableStateOf(false)
    private var grabbed: Int? = null
    private var last = Offset.Zero

    override fun finish() {
        val f = frame.turned(-angle)
        val w = frame.width.roundToInt().coerceAtLeast(1)
        val h = frame.height.roundToInt().coerceAtLeast(1)
        if (angle == 0f && w == size.width.toInt() && h == size.height.toInt()) return
        e.command("image.crop") {
            put("x", minOf(f.a.x, f.c.x).roundToInt())
            put("y", minOf(f.a.y, f.c.y).roundToInt())
            put("width", w)
            put("height", h)
            put("angle", angle)
        }
    }

    /** The largest frame of the chosen shape and angle inside the picture. */
    private fun reset() {
        val r = ratio ?: (size.width / size.height)
        val a = angle * kotlin.math.PI.toFloat() / 180
        val c = kotlin.math.abs(kotlin.math.cos(a))
        val s = kotlin.math.abs(kotlin.math.sin(a))
        // A turned w × h box needs w·c + h·s by w·s + h·c.
        val h = minOf(size.width / (r * c + s), size.height / (r * s + c))
        val w = h * r
        frame = Corners.box((size.width - w) / 2, (size.height - h) / 2, w, h).turned(angle)
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        last = e.view.toPicture(at)
        grabbed = frame.grab(e, at, reach) ?: if (last in frame) MIDDLE else null
        return grabbed != null
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to).let { if (follows && grabbed != MIDDLE) caught(it) else it }
        val next = when (val g = grabbed) {
            null -> return
            MIDDLE -> frame.moved(p - last)
            else -> {
                val pulled = frame.pulled(g, p, ratio != null && g % 2 == 0)
                val r = ratio
                if (r == null || g % 2 == 0) pulled else {
                    // Pulling a side keeps the shape by growing around the middle of that side.
                    val upDown = g == 1 || g == 5
                    val along = if (upDown) (pulled.b - pulled.a) else (pulled.d - pulled.a)
                    val want = if (upDown) pulled.height * r else pulled.width / r
                    val more = along / along.getDistance().coerceAtLeast(1f) * ((want - along.getDistance()) / 2)
                    if (upDown) Corners(pulled.a - more, pulled.b + more, pulled.c + more, pulled.d - more)
                    else Corners(pulled.a - more, pulled.b - more, pulled.c + more, pulled.d + more)
                }
            }
        }
        last = p
        // The middle of the frame stays on the picture. Beyond the edge the picture grows.
        if (next.middle.x in 0f..size.width && next.middle.y in 0f..size.height && next.width >= 1 && next.height >= 1) frame = next
    }

    /** On the ruler guide or the crossing of the drawing guide that is near. */
    private fun caught(p: Offset): Offset {
        val near = 12 * e.hand.dp / e.view.scale
        fun Offset.isNear() = (this - p).getDistance() < near
        val g = e.guide.now
        e.guide.shape?.takeIf { g.kind != null && g.kind != GuideKind.Symmetry }?.crossing(p)?.takeIf { it.isNear() }?.let { return it }
        if (!e.rulers.choice.lines) return p
        fun line(vertical: Boolean, v: Float) =
            e.rulers.guides.filter { it.vertical == vertical }.map { it.at.toFloat() }.minByOrNull { kotlin.math.abs(it - v) }?.takeIf { kotlin.math.abs(it - v) < near } ?: v
        return Offset(line(true, p.x), line(false, p.y))
    }

    override fun up(e: Editor) {
        grabbed = null
    }

    override fun DrawScope.over(e: Editor) {
        val s = frame.map(e.view::toScreen)
        val path = Path().apply { s.all.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }; close() }
        val whole = Corners.box(0f, 0f, size.width, size.height).map(e.view::toScreen)
        val sheet = Path().apply { whole.all.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }; close() }
        clipPath(path, ClipOp.Difference) { drawPath(sheet, Color(0x8C0F1014)) }
        if (thirds) for (t in listOf(1 / 3f, 2 / 3f)) {
            val line = Color.White.copy(alpha = .6f)
            drawLine(line, s.a + (s.b - s.a) * t, s.d + (s.c - s.d) * t, 1.dp.toPx())
            drawLine(line, s.a + (s.d - s.a) * t, s.b + (s.c - s.b) * t, 1.dp.toPx())
        }
        frame(e, frame, Color.White)
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        for ((name, r) in Shapes) Choice(name, on = ratio == r, side = 13.dp) { ratio = r; reset() }
        ValueSlider("Straighten", angle, -45f..45f, Modifier.weight(1f), text = { "${number(it).toString().removeSuffix(".0")}°" }) {
            angle = if (kotlin.math.abs(it) < .6f) 0f else number(it)
            reset()
        }
        Choice("Apply crop", side = 13.dp) { e.finishTask(); e.toolBefore() }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        ValueSlider("Straighten", angle, -45f..45f, Modifier.fillMaxWidth(), text = { "${number(it).toString().removeSuffix(".0")}°" }) {
            angle = if (kotlin.math.abs(it) < .6f) 0f else number(it)
            reset()
        }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            for ((name, r) in Shapes) Choice(name, Modifier.weight(1f), on = ratio == r) { ratio = r; reset() }
            Choice("Apply crop", Modifier.weight(2f), on = true) { e.finishTask(); e.toolBefore() }
        }
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        SizeForm(e)
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Image")
        Grid(
            listOf<Pair<String, () -> Unit>>(
                "Crop" to { e.finishTask(); e.toolBefore() }, "Trim" to { e.leaveTask(); e.menu("image.trim") }, "Reveal All" to { e.leaveTask(); e.menu("image.revealAll") },
                "Perspective Crop" to { e.pick(Tool.PerspectiveCrop) }, "Slice" to { e.pick(Tool.Slice) }, "Slice Select" to { e.pick(Tool.SliceSelect) },
            ), 2,
        ) { (name, act), m -> Choice(name, m, onTap = act) }
        Heading("Image Rotation")
        Commands(
            e, "180°" to "image.imageRotation.180", "Arbitrary" to "image.rotation.arbitrary",
            "90° Clockwise" to "image.imageRotation.90cw", "90° Counter Clockwise" to "image.imageRotation.90ccw",
            "Flip Canvas Horizontal" to "image.imageRotation.flipCanvasHorizontal", "Flip Canvas Vertical" to "image.imageRotation.flipCanvasVertical",
        )
        Heading("While you crop")
        Grid(listOf("Rule of thirds", "Follow a guide"), 2) { name, m ->
            if (name == "Rule of thirds") Choice(name, m, on = thirds) { thirds = !thirds }
            else Choice(name, m, on = follows, new = true) {
                follows = !follows
                if (follows && e.guide.shape == null && e.rulers.guides.isEmpty()) e.say("Turn on a guide or drag one from a ruler, and the frame catches on it")
            }
        }
    }

    private companion object {
        const val MIDDLE = -1
        val Shapes = listOf("Free" to null, "1:1" to 1f, "3:2" to 1.5f, "4:3" to 4 / 3f, "16:9" to 16 / 9f)
    }
}

/** The picture's and the canvas's size, as fields with a button that uses them. */
@Composable
private fun ColumnScope.SizeForm(e: Editor) {
    val pic = e.picture ?: return
    val image = androidx.compose.runtime.remember(pic.width, pic.height, pic.resolution) { SizeValues(pic.width, pic.height, pic.resolution) }
    val canvas = androidx.compose.runtime.remember(pic.width, pic.height) { SizeValues(pic.width, pic.height, 0.0) }
    var keep by androidx.compose.runtime.remember { mutableStateOf(true) }
    Heading("Image Size")
    Pairs(
        { m -> Field(image.width, "Width", m, number = true, unit = "px") { t ->
            image.width = t
            if (keep) t.toIntOrNull()?.let { image.height = (it.toLong() * pic.height / pic.width).coerceAtLeast(1).toString() }
        } },
        { m -> Field(image.height, "Height", m, number = true, unit = "px") { t ->
            image.height = t
            if (keep) t.toIntOrNull()?.let { image.width = (it.toLong() * pic.width / pic.height).coerceAtLeast(1).toString() }
        } },
        { m -> Field(image.resolution, "Resolution", m, number = true, unit = "per inch") { image.resolution = it } },
        { m -> ChoicePicker("Resample", image.resample, Resample, m) { image.resample = it } },
    )
    Toggle("Keep proportions", keep) { keep = it }
    if (image.changed(pic.width, pic.height, pic.resolution)) Choice("Resize the picture", Modifier.fillMaxWidth(), on = true) {
        val (w, h) = image.now ?: return@Choice e.say("Give a width and a height")
        e.leaveTask()
        e.command("image.imageSize") {
            put("width", w)
            put("height", h)
            image.resolution.toDoubleOrNull()?.let { put("resolution", it) }
            put("resample", image.resample)
        }
    }
    Heading("Canvas Size")
    Pairs(
        { m -> Field(canvas.width, "Width", m, number = true, unit = "px") { canvas.width = it } },
        { m -> Field(canvas.height, "Height", m, number = true, unit = "px") { canvas.height = it } },
        { m -> ChoicePicker("Anchor", canvas.anchor, Anchors, m) { canvas.anchor = it } },
        { m -> ChoicePicker("Extension colour", canvas.colour, listOf("white", "black", "gray", "transparent", "foreground", "background"), m) { canvas.colour = it } },
    )
    if (canvas.changed(pic.width, pic.height, 0.0)) Choice("Change the canvas", Modifier.fillMaxWidth(), on = true) {
        val (w, h) = canvas.now ?: return@Choice e.say("Give a width and a height")
        e.leaveTask()
        e.command("image.canvasSize") {
            put("width", w)
            put("height", h)
            put("anchor", canvas.anchor)
            put("extensionColor", canvas.colour)
        }
    }
}

private val Resample = listOf("automatic", "preserveDetails", "bicubicSmoother", "bicubicSharper", "bicubic", "nearest", "bilinear", "lanczos", "none")
private val Anchors = listOf("topLeft", "top", "topRight", "left", "center", "right", "bottomLeft", "bottom", "bottomRight")

private class SizeValues(w: Int, h: Int, res: Double) {
    var width by mutableStateOf(w.toString())
    var height by mutableStateOf(h.toString())
    var resolution by mutableStateOf(number(res.toFloat()).toString().removeSuffix(".0"))
    var resample by mutableStateOf("automatic")
    var anchor by mutableStateOf("center")
    var colour by mutableStateOf("white")
    val now get() = width.toIntOrNull()?.let { w -> height.toIntOrNull()?.let { h -> if (w > 0 && h > 0) w to h else null } }
    fun changed(w: Int, h: Int, res: Double) = width != w.toString() || height != h.toString() || resolution != number(res.toFloat()).toString().removeSuffix(".0")
}
