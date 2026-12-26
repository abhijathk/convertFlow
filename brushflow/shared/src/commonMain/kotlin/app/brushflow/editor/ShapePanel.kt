package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Picker
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

private val Drawn = listOf(Tool.Rectangle, Tool.Ellipse, Tool.Triangle, Tool.Polygon, Tool.Star, Tool.Line, Tool.CustomShape, Tool.Pen, Tool.FreeformPen)

@Composable
internal fun ColumnScope.ShapeSide(t: ShapeTask) {
    val e = t.e
    val c = t.c
    LaunchedEffect(t, e.picture?.revision, c.path, c.saved) { t.follow() }
    Heading("Draw")
    Grid(Drawn, 3) { tool, m -> Choice(tool.label, m, on = e.tool == tool) { e.pick(tool) } }
    if (e.tool == Tool.CustomShape) Presets(t)
    Heading("Hold to snap")
    Grid(KeepAs.entries, 3) { k, m -> Choice(k.name, m, on = c.keepAs == k, new = true) { c.keepAs = k } }
    Heading("Look")
    Pairs(
        { m -> FillField(e, "Fill", c.fill ?: JsonPrimitive(e.colour.hex), m) { f -> t.fill(f) } },
        { m -> FillField(e, "Stroke", c.stroke?.let { it["color"] ?: it["fill"] } ?: JsonNull, m) { f -> if (f == JsonNull) t.noStroke() else t.stroke { put("color", f) } } },
        { m -> SliderPicker("Width", c.width, 0f..200f, m, 2.5f, ::px) { t.width(round(it)) } },
        { m -> SliderPicker("Corners", c.corner, 0f..500f, m, 2.5f, ::px) { t.corner(round(it)) } },
    )
}

@Composable
internal fun ColumnScope.ShapeMore(t: ShapeTask) {
    val e = t.e
    val c = t.c
    var asking by remember { mutableStateOf("") }
    Heading("Combine Shapes")
    val combine = listOf<Pair<String, () -> Unit>>(
        "Unite Shapes" to { e.menu("layer.combineShapes.unite") },
        "Subtract Front Shape" to { e.menu("layer.combineShapes.subtractFrontShape") },
        "Intersect Shape Areas" to { e.menu("layer.combineShapes.intersectShapeAreas") },
        "Exclude Overlapping Shapes" to { e.menu("layer.combineShapes.excludeOverlappingShapes") },
        "Merge Shape Components" to { e.menu("layer.combineShapes.mergeShapeComponents") },
        "Round Corners" to { asking = "round" },
        "Define Custom Shape" to { asking = "define" },
    )
    Grid(combine, 2) { (name, act), m -> Choice(name, m, onTap = act) }
    Heading("Path")
    val path = listOf<Triple<String, Boolean, () -> Unit>>(
        Triple("Path Selection", e.tool == Tool.PathSelection) { e.pick(Tool.PathSelection) },
        Triple("Direct Selection", e.tool == Tool.DirectSelection) { e.pick(Tool.DirectSelection) },
        Triple("Make selection", false) { t.select() },
        Triple("Stroke path", false) { t.strokePath() },
        Triple("Fill path", false) { t.fillPath() },
        Triple("Paths to Illustrator", false) { e.menu("file.export.pathsToIllustrator") },
    )
    Grid(path, 2) { (name, on, act), m -> Choice(name, m, on = on, onTap = act) }
    Heading("New shapes")
    Grid(Makes.entries, 3) { k, m -> Choice(k.label, m, on = c.makes == k) { c.makes = k } }
    ChoicePicker("Next one", c.joins.name, Joins.entries.map { it.name }, Modifier.fillMaxWidth(), { Joins.valueOf(it).label }) { c.joins = Joins.valueOf(it) }
    when (e.tool) {
        Tool.Polygon, Tool.Star -> {
            val n = if (e.tool == Tool.Star) c.points else c.sides
            ValueSlider(if (e.tool == Tool.Star) "Points" else "Sides", n.toFloat(), 3f..100f, curve = 2.5f, text = { it.roundToInt().toString() }) { t.sides(it.roundToInt()) }
            if (e.tool == Tool.Star) ValueSlider("Inner points", c.ratio * 100, 1f..100f) { t.ratio(it.roundToInt() / 100f) }
        }
        Tool.Line -> {
            Toggle("Arrow at the start", c.arrowStart) { c.arrowStart = it }
            Toggle("Arrow at the end", c.arrowEnd) { c.arrowEnd = it }
        }
        else -> Unit
    }
    val s = c.stroke
    if (s != null) {
        Heading("Stroke")
        fun word(key: String, other: String) = s.word(key).ifEmpty { other }
        fun pick(key: String, v: String) = t.stroke(true) { put(key, v) }
        Pairs(
            { m -> ChoicePicker("Position", word("align", "center"), listOf("inside", "center", "outside"), m) { pick("align", it) } },
            { m -> ChoicePicker("Ends", word("cap", "butt"), listOf("butt", "round", "square"), m) { pick("cap", it) } },
            { m -> ChoicePicker("Joints", word("join", "miter"), listOf("miter", "round", "bevel"), m) { pick("join", it) } },
            { m ->
                val dashes = (s["dashes"] as? JsonArray)?.size ?: 0
                val name = when (dashes) { 0 -> "Solid"; 2 -> if (s.at("dashes")!!.jsonArray[0] == JsonPrimitive(0) || s.at("dashes")!!.jsonArray[0] == JsonPrimitive(0.0)) "Dotted" else "Dashed"; else -> "Mixed" }
                ChoicePicker("Dashes", name, listOf("Solid", "Dashed", "Dotted", "Mixed"), m, { it }) { v ->
                    t.stroke(true) {
                        put("dashes", JsonArray(when (v) { "Dashed" -> listOf(4, 2); "Dotted" -> listOf(0, 2); "Mixed" -> listOf(4, 2, 0, 2); else -> emptyList() }.map(::JsonPrimitive)))
                        if (v == "Dotted" || v == "Mixed") put("cap", "round")
                    }
                }
            },
        )
        ValueSlider("Stroke opacity", s.number("opacity", 100f), 0f..100f) { v -> t.stroke { put("opacity", v.roundToInt()) } }
    }
    when (asking) {
        "round" -> Window("Round Corners", { asking = "" }) {
            var radius by remember { mutableStateOf(20f) }
            ValueSlider("Radius", radius, 1f..1000f, curve = 3f, text = ::px) { radius = it.roundToInt().toFloat() }
            WindowButtons("Round", { asking = "" }) { e.command("shape.roundCorners") { put("radius", radius) } }
        }
        "define" -> NameWindow("Define Custom Shape", "The path in hand becomes a shape you can draw again.", "My shape", { asking = "" }) { t.define(it) }
    }
}

private fun round(v: Float) = if (v < 10) number(v) else v.roundToInt().toFloat()

/** The bar for the tool in hand. */
@Composable
private fun RowScope.Tools(t: ShapeTask, wide: Boolean) {
    val e = t.e
    val c = t.c
    @Composable
    fun tool(k: Tool, name: String = k.label) = Choice(name, on = e.tool == k, side = 12.dp) { e.pick(k) }
    when (e.tool) {
        Tool.Pen, Tool.CurvaturePen, Tool.FreeformPen, Tool.AddAnchorPoint, Tool.DeleteAnchorPoint, Tool.ConvertPoint -> {
            tool(if (e.tool == Tool.FreeformPen) Tool.FreeformPen else Tool.Pen)
            tool(Tool.CurvaturePen)
            tool(Tool.AddAnchorPoint, "Add Point")
            if (e.tool == Tool.DeleteAnchorPoint) tool(Tool.DeleteAnchorPoint, "Delete Point") else tool(Tool.ConvertPoint)
        }
        Tool.PathSelection, Tool.DirectSelection -> {
            tool(Tool.PathSelection)
            tool(Tool.DirectSelection)
            Choice("Stroke path", side = 12.dp) { t.strokePath() }
            Choice("Fill path", side = 12.dp) { t.fillPath() }
            Choice("Make selection", side = 12.dp) { t.select() }
            if (wide) Box(Modifier.weight(1f))
        }
        else -> {
            if (e.tool != Tool.Line) Choice("Keep even", on = c.even, side = 12.dp) { c.even = !c.even }
            if (e.tool != Tool.Line) Choice("From the middle", on = c.centred, side = 12.dp) { c.centred = !c.centred }
        }
    }
}

@Composable
private fun Thick(t: ShapeTask, m: Modifier) = ValueSlider("Width", t.c.width, 0f..200f, m, 2.5f, ::px) { t.width(round(it)) }

@Composable
internal fun RowScope.ShapeBar(t: ShapeTask) {
    LaunchedEffect(t, t.e.picture?.revision, t.c.path, t.c.saved) { t.follow() }
    Tools(t, true)
    if (t.e.tool != Tool.PathSelection && t.e.tool != Tool.DirectSelection) Thick(t, Modifier.weight(1f))
    Choice("Done", side = 13.dp) { t.ready() }
}

@Composable
internal fun ColumnScope.ShapeUnder(t: ShapeTask) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
    LaunchedEffect(t, t.e.picture?.revision, t.c.path, t.c.saved) { t.follow() }
    Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) { Tools(t, false) }
    if (t.e.tool.reach != Reach.Own) Thick(t, Modifier.width(220.dp))
    Choice("Done", side = 13.dp) { t.ready() }
}

/** The library of custom shapes. */
@Composable
private fun Presets(t: ShapeTask) {
    val e = t.e
    val p = LocalPalette.current
    LaunchedEffect(Unit) { e.readShapes() }
    var group by remember { mutableStateOf("") }
    if (e.shapes.isEmpty()) return
    val now = e.shapes.firstOrNull { it.first == group } ?: e.shapes[0]
    ChoicePicker("Shapes", now.first, e.shapes.map { it.first }, Modifier.fillMaxWidth(), { it }) { group = it }
    Grid(now.second, 4) { (name, _), m ->
        val on = t.c.preset == name
        Canvas(m.height(58.dp).clip(RoundedCornerShape(14.dp)).background(if (on) p.accent else p.control).tap(name) { t.c.preset = name }.padding(10.dp)) {
            drawPath(e.presetOutline(name, Rect(Offset.Zero, Size(size.width, size.height)), true).drawn(), if (on) p.onAccent else p.text)
        }
    }
}

/** A value that opens its slider. */
@Composable
internal fun SliderPicker(name: String, value: Float, range: ClosedFloatingPointRange<Float>, modifier: Modifier, curve: Float = 1f, text: (Float) -> String, onChange: (Float) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        Picker(name, text(value), Modifier.fillMaxWidth()) { open = true }
        if (open) Floating({ open = false }) {
            Column(Modifier.width(276.dp), Arrangement.spacedBy(8.dp)) {
                ValueSlider(name, value, range, curve = curve, text = text, onChange = onChange)
                NumberField(name, value, Modifier.fillMaxWidth(), "px") { onChange(it.coerceIn(range)) }
            }
        }
    }
}

/** What a shape is filled or lined with: nothing, a colour, the gradient of the gradient tool or a pattern. */
@Composable
internal fun FillField(e: Editor, name: String, now: JsonElement, modifier: Modifier, onChange: (JsonElement) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var patterns by remember { mutableStateOf<List<String>>(emptyList()) }
    LaunchedEffect(open) {
        if (open) e.run {
            val all = e.engine.command("pattern.list").jsonArray.map { it.jsonObject.word("name") }
            withContext(Dispatchers.Main) { patterns = all }
        }
    }
    val colour = (now as? JsonPrimitive)?.contentOrNull?.let(::colourOf)
    val kind = when {
        now == JsonNull -> "None"
        now is JsonObject && "gradient" in now -> "Gradient"
        now is JsonObject && "pattern" in now -> "Pattern"
        else -> "Colour"
    }
    Box(modifier) {
        Picker(name, if (kind == "Colour") colour?.let(::nameOf) ?: "Colour" else kind, Modifier.fillMaxWidth()) { open = true }
        if (open) Floating({ open = false }) {
            Column(Modifier.width(280.dp).heightIn(max = 560.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
                val kinds = listOf("None", "Colour", "Gradient", "Pattern")
                Grid(kinds, 4, 4.dp) { k, m ->
                    Choice(k, m, on = k == kind, size = 13, side = 2.dp, enabled = k != "Pattern" || patterns.isNotEmpty()) {
                        onChange(when (k) {
                            "None" -> JsonNull
                            "Colour" -> JsonPrimitive(e.colour.hex)
                            "Gradient" -> buildJsonObject {
                                putJsonObject("gradient") {
                                    val s = e.gradient.stops ?: Stops(listOf(ColourStop(0f, e.colour), ColourStop(1f, e.colours[(e.colourAt + 1) % e.colours.size])))
                                    put("stops", JsonArray(s.colours.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.colour.hex))) }))
                                    put("angle", 90)
                                    put("style", e.gradient.style)
                                }
                            }
                            else -> buildJsonObject { put("pattern", patterns.first()) }
                        })
                    }
                }
                when (kind) {
                    "Colour" -> {
                        var hsb by remember { mutableStateOf((colour ?: Color.Black).hsb()) }
                        fun pick(v: Hsb) { hsb = v; onChange(JsonPrimitive(v.colour.hex)) }
                        Wheel(hsb, ::pick)
                        Field(hsb.colour.hex.uppercase(), "Colour code", Modifier.fillMaxWidth()) { v -> colourOf(v.trim())?.let { pick(it.hsb(hsb)) } }
                        ColourCells((e.colours + e.palette + listOf(Color.Black, Color.White)).distinct()) { pick(it.hsb(hsb)) }
                    }
                    "Gradient" -> {
                        val g = (now as JsonObject)["gradient"]!!.jsonObject
                        val stops = Stops((g["stops"] as? JsonArray)?.map { it.jsonArray }?.map { (at, v) -> ColourStop((at as JsonPrimitive).content.toFloat(), stopColour(v)) }.orEmpty())
                        fun put(change: Map<String, JsonElement>) = onChange(buildJsonObject { put("gradient", JsonObject(g + change)) })
                        if (stops.colours.size > 1) StopEditor(e, stops) { s -> put(mapOf("stops" to JsonArray(s.colours.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.colour.hex))) }))) }
                        ValueSlider("Angle", g.number("angle"), -180f..180f, text = degrees) { put(mapOf("angle" to JsonPrimitive(it.roundToInt()))) }
                        ChoicePicker("Style", g.word("style").ifEmpty { "linear" }, listOf("linear", "radial", "angle", "reflected", "diamond"), Modifier.fillMaxWidth()) { put(mapOf("style" to JsonPrimitive(it))) }
                    }
                    "Pattern" -> for (n in patterns) Choice(n, Modifier.fillMaxWidth(), on = (now as JsonObject).word("pattern") == n) { onChange(buildJsonObject { put("pattern", n) }) }
                }
            }
        }
    }
}

private fun stopColour(j: JsonElement): Color = when (j) {
    is JsonPrimitive -> colourOf(j.content) ?: Color.Black
    is JsonArray -> Color((j[0] as JsonPrimitive).content.toFloat().coerceIn(0f, 1f), (j[1] as JsonPrimitive).content.toFloat().coerceIn(0f, 1f), (j[2] as JsonPrimitive).content.toFloat().coerceIn(0f, 1f))
    else -> Color.Black
}
