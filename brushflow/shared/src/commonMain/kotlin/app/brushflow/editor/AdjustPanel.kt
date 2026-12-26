package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.engine.Layer
import app.brushflow.engine.paramsOf
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** Adjustment layers under the names of the design, the six on the panel first. */
private val Kinds = listOf(
    "levels" to "Levels", "exposure" to "Exposure", "vibrance" to "Vibrance", "colorBalance" to "Colour balance", "blackWhite" to "Black & white",
    "photoFilter" to "Photo filter", "curves" to "Curves", "hueSaturation" to "Hue and saturation", "brightnessContrast" to "Brightness", "light" to "Light",
    "clarityDehaze" to "Clarity", "grain" to "Grain", "channelMixer" to "Channel mixer", "selectiveColor" to "Selective colour", "colorLookup" to "Colour lookup",
    "gradientMap" to "Gradient map", "posterize" to "Posterise", "threshold" to "Threshold", "invert" to "Invert",
)

@Composable
fun AdjustPanel(e: Editor) {
    AdjustNow(e)
    AdjustMore(e)
}

/** The adjustment layer in hand. */
@Composable
fun AdjustNow(e: Editor) {
    val l = e.picture?.active?.takeIf { it.adjustment != null }
    if (l == null) {
        Label("Pick an adjustment. It goes on its own layer, so the picture under it stays as it is.", colour = LocalPalette.current.secondary, lines = 4)
        return
    }
    val p = LocalPalette.current
    val a = l.adjustment ?: return
    val kind = a["kind"]?.jsonPrimitive?.content.orEmpty()
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(p.selectedRow).padding(start = 10.dp, top = 6.dp, bottom = 6.dp),
        Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) {
        Box(Modifier.size(56.dp, 44.dp).clip(RoundedCornerShape(10.dp)).background(p.control), Alignment.Center) { LineIcon(Lines.Spline, p.text, 20.dp) }
        Column(Modifier.weight(1f).heightIn(min = 48.dp), Arrangement.spacedBy(3.dp, Alignment.CenterVertically)) {
            Label(l.name, weight = FontWeight.SemiBold)
            Label(if (l.hasMask) "Painting its mask" else "On the whole picture", size = 13, colour = p.secondary)
        }
        IconButton(if (l.visible) Lines.Eye else Lines.EyeOff, if (l.visible) "Hide ${l.name}" else "Show ${l.name}") { e.props(l.id) { put("visible", !l.visible) } }
    }
    val params = a["params"] as? JsonObject ?: JsonObject(emptyMap())
    if (kind == "curves") CurveEditor(e, l, params) else {
        val spec = remember(kind) { paramsOf(e.describe("layer.newAdjustmentLayer.$kind").substringBefore("} + {") + "}") }
        val state = remember(l.id, kind) { FormState(params) }
        ParamForm(spec, state) { now, last ->
            e.live("layer.setAdjustment", buildJsonObject {
                put("layer", l.id)
                now.forEach { (k, v) -> put(k, v) }
            }, last)
        }
    }
}

@Composable
fun AdjustMore(e: Editor) {
    Heading("More adjustments")
    Grid(Kinds, 2) { (id, name), m -> Choice(name, m) { e.command("layer.newAdjustmentLayer.$id") } }
}

/** The tone curve over the picture's histogram. Drag a point, tap the line to add one, drag a point out to remove it. */
@Composable
private fun CurveEditor(e: Editor, l: Layer, params: JsonObject) {
    val p = LocalPalette.current
    var channel by remember { mutableStateOf("points") }
    Grid(listOf("points" to "RGB", "red" to "R", "green" to "G", "blue" to "B"), 4) { (id, name), m -> Choice(name, m, on = channel == id) { channel = id } }
    fun read(): List<Offset> = (params[channel] as? JsonArray)?.map { Offset(it.jsonArray[0].jsonPrimitive.float, it.jsonArray[1].jsonPrimitive.float) }
        ?.takeIf { it.size >= 2 } ?: listOf(Offset(0f, 0f), Offset(255f, 255f))
    var points by remember(l.id, channel, params) { mutableStateOf(read()) }
    val current by rememberUpdatedState(points)
    val histogram = e.histogram
    fun send(last: Boolean) = e.live("layer.setAdjustment", buildJsonObject {
        put("layer", l.id)
        put(channel, JsonArray(points.map { JsonArray(listOf(JsonPrimitive(it.x.roundToInt()), JsonPrimitive(it.y.roundToInt()))) }))
    }, last)
    Canvas(
        Modifier.fillMaxWidth().height(190.dp).clip(RoundedCornerShape(16.dp)).background(p.control).semantics { contentDescription = "Tone curve" }
            .pointerInput(l.id, channel) {
                val side = 25.dp.toPx()
                fun value(o: Offset) = Offset((o.x - side) / (size.width - side * 2) * 255, (1 - o.y / size.height) * 255)
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    val at = value(down.position)
                    val reach = 24.dp.toPx() / (size.width - side * 2) * 255
                    var i = current.indices.minBy { (current[it] - at).getDistance() }
                    if ((current[i] - at).getDistance() > reach && current.size < 16) {
                        points = (current + Offset(at.x.coerceIn(1f, 254f), at.y.coerceIn(0f, 255f))).sortedBy { it.x }
                        i = points.indices.minBy { (points[it] - at).getDistance() }
                        send(false)
                    }
                    drag(down.id) { c ->
                        c.consume()
                        val now = points
                        if (i !in now.indices) return@drag
                        val v = value(c.position)
                        val low = if (i == 0) 0f else now[i - 1].x + 2
                        val high = if (i == now.lastIndex) 255f else now[i + 1].x - 2
                        if ((v.y < -40 || v.y > 295) && i != 0 && i != now.lastIndex) {
                            points = now.filterIndexed { n, _ -> n != i }
                            i = -1
                        } else points = now.mapIndexed { n, o -> if (n == i) Offset(v.x.coerceIn(low, maxOf(low, high)), v.y.coerceIn(0f, 255f)) else o }
                        send(false)
                    }
                    send(true)
                }
            },
    ) {
        val side = 25.dp.toPx()
        val w = size.width - side * 2
        val h = size.height
        // Neighbours blended, so single spikes don't hide the rest.
        val soft = IntArray(256) { i -> (-6..6).sumOf { d -> histogram.getOrElse(i + d) { 0 } * (7 - kotlin.math.abs(d)) } }
        val most = soft.sorted().getOrElse(250) { 1 }.coerceAtLeast(1)
        val hill = Path().apply {
            moveTo(side, h)
            for (i in 0..255) lineTo(side + w * i / 255, h - h * .72f * (soft[i].toFloat() / most).coerceAtMost(1f))
            lineTo(side + w, h)
            close()
        }
        drawPath(hill, p.track)
        val f = spline(points)
        val line = Path().apply {
            for (x in 0..255) {
                val o = Offset(side + w * x / 255, h - h * f(x.toFloat()).coerceIn(0f, 255f) / 255)
                if (x == 0) moveTo(o.x, o.y) else lineTo(o.x, o.y)
            }
        }
        drawPath(line, p.accent, style = Stroke(3.dp.toPx(), cap = StrokeCap.Round))
        for (o in points) {
            val c = Offset(side + w * o.x / 255, h - h * o.y / 255)
            drawCircle(p.knob, 9.dp.toPx(), c)
            drawCircle(p.accent, 9.dp.toPx(), c, style = Stroke(3.dp.toPx()))
        }
    }
}

/** A natural cubic curve through the points, flat before the first and after the last. */
private fun spline(points: List<Offset>): (Float) -> Float {
    val n = points.size
    val second = FloatArray(n)
    val u = FloatArray(n)
    for (i in 1 until n - 1) {
        val s = (points[i].x - points[i - 1].x) / (points[i + 1].x - points[i - 1].x)
        val q = s * second[i - 1] + 2
        second[i] = (s - 1) / q
        val d = (points[i + 1].y - points[i].y) / (points[i + 1].x - points[i].x) - (points[i].y - points[i - 1].y) / (points[i].x - points[i - 1].x)
        u[i] = (6 * d / (points[i + 1].x - points[i - 1].x) - s * u[i - 1]) / q
    }
    for (i in n - 2 downTo 0) second[i] = second[i] * second[i + 1] + u[i]
    second[n - 1] = 0f
    return { x ->
        val k = points.indexOfLast { it.x <= x }
        when {
            k < 0 -> points.first().y
            k >= n - 1 -> points.last().y
            else -> {
                val (a, b) = points[k] to points[k + 1]
                val h = b.x - a.x
                val s = (b.x - x) / h
                val t = (x - a.x) / h
                s * a.y + t * b.y + ((s * s * s - s) * second[k] + (t * t * t - t) * second[k + 1]) * h * h / 6
            }
        }
    }
}
