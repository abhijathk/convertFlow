package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.outline
import app.brushflow.ui.tap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** What the gradient tool remembers between uses. */
class GradientChoice {
    /** Null follows the colour in use and the one after it. */
    var stops by mutableStateOf<Stops?>(null)
    var style by mutableStateOf("linear")
    var opacity by mutableStateOf(100f)
    var blend by mutableStateOf("Normal")
    var method by mutableStateOf("classic")
    var reverse by mutableStateOf(false)
    var dither by mutableStateOf(true)
    var clear by mutableStateOf(true)

    /** On a layer of its own the gradient can be moved and recoloured later. Else it is painted on the layer in hand. */
    var own by mutableStateOf(true)
    var group by mutableStateOf<Int?>(null)
}

private val Styles = listOf("linear", "radial", "angle", "reflected", "diamond")
private val Methods = listOf("classic", "perceptual", "linear", "smooth")

/** The gradient tool: draw a line for it on the picture, then move its ends and stops, live. */
class GradientTask(private val e: Editor) : Task("Gradient") {
    override val buttons get() = false
    private val g = e.gradient

    /** The gradient layer in hand and its line, in the picture. */
    private var layer by mutableStateOf<Long?>(null)
    private var line by mutableStateOf<Pair<Offset, Offset>?>(null)
    private var groups by mutableStateOf<List<Pair<String, List<Stops>>>>(emptyList())
    private var read = -1L

    /** What the finger holds: 0 and 1 are the ends, a stop is its number + 2, -1 a new line. */
    private var held: Int? = null
    private var from = Offset.Zero
    private var moved = false

    private val stops get() = g.stops ?: Stops(listOf(ColourStop(0f, e.colour), ColourStop(1f, e.colours[(e.colourAt + 1) % e.colours.size])))

    init {
        e.run {
            val all = e.engine.command("gradient.presets.list").jsonObject.getValue("groups").jsonArray.map { it.jsonObject }
            val made = all.map { o -> o.getValue("name").jsonPrimitive.content to o.getValue("presets").jsonArray.map { stopsOf(it.jsonObject) } }.filter { it.second.isNotEmpty() }
            withContext(Dispatchers.Main) { groups = made }
        }
    }

    private fun stopsOf(o: JsonObject): Stops {
        fun colour(s: String) = when (s) {
            "foreground" -> e.colour
            "background" -> e.colours[(e.colourAt + 1) % e.colours.size]
            else -> colourOf(s) ?: Color.Black
        }
        return Stops(
            o.getValue("stops").jsonArray.map { it.jsonArray }.map { (t, c) -> ColourStop(t.jsonPrimitive.float, colour(c.jsonPrimitive.content)) },
            (o["transparency"] as? JsonArray)?.map { it.jsonArray }?.map { (t, v) -> ClearStop(t.jsonPrimitive.float, v.jsonPrimitive.float) }.orEmpty().takeIf { all -> all.any { it.opacity < 100 } }.orEmpty(),
            (o["midpoints"] as? JsonArray)?.map { it.jsonPrimitive.float }.orEmpty(),
        )
    }

    /** Takes over the gradient of the layer in hand, if it has one: after undo, and when another layer is picked. */
    private fun follow() {
        val p = e.picture ?: return
        if (p.revision == read || held != null) return
        read = p.revision
        val l = p.active
        e.run {
            val o = if (l?.kind == "Fill") try { e.engine.command("gradient.fill.get", buildJsonObject { put("layer", l.id) }) as? JsonObject } catch (_: app.brushflow.engine.EngineError) { null } else null
            withContext(Dispatchers.Main) {
                if (held != null) return@withContext
                layer = if (o != null) l?.id else null
                line = o?.let { point(it["from"]) to point(it["to"]) }
                if (o != null && l != null) {
                    g.stops = stopsOf(o)
                    g.style = o["style"]?.jsonPrimitive?.contentOrNull ?: g.style
                    g.method = o["method"]?.jsonPrimitive?.contentOrNull ?: "classic"
                    g.reverse = o["reverse"]?.jsonPrimitive?.booleanOrNull == true
                    g.dither = o["dither"]?.jsonPrimitive?.booleanOrNull == true
                    g.opacity = (l.opacity * 100).roundToInt().toFloat()
                    g.blend = l.blend
                }
            }
        }
    }

    private fun point(j: JsonElement?) = j!!.jsonArray.let { Offset(it[0].jsonPrimitive.float, it[1].jsonPrimitive.float) }

    // --- the engine ---

    private fun JsonObjectBuilder.ends() = line?.let { (a, b) -> put("from", pair(a)); put("to", pair(b)) }
    private fun JsonObjectBuilder.colours(s: Stops = stops) {
        put("stops", JsonArray(s.colours.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.colour.hex))) }))
        val clear = s.clear.ifEmpty { listOf(ClearStop(0f, 100f), ClearStop(1f, 100f)) }
        put("transparency", JsonArray(clear.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.opacity))) }))
    }

    /** Draws the gradient along the new line. Until the finger lifts each place takes back the one before. */
    private fun draw(last: Boolean) {
        val on = layer
        if (on != null && g.own) return set(last) { ends() }
        e.live(if (g.own) "gradient.fill.create" else "paint.gradient", buildJsonObject {
            ends()
            colours()
            put("style", g.style)
            put("reverse", g.reverse)
            put("dither", g.dither)
            put("opacity", g.opacity.coerceAtLeast(1f))
            put("mode", g.blend.lowercase())
            if (!g.own) {
                put("method", g.method)
                put("smoothness", 0)
                put("useTransparency", g.clear)
            }
        }, last)
        if (last && g.own && (g.method != "classic" || stops.mids.isNotEmpty())) e.command("gradient.fill.set") { method() }
    }

    private fun JsonObjectBuilder.method() {
        colours()
        val s = stops
        if (s.mids.isNotEmpty()) put("midpoints", JsonArray(s.mids.map { JsonPrimitive(it) }))
        put("method", g.method)
        put("smoothness", if (g.method == "smooth") 100 else 0)
    }

    /** Changes the gradient layer in hand. Without one the choice is kept for the next line. */
    private fun set(last: Boolean = true, change: JsonObjectBuilder.() -> Unit) {
        val on = layer ?: return
        e.live("gradient.fill.set", buildJsonObject { put("layer", on); change() }, last)
    }

    private fun recolour(s: Stops, last: Boolean) {
        g.stops = s
        set(last) { method() }
    }

    override fun leave() = e.keepLive().let {}
    override fun finish() = leave()
    override fun cancel() = leave()

    // --- the finger ---

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        from = e.view.toPicture(at)
        moved = false
        val (a, b) = line?.takeIf { layer != null && g.own }?.let { (a, b) -> e.view.toScreen(a) to e.view.toScreen(b) } ?: run { held = -1; return true }
        val knobs = listOf(a, b) + stops.colours.map { a + (b - a) * it.at }
        held = knobs.indices.minBy { (knobs[it] - at).getDistance() }.takeIf { (knobs[it] - at).getDistance() <= reach } ?: -1
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        if (!moved && (p - from).getDistance() * e.view.scale < 6) return
        moved = true
        val (a, b) = line ?: (from to p)
        when (val h = held) {
            null -> return
            -1 -> { line = from to p; draw(false) }
            0 -> { line = p to b; draw(false) }
            1 -> { line = a to p; draw(false) }
            else -> {
                val d = b - a
                val all = stops.colours
                val i = h - 2
                val t = ((p - a).let { it.x * d.x + it.y * d.y } / (d.x * d.x + d.y * d.y).coerceAtLeast(1e-6f)).coerceIn(all.getOrNull(i - 1)?.at ?: 0f, all.getOrNull(i + 1)?.at ?: 1f)
                recolour(stops.copy(colours = all.mapIndexed { n, c -> if (n == i) c.copy(at = t) else c }), false)
            }
        }
    }

    override fun up(e: Editor) {
        val h = held
        held = null
        if (!moved) return
        if (h != null && h >= 2) e.keepLive() else draw(true)
        if (!g.own) line = null
    }

    override fun DrawScope.over(e: Editor) {
        val (a, b) = line?.let { (a, b) -> e.view.toScreen(a) to e.view.toScreen(b) } ?: return
        drawLine(Color(0x66292D37), a, b, 4.dp.toPx(), StrokeCap.Round)
        drawLine(Color.White, a, b, 2.dp.toPx(), StrokeCap.Round)
        for (t in (listOf(0f, 1f) + stops.colours.map { it.at }).distinct()) {
            val o = a + (b - a) * t
            drawCircle(Color.White, 8.dp.toPx(), o)
            drawCircle(Color(0xFFFFC53D), 8.dp.toPx(), o, style = Stroke(3.dp.toPx()))
        }
    }

    // --- the panels ---

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        LaunchedEffect(e.picture?.revision) { follow() }
        var open by remember { mutableStateOf(false) }
        if (groups.isNotEmpty()) {
            // The first set and the start of the next until one is picked.
            val all = g.group?.let { groups[it.coerceIn(groups.indices)].second } ?: groups.flatMap { it.second }.take(6)
            val name = g.group?.let { groups[it.coerceIn(groups.indices)].first }
            Row(Modifier.fillMaxWidth().tap("Preset sets") { open = true }, Arrangement.SpaceBetween) {
                Heading("Presets")
                Heading(name ?: "All sets")
            }
            if (open) ChoiceList(groups.map { it.first }, name.orEmpty(), { open = false }) { n -> g.group = groups.indexOfFirst { it.first == n } }
            Grid(all, 3) { s, m ->
                val shape = RoundedCornerShape(14.dp)
                Box(m.height(48.dp).clip(shape).background(Color(0xFF9A9A9A)).background(s.brush()).outline(g.stops?.colours == s.colours, 14.dp).tap("Gradient preset") { recolour(s, true) })
            }
        }
        Heading("Colour stops")
        StopEditor(e, stops, mids = g.own) { recolour(it, false) }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Method")
        Pairs(
            { m -> ChoicePicker("Interpolation", g.method, Methods, m) { g.method = it; set { method() } } },
            { m -> ChoicePicker("Blend mode", g.blend, BlendModes.flatten(), m, { it }) { g.blend = it; layer?.let { l -> e.props(l) { put("blend", it) } } } },
        )
        Toggle("Reverse", g.reverse) { g.reverse = it; set { put("reverse", it) } }
        Toggle("Dither", g.dither) { g.dither = it; set { put("dither", it) } }
        Toggle("On its own layer", g.own) { g.own = it; if (!it) line = null else read = -1; if (it) follow() }
        if (!g.own) Toggle("Transparency", g.clear) { g.clear = it }
        if (layer != null) Choice("New gradient", Modifier.fillMaxWidth()) { layer = null; line = null; g.stops = null; e.say("Draw a line on the picture") }
    }

    @Composable
    private fun Styles(part: Modifier) {
        for (s in Styles) Choice(words(s), part, on = g.style == s, side = 13.dp) { g.style = s; set { put("style", s) } }
    }

    @Composable
    private fun Solid(m: Modifier) = ValueSlider("Opacity", g.opacity, 0f..100f, m, onDone = { layer?.let { l -> e.props(l) { put("opacity", g.opacity / 100) } } }) { g.opacity = it.roundToInt().toFloat() }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        LaunchedEffect(e.picture?.revision) { follow() }
        Styles(Modifier)
        Solid(Modifier.weight(1f))
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Solid(Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { Styles(Modifier.weight(1f)) }
    }

    private fun pair(o: Offset) = JsonArray(listOf(JsonPrimitive(o.x), JsonPrimitive(o.y)))
}
