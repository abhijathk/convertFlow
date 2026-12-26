package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.double
import kotlinx.serialization.json.float
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import kotlin.math.roundToInt

internal fun Offset.json(): JsonArray = buildJsonArray { add(x); add(y) }
internal fun JsonElement.offset() = jsonArray.let { Offset(it[0].jsonPrimitive.float, it[1].jsonPrimitive.float) }
internal val HandleRim = Color(0xFFB87F00)
internal val HandleYellow = Color(0xFFFFC53D)

/** One of the points a finger can pull. */
internal fun DrawScope.knob(at: Offset, on: Boolean = false, size: Float = 8f) {
    drawCircle(if (on) HandleYellow else Color.White, size.dp.toPx(), at)
    drawCircle(HandleRim, size.dp.toPx(), at, style = Stroke((size * .375f).dp.toPx()))
}

/**
 * Work whose steps the picture doesn't know until it is applied: undo takes them back one at a time. [T] is all that
 * can change.
 */
abstract class SteppedTask<T : Any>(protected val e: Editor, name: String) : Task(name) {
    abstract var now: T
    private val past = mutableStateListOf<T>()
    private var asking: Job? = null
    private var changed = false

    /** Shows the picture as [now] makes it. */
    protected abstract fun show()

    /** Remembers how it is, before a change. */
    protected fun step() {
        past += now
        changed = true
    }

    protected fun forget() = past.clear()

    override val canUndo get() = past.isNotEmpty()
    override fun undo(): Boolean {
        now = past.removeLastOrNull() ?: return false
        show()
        return true
    }

    /** Asks the engine for what the last movement makes. A newer one replaces it. */
    protected fun ask(id: String, params: JsonObject, then: (JsonElement) -> Unit) {
        asking?.cancel()
        asking = e.run {
            val r = e.engine.command(id, params)
            withContext(Dispatchers.Main) { then(r) }
        }
    }

    override fun finish() = e.keepLive().let {}
    override fun leave() = finish()
    override fun cancel() = e.dropLive().let {}
}

/** A warp with the mesh that shows it, in picture pixels. */
class WarpShape(val warp: JsonObject, val points: List<Offset>, val across: Int, val handle: Offset?, val corners: Set<Int>, val split: Set<Int>) {
    val down get() = points.size / across
    val style get() = warp["style"]!!.jsonPrimitive.content
    fun number(name: String) = (warp[name] as? JsonPrimitive)?.float ?: 0f
    val values get() = (warp["values"] as? JsonArray)?.map { it.jsonPrimitive.double }.orEmpty()

    companion object {
        fun of(r: JsonElement) = r.jsonObject.let { o ->
            WarpShape(
                o["warp"]!!.jsonObject, o["points"]!!.jsonArray.map { it.offset() }, o["across"]!!.jsonPrimitive.int,
                o["handle"].takeIf { it is JsonArray }?.offset(), o["corners"]!!.jsonArray.map { it.jsonPrimitive.int }.toSet(),
                o["split"]!!.jsonArray.map { it.jsonPrimitive.int }.toSet(),
            )
        }
    }
}

/** What a tap on the picture does to the lines of a warp. */
enum class Cut(val label: String, val id: String) {
    Across("Split Warp Horizontally", "splitWarpHorizontally"), Down("Split Warp Vertically", "splitWarpVertically"),
    Both("Split Warp Crosswise", "splitWarpCrosswise"), Remove("Remove Warp Split", "removeWarpSplit"), Corner("Smooth or corner", ""),
}

/** Bends the layer: a ready shape with a bend, or a net whose points and lines are pulled with the finger. */
class WarpTask(e: Editor, box: Corners, cut: Cut? = null) : SteppedTask<WarpShape>(e, "Transform") {
    override val buttons get() = false
    private val start = buildJsonObject {
        put("style", "custom")
        put("bounds", buildJsonArray { add(box.a.x); add(box.a.y); add(box.c.x); add(box.c.y) })
        put("mesh", identity(box))
    }
    override var now by mutableStateOf(WarpShape(start, net(box), 4, null, emptySet(), emptySet()))
    private var cut by mutableStateOf(cut)
    private var lines by mutableStateOf(true)
    private var sampling by mutableStateOf("bicubic")
    private var picked by mutableStateOf<Int?>(null)

    /** What the finger holds: a point of the net, the bend, a value of the cylinder, or the surface. */
    private var held: Any? = null
    private var from = now
    private var last = Offset.Zero
    private var moved = false

    override fun show() = e.live("edit.transform.warp", buildJsonObject {
        put("warp", now.warp)
        put("interpolation", sampling)
    })

    private fun change(newStep: Boolean = true, params: JsonObjectBuilder.() -> Unit) {
        if (newStep) step()
        ask("brushflow.warp", buildJsonObject(params)) {
            now = WarpShape.of(it)
            if (picked != null && picked !in now.points.indices) picked = null
            show()
        }
    }

    private fun with(vararg set: Pair<String, JsonElement>, newStep: Boolean = false) =
        change(newStep) { put("warp", JsonObject(now.warp + set)) }

    fun pose(name: String) = with(
        "style" to JsonPrimitive(name), "mesh" to JsonNull, "values" to JsonArray(emptyList()), "corners" to JsonArray(emptyList()),
        "bend" to JsonPrimitive(if (name in Plain) 0f else now.number("bend").takeIf { it != 0f } ?: 50f), newStep = true,
    ).also { picked = null }

    private fun cylinder(i: Int, v: Double, newStep: Boolean = false) = with(
        "mesh" to JsonNull, "values" to JsonArray(from.values.mapIndexed { n, old -> JsonPrimitive(if (n == i) v else old) }), newStep = newStep,
    )

    private fun lineCommand(id: String, params: JsonObjectBuilder.() -> Unit = {}) {
        step()
        ask("edit.transform.$id", buildJsonObject { put("warp", now.warp); params() }) { r -> change(false) { put("warp", r.jsonObject["warp"]!!) } }
    }

    // --- the finger ---

    private fun handles(w: WarpShape): List<Pair<Any, Offset>> = when {
        w.style == "cylinder" -> w.values.let { v ->
            val a = (v[2] - v[0]) / 2
            val x = (v[0] + v[2]) / 2
            fun at(x: Double, y: Double) = Offset(x.toFloat(), y.toFloat())
            listOf(
                Side(0) to at(v[0], (v[1] + v[3]) / 2), Side(2) to at(v[2], (v[1] + v[3]) / 2),
                Side(3) to at(v[2], v[3]), Side(1) to at(v[0], v[1]), Side(4) to at(x, v[3] + v[4] * a), Side(5) to at(x, v[1] + v[5] * a),
            )
        }
        w.style != "custom" -> listOfNotNull(w.handle?.let { Bend to it })
        else -> w.points.indices.filter { shown(w, it) }.map { it to w.points[it] }
    }

    private fun knot(w: WarpShape, i: Int) = i % w.across % 3 == 0 && i / w.across % 3 == 0

    /** Knots always show. The points that bend the lines show at the four corners and around the knot in hand. */
    private fun shown(w: WarpShape, i: Int): Boolean {
        if (knot(w, i)) return true
        val (x, y) = i % w.across to i / w.across
        if (x % 3 != 0 && y % 3 != 0) return false
        val (kx, ky) = (x + 1) / 3 * 3 to (y + 1) / 3 * 3
        return (kx == 0 || kx == w.across - 1) && (ky == 0 || ky == w.down - 1) || ky * w.across + kx == picked
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        last = e.view.toPicture(at)
        from = now
        moved = false
        val c = cut
        if (c != null) {
            if (c == Cut.Corner) {
                val i = now.split.minByOrNull { (e.view.toScreen(now.points[it]) - at).getDistance() }
                if (i == null) e.say("Split the warp first") else change { put("warp", now.warp); put("convert", i) }
            } else lineCommand(c.id) { put("at", last.json()) }
            cut = null
            held = null
            return true
        }
        val near = handles(now).map { (h, p) -> Triple(h, (e.view.toScreen(p) - at).getDistance(), if (h is Int && !knot(now, h)) .8f else 1f) }.filter { it.second < reach * it.third }.minByOrNull { it.second / it.third }
        held = near?.first ?: if (inside(last)) Surface else null
        (held as? Int)?.let { if (knot(now, it)) picked = it }
        return held != null
    }

    private fun inside(p: Offset): Boolean {
        val w = now
        val edge = (0 until w.across).map { w.points[it] } + (1 until w.down).map { w.points[it * w.across + w.across - 1] } +
            (w.across - 2 downTo 0).map { w.points[(w.down - 1) * w.across + it] } + (w.down - 2 downTo 1).map { w.points[it * w.across] }
        var odd = false
        for (i in edge.indices) {
            val a = edge[i]
            val b = edge[(i + 1) % edge.size]
            if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) odd = !odd
        }
        return odd
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        val h = held ?: return
        if (!moved) step()
        moved = true
        when (h) {
            is Int -> change(false) { put("warp", from.warp); putJsonObject("drag") { put("index", h); put("by", (p - last).json()) } }
            Bend -> change(false) { put("warp", from.warp); put("bendTo", p.json()) }
            is Side -> {
                val v = from.values
                val a = (v[2] - v[0]) / 2
                when (h.i) {
                    0 -> cylinder(0, minOf(p.x.toDouble(), v[2] - 1))
                    2 -> cylinder(2, maxOf(p.x.toDouble(), v[0] + 1))
                    1, 3 -> cylinder(h.i, p.y.toDouble())
                    4 -> cylinder(4, (p.y - v[3]) / a)
                    else -> cylinder(5, (p.y - v[1]) / a)
                }
            }
            else -> if (from.style == "custom") change(false) { put("warp", from.warp); putJsonObject("drag") { put("at", last.json()); put("by", (p - last).json()) } }
        }
    }

    override fun up(e: Editor) {
        held = null
    }

    override fun DrawScope.over(e: Editor) {
        val w = now
        val s = w.points.map(e.view::toScreen)
        fun line(all: List<Offset>, thick: Boolean) {
            val path = Path().apply {
                moveTo(all[0].x, all[0].y)
                for (i in 1 until all.size - 2 step 3) cubicTo(all[i].x, all[i].y, all[i + 1].x, all[i + 1].y, all[i + 2].x, all[i + 2].y)
            }
            drawPath(path, if (thick) HandleYellow else HandleYellow.copy(alpha = .75f), style = Stroke((if (thick) 3 else 1.5f).toFloat().dp.toPx()))
        }
        if (lines || w.style == "custom") {
            for (y in 0 until w.down step 3) line(s.subList(y * w.across, (y + 1) * w.across), y == 0 || y == w.down - 1)
            for (x in 0 until w.across step 3) line(s.indices.filter { it % w.across == x }.map(s::get), x == 0 || x == w.across - 1)
        }
        // The thirds of each field show how the surface runs. They can't be pulled themselves.
        if (lines && w.across <= 13 && w.down <= 13) thirds(s, w)
        if (w.style == "custom") for (i in s.indices) if (!knot(w, i) && shown(w, i)) {
            val k = (i / w.across + 1) / 3 * 3 * w.across + (i % w.across + 1) / 3 * 3
            drawLine(Color.White, s[k], s[i], 1.5.dp.toPx())
        }
        for ((h, p) in handles(w)) knob(e.view.toScreen(p), h == picked, if (h is Int && !knot(w, h)) 5.5f else 8f)
    }

    private fun DrawScope.thirds(s: List<Offset>, w: WarpShape) {
        fun spot(px: Int, py: Int, u: Float, v: Float): Offset {
            fun b(t: Float) = floatArrayOf((1 - t) * (1 - t) * (1 - t), 3 * t * (1 - t) * (1 - t), 3 * t * t * (1 - t), t * t * t)
            val (bu, bv) = b(u) to b(v)
            var p = Offset.Zero
            for (j in 0..3) for (i in 0..3) p += s[(py + j) * w.across + px + i] * (bu[i] * bv[j])
            return p
        }
        val thin = Color.White.copy(alpha = .45f)
        for (py in 0 until w.down - 1 step 3) for (px in 0 until w.across - 1 step 3) for (t in listOf(1 / 3f, 2 / 3f)) for (n in 0 until 12) {
            drawLine(thin, spot(px, py, n / 12f, t), spot(px, py, (n + 1) / 12f, t), 1.dp.toPx())
            drawLine(thin, spot(px, py, t, n / 12f), spot(px, py, t, (n + 1) / 12f), 1.dp.toPx())
        }
    }

    // --- panel and bar ---

    private fun reset() = change { put("warp", start) }.also { picked = null }

    private fun leaveFor(how: String) {
        e.finishTask()
        e.transform(how)
    }

    @Composable
    private fun BendSlider(m: Modifier) = Amount("Bend", "bend", m)

    @Composable
    private fun Amount(label: String, name: String, m: Modifier = Modifier.fillMaxWidth()) =
        ValueSlider(label, now.number(name), -100f..100f, m, text = { "${it.roundToInt()}%".replace('-', '−') }) { v -> with(name to JsonPrimitive(v.roundToInt())) }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Free", side = 13.dp) { leaveFor("freeTransform") }
        Choice("Uniform", side = 13.dp) { leaveFor("scale") }
        Choice("Distort", side = 13.dp) { leaveFor("distort") }
        Choice("Warp", on = true, side = 13.dp) {}
        if (now.style !in Plain) BendSlider(Modifier.weight(1f)) else Hint(Modifier.weight(1f))
        Choice("Reset", side = 13.dp) { reset() }
        Choice("Done", side = 13.dp) { e.finishTask() }
    }

    @Composable
    private fun Hint(m: Modifier) = Label(
        when {
            cut == Cut.Corner -> "Tap a point where lines cross"
            cut == Cut.Remove -> "Tap the line to remove"
            cut != null -> "Tap where the line goes"
            now.style == "cylinder" -> "Pull the points"
            else -> "Pull a point or the picture"
        },
        m, colour = LocalPalette.current.secondary, lines = 2,
    )

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        if (now.style !in Plain) BendSlider(Modifier.fillMaxWidth()) else Hint(Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            Choice("Reset", Modifier.weight(1f)) { reset() }
            Choice("Cancel", Modifier.weight(1f)) { e.cancelTask() }
            Choice("Done", Modifier.weight(1f), on = true) { e.finishTask() }
        }
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val fields = now.across / 3 to now.down / 3
        Pairs(
            { ChoicePicker("Shape", now.style, Styles, it, { n -> if (n == "custom") "By hand" else words(n) }) { n -> pose(n) } },
            { ChoicePicker("Net", if (fields.first == fields.second) "${fields.first}" else "own", listOf("1", "2", "3", "4", "5"), it, { n -> if (n == "own") "${fields.first} × ${fields.second}" else "$n × $n" }) { n ->
                lineCommand("warpGrid") { put("size", n.toInt()) }
            } },
            { ChoicePicker("Sampling", sampling, listOf("bicubic", "bilinear", "nearest"), it) { n -> sampling = n; show() } },
        )
        if (now.style !in Plain) {
            Toggle("Bend it upright", now.warp["vertical"] == JsonPrimitive(true)) { with("vertical" to JsonPrimitive(it), newStep = true) }
            Amount("Bend", "bend")
            Amount("Lean across", "hDistort")
            Amount("Lean down", "vDistort")
            Choice("Pull its points by hand", Modifier.fillMaxWidth()) { change { put("warp", now.warp); put("free", true) } }
        }
        if (now.style == "cylinder") ValueSlider("Wrap round", (now.values.getOrElse(6) { .9 } * 100).toFloat(), 0f..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}%" }) { from = now; cylinder(6, it / 100.0) }
        Toggle("Show the net", lines) { lines = it }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Split the warp")
        Grid(Cut.entries.toList(), 2) { c, m -> Choice(c.label, m, on = cut == c, side = 4.dp) { cut = if (cut == c) null else c } }
        Heading("Other ways to bend")
        Grid(listOf<Pair<String, () -> Unit>>("Puppet Warp" to { e.finishTask(); e.puppet() }, "Perspective Warp" to { e.finishTask(); e.perspectiveWarp() }), 2) { (n, act), m -> Choice(n, m, side = 4.dp, onTap = act) }
    }

    private object Bend
    private object Surface
    private data class Side(val i: Int)

    private companion object {
        val Plain = setOf("custom", "cylinder")
        val Styles = listOf(
            "custom", "arc", "arcLower", "arcUpper", "arch", "bulge", "shellLower", "shellUpper", "flag", "wave", "fish", "rise",
            "fisheye", "inflate", "squeeze", "twist", "cylinder",
        )

        fun net(b: Corners) = (0..3).flatMap { y -> (0..3).map { x -> b.a + Offset(b.width * x / 3, b.height * y / 3) } }
        fun identity(b: Corners) = buildJsonObject {
            put("us", buildJsonArray { add(0); add(1) })
            put("vs", buildJsonArray { add(0); add(1) })
            put("points", JsonArray(net(b).map { it.json() }))
        }
    }
}

/** Bends the layer in hand, or what is selected of it. */
fun Editor.warp(cut: Cut? = null) = box()?.let { b ->
    if (tool != Tool.Move) pick(Tool.Move)
    start(WarpTask(this, b, cut))
} ?: Unit
