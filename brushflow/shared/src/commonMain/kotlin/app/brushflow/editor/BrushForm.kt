package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import app.brushflow.engine.StrokePoint
import app.brushflow.engine.imageOf
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.flow.conflate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.JsonObject
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.roundToInt

/** Sections of a brush that count only while they are switched on. */
private val Sections = setOf("shapeDynamics", "scattering", "texture", "dualBrush", "colorDynamics", "transfer", "pose")

/** Controls for one brush: [s] is what the user has, [v] all its settings, and [change] takes the new state from the latest one. */
class BrushForm(val s: ToolSettings, val v: JsonObject, private val side: Dp, val change: (ToolSettings.() -> ToolSettings) -> Unit) {
    /** Sets values by their path. A value inside a section switches the section on. */
    fun put(vararg all: Pair<String, JsonElement>) = change {
        copy(edits = all.fold(edits) { e, (path, value) ->
            val section = path.substringBefore('.')
            val on = if (section in Sections && path != "$section.enabled") e.with("$section.enabled", JsonPrimitive(true)) else e
            on.with(path, value)
        })
    }

    fun set(path: String, value: Float) = put(path to JsonPrimitive(value))
    fun set(path: String, value: String) = put(path to JsonPrimitive(value))
    fun set(path: String, value: Boolean) = put(path to JsonPrimitive(value))

    @Composable
    fun Part(name: String, path: String, from: Float = 0f, to: Float = 100f, curve: Float = 1f) =
        Number(name, v.number(path) * 100, from..to, { "${it.roundToInt()}%" }, curve) { set(path, it.roundToInt() / 100f) }

    @Composable
    fun Number(name: String, now: Float, range: ClosedFloatingPointRange<Float>, text: (Float) -> String, curve: Float = 1f, onChange: (Float) -> Unit) =
        ValueSlider(name, now, range, curve = curve, text = text, side = side, onChange = onChange)

    @Composable
    fun Flag(name: String, path: String) = Toggle(name, v.on(path)) { set(path, it) }
}

internal val degrees: (Float) -> String = { "${it.roundToInt()}°" }

/** What the engine needs to draw with the brush in [s] on a test sheet. */
private fun ToolSettings.pad(t: Tool) = buildJsonObject {
    put("brush", patch())
    brush?.let { put("preset", it) }
    put("opacity", (opacity / 100).coerceAtLeast(.01f))
    if (t != Tool.Pencil) put("smoothing", smoothing / 100)
    if (brush == null && t == Tool.Eraser) put("hardness", hardness / 100)
}

/** A stroke on a test sheet, in its pixels. */
class PadStroke(val points: List<StrokePoint>, val colour: Color, val size: Float)

/** Strokes with a brush on a sheet of their own, drawn by the engine again whenever something changes. */
@Composable
fun BrushPad(e: Editor, t: Tool, s: ToolSettings, name: String, modifier: Modifier, strokes: (IntSize) -> List<PadStroke>) {
    var image by remember { mutableStateOf<ImageBitmap?>(null) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val brush by rememberUpdatedState(s)
    val wanted by rememberUpdatedState(strokes)
    LaunchedEffect(t) {
        // While one sheet is being drawn only the newest state waits.
        snapshotFlow { Triple(brush, size, if (size == IntSize.Zero) emptyList() else wanted(size)) }.conflate().collect { (b, at, lines) ->
            if (at.width < 2 || at.height < 2) return@collect
            image = e.ask {
                val bytes = ByteArray(at.width * at.height * 4)
                val params = JsonObject(b.pad(t) + ("strokes" to JsonArray(lines.map { l ->
                    buildJsonObject {
                        put("points", l.points.json())
                        put("color", l.colour.hex)
                        put("size", l.size)
                    }
                })))
                e.engine.pad(params, at.width, at.height, bytes)
                imageOf(bytes, at.width, at.height)
            } ?: image
        }
    }
    Box(modifier.onSizeChanged { size = it }.semantics { contentDescription = name }) {
        image?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds) }
    }
}

/** How a pen's pressure becomes the strength of its effect. Drag a point, tap to add one, drag one out to remove it. */
@Composable
fun ResponseCurve(points: List<Offset>, name: String, modifier: Modifier = Modifier, onChange: (List<Offset>) -> Unit) {
    val p = LocalPalette.current
    val current by rememberUpdatedState(points)
    val change by rememberUpdatedState(onChange)
    Canvas(
        modifier.fillMaxWidth().height(220.dp).clip(RoundedCornerShape(18.dp)).background(p.control).semantics { contentDescription = name }
            .pointerInput(Unit) {
                fun value(o: Offset) = Offset(o.x / size.width, 1 - o.y / size.height)
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    val reach = 28.dp.toPx()
                    fun far(a: Offset) = hypot((a.x - value(down.position).x) * size.width, (a.y - value(down.position).y) * size.height)
                    var all = current
                    var i = all.indices.minBy { far(all[it]) }
                    if (far(all[i]) > reach && all.size < 16) {
                        val at = value(down.position)
                        all = (all + Offset(at.x.coerceIn(.02f, .98f), at.y.coerceIn(0f, 1f))).sortedBy { it.x }
                        i = all.indices.minBy { far(all[it]) }
                        change(rising(all, i))
                    }
                    drag(down.id) { c ->
                        c.consume()
                        if (i !in all.indices) return@drag
                        val at = value(c.position)
                        val inner = i != 0 && i != all.lastIndex
                        if (inner && (at.y < -.18f || at.y > 1.18f)) {
                            all = all.filterIndexed { n, _ -> n != i }
                            i = -1
                        } else {
                            val low = if (i == 0) 0f else all[i - 1].x + .02f
                            val high = if (i == all.lastIndex) 1f else all[i + 1].x - .02f
                            // The ends stay at no pressure and full pressure.
                            val x = if (i == 0) 0f else if (i == all.lastIndex) 1f else at.x.coerceIn(low, maxOf(low, high))
                            all = rising(all.mapIndexed { n, o -> if (n == i) Offset(x, at.y.coerceIn(0f, 1f)) else o }, i)
                        }
                        change(all)
                    }
                }
            },
    ) {
        val hair = 1.dp.toPx()
        for (i in 1..3) {
            drawLine(p.track, Offset(size.width * i / 4, 0f), Offset(size.width * i / 4, size.height), hair)
            drawLine(p.track, Offset(0f, size.height * i / 4), Offset(size.width, size.height * i / 4), hair)
        }
        val f = monotone(points)
        val line = Path().apply {
            for (i in 0..160) {
                val x = i / 160f
                if (i == 0) moveTo(0f, size.height * (1 - f(x))) else lineTo(size.width * x, size.height * (1 - f(x)))
            }
        }
        drawPath(line, p.accent, style = Stroke(4.dp.toPx(), cap = StrokeCap.Round))
        points.forEachIndexed { i, o ->
            // The two ends show only once they were moved.
            if ((i == 0 && o.y == 0f) || (i == points.lastIndex && o.y == 1f)) return@forEachIndexed
            val at = Offset(size.width * o.x, size.height * (1 - o.y))
            drawCircle(Color.White, 10.dp.toPx(), at)
            drawCircle(p.accent, 10.dp.toPx(), at, style = Stroke(4.dp.toPx()))
        }
    }
}

/** More pressure never means less: the other points make way for point [i]. */
private fun rising(all: List<Offset>, i: Int) = all.mapIndexed { n, o ->
    when {
        n < i -> o.copy(y = minOf(o.y, all[i].y))
        n > i -> o.copy(y = maxOf(o.y, all[i].y))
        else -> o
    }
}

/** The curve the engine lays through the points (Fritsch and Carlson's). */
internal fun monotone(points: List<Offset>): (Float) -> Float {
    val n = points.size
    if (n < 2) return { it }
    val slope = List(n - 1) { (points[it + 1].y - points[it].y) / (points[it + 1].x - points[it].x).coerceAtLeast(1e-6f) }
    val m = FloatArray(n) { i ->
        when (i) {
            0 -> slope.first()
            n - 1 -> slope.last()
            else -> if (slope[i - 1] * slope[i] <= 0) 0f else (slope[i - 1] + slope[i]) / 2
        }
    }
    for (i in 0 until n - 1) {
        if (abs(slope[i]) < 1e-9f) {
            m[i] = 0f
            m[i + 1] = 0f
            continue
        }
        val a = m[i] / slope[i]
        val b = m[i + 1] / slope[i]
        val h = hypot(a, b)
        if (h > 3) {
            m[i] = 3 / h * a * slope[i]
            m[i + 1] = 3 / h * b * slope[i]
        }
    }
    return { x ->
        val k = points.indexOfLast { it.x <= x }
        if (k < 0) points.first().y else if (k >= n - 1) points.last().y else {
            val w = points[k + 1].x - points[k].x
            val t = (x - points[k].x) / w
            val (t2, t3) = t * t to t * t * t
            (points[k].y * (2 * t3 - 3 * t2 + 1) + m[k] * w * (t3 - 2 * t2 + t) + points[k + 1].y * (3 * t2 - 2 * t3) + m[k + 1] * w * (t3 - t2)).coerceIn(0f, 1f)
        }
    }
}

internal fun JsonObject.curve(path: String): List<Offset> =
    (at(path) as? JsonArray)?.mapNotNull { p -> (p as? JsonArray)?.let { Offset((it[0] as JsonPrimitive).floatOrNull ?: 0f, (it[1] as JsonPrimitive).floatOrNull ?: 0f) } }
        ?.takeIf { it.size >= 2 } ?: listOf(Offset(0f, 0f), Offset(1f, 1f))

internal fun List<Offset>.points() = JsonArray(map { JsonArray(listOf(JsonPrimitive(it.x), JsonPrimitive(it.y))) })
