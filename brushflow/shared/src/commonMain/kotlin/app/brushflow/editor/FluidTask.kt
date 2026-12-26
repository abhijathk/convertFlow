package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import app.brushflow.engine.Damage
import app.brushflow.engine.imageOf
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt
import kotlin.time.TimeSource

/** Pushes the paint of a layer about like something wet. PhotoCraft's Liquify, felt under the finger. */
class FluidTask(private val e: Editor) : Task("Fluid Warp") {
    enum class Way(val label: String, val id: String) {
        Push("Push", "forwardWarp"), Smooth("Smooth", "smooth"), Twirl("Twirl", "twirlCw"), Pucker("Pucker", "pucker"), Bloat("Bloat", "bloat"),
        Left("Push Left", "pushLeft"), Rebuild("Rebuild", "reconstruct"), Freeze("Freeze", "freeze"), Thaw("Thaw", "thaw"),
    }

    /** The lines of the mesh and how frozen each crossing is. */
    private class Mesh(val columns: Int, val places: List<Float>, val frozen: List<Float>, val veil: ImageBitmap)

    var way by mutableStateOf(Way.Push)
    private var wide by mutableStateOf(124f)
    private var density by mutableStateOf(50f)
    private var pressure by mutableStateOf(100f)
    private var rate by mutableStateOf(80f)
    private var pen by mutableStateOf(true)
    private var back by mutableStateOf(false)
    private var rest by mutableStateOf(100f)
    private var showMesh by mutableStateOf(false)
    private var showMask by mutableStateOf(true)
    private var showBackdrop by mutableStateOf(true)
    private var preview by mutableStateOf(true)
    private var coarse by mutableStateOf(false)
    private var mesh by mutableStateOf<Mesh?>(null)

    /** How many strokes there are to take back. */
    var strokes by mutableStateOf(0)
        private set
    private var open by mutableStateOf(false)
    private var finger by mutableStateOf<Offset?>(null)
    private var clock = TimeSource.Monotonic.markNow()

    /** Places the engine has not heard of yet, with the time since the one before. */
    private var waiting = emptyList<JsonArray>()
    private var working = false

    init {
        e.run {
            e.engine.command("brushflow.fluid.begin")
            withContext(Dispatchers.Main) { open = true }
        }
    }

    private suspend fun step(params: JsonObject) {
        val r = e.engine.command("brushflow.fluid", params).jsonObject
        val a = r.getValue("area").jsonArray.map { it.jsonPrimitive.int }
        if (a[2] > a[0] && a[3] > a[1]) e.strokeChanged(Damage.Area(a[0], a[1], a[2], a[3]))
        withContext(Dispatchers.Main) { strokes = r.getValue("strokes").jsonPrimitive.int }
    }

    private fun act(what: String, more: JsonObject = JsonObject(emptyMap())) = e.run {
        step(JsonObject(more + ("do" to JsonPrimitive(what))))
        look()
    }

    /** Reads the mesh again where it is on show. */
    private suspend fun look() {
        if (!showMesh && !showMask) return
        val r = e.engine.command("brushflow.fluid.grid", buildJsonObject { put("columns", if (showMesh && coarse) 24 else 64) }).jsonObject
        val columns = r.getValue("columns").jsonPrimitive.int
        val frozen = r.getValue("frozen").jsonArray.map { it.jsonPrimitive.float }
        val veil = ByteArray(frozen.size * 4)
        frozen.forEachIndexed { i, f ->
            // Red, thinned by its own opacity the way pictures are kept.
            veil[i * 4] = (f * .5f * 238).toInt().toByte()
            veil[i * 4 + 1] = (f * .5f * 60).toInt().toByte()
            veil[i * 4 + 2] = (f * .5f * 50).toInt().toByte()
            veil[i * 4 + 3] = (f * .5f * 255).toInt().toByte()
        }
        val made = Mesh(columns, r.getValue("places").jsonArray.map { it.jsonPrimitive.float }, frozen, imageOf(veil, columns + 1, frozen.size / (columns + 1)))
        withContext(Dispatchers.Main) { mesh = made }
    }

    private fun stroke(tool: String, points: JsonArray = JsonArray(emptyList()), amount: Float? = null) = buildJsonObject {
        put("stroke", buildJsonObject {
            put("tool", tool)
            put("size", wide)
            put("density", density)
            put("pressure", pressure)
            put("rate", rate)
            put("points", points)
            if (amount != null) put("amount", amount)
        })
    }

    private fun send() {
        if (working) return
        working = true
        e.run {
            while (true) {
                val now = withContext(Dispatchers.Main) { waiting.also { waiting = emptyList(); if (it.isEmpty()) working = false } }
                if (now.isEmpty()) break
                step(buildJsonObject { put("do", "move"); put("points", JsonArray(now)) })
            }
        }
    }

    private fun add(at: Offset) {
        val p = e.view.toPicture(at)
        val ms = clock.elapsedNow().inWholeMicroseconds / 1000f
        clock = TimeSource.Monotonic.markNow()
        waiting = waiting + listOf(JsonArray(listOf(p.x, p.y, ms).map(::JsonPrimitive)))
        send()
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        if (!open) return false
        finger = at
        clock = TimeSource.Monotonic.markNow()
        val p = e.view.toPicture(at)
        val tool = if (way == Way.Twirl && back) "twirlCcw" else way.id
        val first = JsonArray(listOf(JsonArray(listOf(JsonPrimitive(p.x), JsonPrimitive(p.y)))))
        e.run { step(JsonObject(stroke(tool, first) + ("do" to JsonPrimitive("down")))) }
        return true
    }

    override fun move(e: Editor, to: Offset) {
        finger = to
        add(to)
    }

    override fun up(e: Editor) {
        finger = null
        e.run { look() }
    }

    override fun undo(): Boolean {
        if (strokes == 0) return false
        act("undo")
        return true
    }

    override val canUndo get() = strokes > 0

    override fun finish() = end(strokes > 0)
    override fun cancel() = end(false)

    private fun end(keep: Boolean) {
        if (!open) return
        open = false
        e.run {
            try {
                e.engine.command("brushflow.fluid.end", buildJsonObject { put("keep", keep) })
            } finally {
                e.strokeDone()
            }
        }
    }

    override fun DrawScope.over(e: Editor) {
        val m = mesh
        if (m != null && preview) {
            if (showMask && m.frozen.any { it > 0 }) withTransform({ transform(e.view.matrix) }) {
                val cell = e.view.picture.width / m.columns
                drawImage(m.veil, dstOffset = IntOffset((-cell / 2).roundToInt(), (-cell / 2).roundToInt()), dstSize = IntSize((cell * m.veil.width).roundToInt(), (cell * m.veil.height).roundToInt()), filterQuality = FilterQuality.Low)
            }
            if (showMesh) {
                val across = m.columns + 1
                val high = m.places.size / 2 / across
                fun at(i: Int, j: Int) = ((j * across + i) * 2).let { e.view.toScreen(Offset(m.places[it], m.places[it + 1])) }
                val lines = Path()
                for (j in 0 until high) for (i in 0 until across) at(i, j).let { if (i == 0) lines.moveTo(it.x, it.y) else lines.lineTo(it.x, it.y) }
                for (i in 0 until across) for (j in 0 until high) at(i, j).let { if (j == 0) lines.moveTo(it.x, it.y) else lines.lineTo(it.x, it.y) }
                drawPath(lines, Color(0xB3FFFFFF), style = Stroke(1.dp.toPx()))
            }
        }
        finger?.let {
            drawCircle(Color(0xB3292D37), wide * e.view.scale / 2 + 1.dp.toPx(), it, style = Stroke(1.dp.toPx()))
            drawCircle(Color.White, wide * e.view.scale / 2, it, style = Stroke(2.dp.toPx()))
        }
    }

    // --- panel and bar ---

    @Composable
    private fun Plain(name: String, v: Float, from: Float = 0f, onChange: (Float) -> Unit) = ValueSlider(name, v, from..100f, Modifier.fillMaxWidth(), text = { it.roundToInt().toString() }) { onChange(it.roundToInt().toFloat()) }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        // Held still, the tools that turn or swell go on working.
        LaunchedEffect(finger != null) {
            while (finger != null) {
                delay(33)
                val at = finger ?: break
                if (way !in listOf(Way.Push, Way.Left) && clock.elapsedNow().inWholeMilliseconds > 30) add(at)
            }
        }
        Heading("Brush")
        ValueSlider("Size", wide, 1f..2000f, Modifier.fillMaxWidth(), SIZE_CURVE, ::px) { wide = it.roundToInt().coerceAtLeast(1).toFloat() }
        Plain("Density", density) { density = it }
        Plain("Pressure", pressure, 1f) { pressure = it }
        Plain("Rate", rate) { rate = it }
        if (way == Way.Twirl) Toggle("Turn the other way", back) { back = it }
        Toggle("Pen pressure", pen) { pen = it }
        Heading("Reconstruct")
        ValueSlider("Reconstruct", rest, 0f..100f, Modifier.fillMaxWidth(), onDone = {
            val less = 100 - rest
            rest = 100f
            if (less > 0) act("all", stroke("reconstructAll", amount = less))
        }) { rest = it.roundToInt().toFloat() }
        Acts(2, Act("Restore All", strokes > 0) { act("load", buildJsonObject { put("strokes", JsonArray(emptyList())) }) }, Act("Undo last stroke", strokes > 0) { undo() })
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Mask")
        Acts(3, Act("None") { act("all", stroke("thawAll")) }, Act("Mask All") { act("all", stroke("freezeAll")) }, Act("Invert All") { act("all", stroke("invertFreeze")) })
        Heading("Show")
        fun shown() = act("look", buildJsonObject { put("off", !preview); put("alone", !showBackdrop) })
        Toggle("Show Mesh", showMesh) { showMesh = it; e.run { look() } }
        if (showMesh) Toggle("Wide mesh", coarse) { coarse = it; e.run { look() } }
        Toggle("Show Mask", showMask) { showMask = it; e.run { look() } }
        Toggle("Show Backdrop", showBackdrop) { showBackdrop = it; shown() }
        Toggle("Preview", preview) { preview = it; shown() }
        Heading("Mesh")
        Acts(
            2,
            Act("Load Mesh") {
                e.readText { text -> act("load", buildJsonObject { put("strokes", runCatching { app.brushflow.engine.EngineJson.parseToJsonElement(text).jsonObject["strokes"] }.getOrNull() ?: JsonPrimitive("")) }) }
            },
            Act("Save Mesh", strokes > 0) { e.run { val all = e.engine.command("brushflow.fluid.strokes").toString(); withContext(Dispatchers.Main) { e.writeText("Mesh.json", all) } } },
        )
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        for (w in Way.entries) Choice(w.label, Modifier.weight(1f), on = way == w, side = 2.dp) { way = w }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { Bar(e) }
        TaskButtons(e, this@FluidTask)
    }
}
