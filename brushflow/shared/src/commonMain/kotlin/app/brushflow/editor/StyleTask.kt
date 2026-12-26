package app.brushflow.editor

import androidx.compose.foundation.background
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Picker
import app.brushflow.ui.Strong
import app.brushflow.ui.Switch
import app.brushflow.ui.Tabs
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.float
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import kotlin.math.roundToInt

/** The effects a layer can have, in the design's order. A layer can hold several of those with [many]. */
enum class Fx(val id: String, val label: String, val many: Boolean = false) {
    DropShadow("dropShadow", "Drop Shadow", true),
    Bevel("bevelEmboss", "Bevel & Emboss"),
    Stroke("stroke", "Stroke", true),
    InnerShadow("innerShadow", "Inner Shadow", true),
    InnerGlow("innerGlow", "Inner Glow"),
    OuterGlow("outerGlow", "Outer Glow"),
    Satin("satin", "Satin"),
    Colour("colorOverlay", "Colour Overlay", true),
    Gradient("gradientOverlay", "Gradient Overlay", true),
    Pattern("patternOverlay", "Pattern Overlay"),
}

/** One effect: what the engine has, and what was changed since. */
private data class Effect(val kind: Fx, val on: Boolean, val values: JsonObject, val changed: JsonObject = Empty, val fx: JsonElement? = null) {
    operator fun get(name: String) = changed[name] ?: values[name]

    fun with(vararg all: Pair<String, JsonElement>) = copy(on = true, changed = JsonObject(changed + all))

    /** What the engine gets: a known effect with its changes, a new one with everything. */
    fun entry() = buildJsonObject {
        put("kind", kind.id)
        put("params", JsonObject((if (fx == null) values + changed else changed) + ("enabled" to JsonPrimitive(on))))
        fx?.let { put("fx", it) }
    }
}

private val Empty = JsonObject(emptyMap())
private val Contours = listOf(
    "Linear", "Cone", "Cone - Inverted", "Cove - Deep", "Cove - Shallow", "Gaussian", "Half Round", "Ring", "Ring - Double",
    "Rolling Slope - Descending", "Rounded Steps", "Sawtooth 1",
)
private val Methods = listOf("classic", "perceptual", "linear", "smooth")

/** The styles of the layer in hand, live on the picture. */
class StyleTask(private val e: Editor, private val open: Fx? = null, options: Boolean = false) : Task("Layer Style") {
    override val title get() = if (blending) "Blending Options" else rows.getOrNull(at)?.kind?.label ?: missing?.label ?: "Layer Style"
    override val done get() = "Done"
    override val hasLeft get() = true

    private var layer = 0L
    private var rows by mutableStateOf<List<Effect>>(emptyList())
    private var at by mutableStateOf(-1)

    /** An effect that was looked at but isn't on the layer. */
    private var missing by mutableStateOf<Fx?>(null)
    private var blending by mutableStateOf(options)
    private var blend by mutableStateOf(Empty)
    private var blendChanged = false
    private var light by mutableStateOf(120f to 30f)
    private var lightChanged = false
    private var scale by mutableStateOf(100f)
    private var defaults by mutableStateOf<Map<Fx, JsonObject>>(emptyMap())
    private var contours by mutableStateOf<Map<String, JsonElement>>(emptyMap())
    private var patterns by mutableStateOf<List<Pair<String, String>>>(emptyList())
    private var shown = false

    init {
        read(first = true)
    }

    /** Reads the layer's style as it is now. */
    private fun read(first: Boolean = false) = e.run {
        if (first) {
            val d = Fx.entries.associateWith { k -> e.engine.command("layer.layerStyle.defaultFor", one("kind", k.id)).jsonObject.getValue("params").jsonObject.minus(listOf("from", "to")).let(::JsonObject) }
            val c = e.engine.command("layer.layerStyle.contours.list").jsonObject["contours"]?.jsonArray?.map { it.jsonObject }.orEmpty()
            val p = e.engine.command("pattern.list").jsonArray.map { it.jsonObject }
            withContext(Dispatchers.Main) {
                defaults = d
                contours = c.associate { it.getValue("name").jsonPrimitive.content to it.getValue("contour") }
                patterns = p.map { it.getValue("id").jsonPrimitive.content to it.getValue("name").jsonPrimitive.content }
            }
        }
        val s = e.engine.command("brushflow.style") as? JsonObject ?: return@run
        withContext(Dispatchers.Main) {
            layer = s.getValue("layer").jsonPrimitive.long
            rows = s.getValue("effects").jsonArray.map { it.jsonObject }.mapNotNull { o ->
                val kind = Fx.entries.firstOrNull { it.id == o.getValue("kind").jsonPrimitive.content } ?: return@mapNotNull null
                Effect(kind, o.getValue("on").jsonPrimitive.booleanOrNull == true, o.getValue("values").jsonObject, fx = o.getValue("fx"))
            }.sortedBy { it.kind }
            blend = s.getValue("blending").jsonObject
            light = s.getValue("light").jsonObject.let { it.getValue("angle").jsonPrimitive.float to it.getValue("altitude").jsonPrimitive.float }
            at = if (rows.isEmpty()) -1 else 0
            missing = if (rows.isEmpty()) Fx.DropShadow else null
            if (first && open != null) show(open, add = true)
        }
    }

    private fun send(last: Boolean = false) {
        shown = true
        e.live("brushflow.setStyle", buildJsonObject {
            put("layer", layer)
            putJsonArray("effects") { rows.forEach { add(it.entry()) } }
            put("scale", scale.roundToInt())
            if (blendChanged) put("blendingOptions", JsonObject(blend - "channelNames"))
            if (lightChanged) putJsonObject("globalLight") { put("angle", light.first); put("altitude", light.second) }
        }, last)
    }

    private fun fresh(kind: Fx) = Effect(kind, true, defaults[kind] ?: Empty)

    /** Shows the settings of [kind], with [add] also when the layer doesn't have it yet. */
    private fun show(kind: Fx, add: Boolean) {
        blending = false
        val i = rows.indexOfFirst { it.kind == kind }
        missing = null
        when {
            i >= 0 -> at = i
            add -> insert(kind)
            else -> { at = -1; missing = kind }
        }
    }

    private fun insert(kind: Fx) {
        val r = fresh(kind)
        rows = (rows + r).sortedBy { it.kind }
        at = rows.indexOfLast { it.kind == kind }
        missing = null
        blending = false
        send()
    }

    private fun change(vararg all: Pair<String, JsonElement>) {
        val i = at
        rows = rows.mapIndexed { n, r -> if (n == i) r.with(*all) else r }
        send()
    }

    private fun change(name: String, v: Float) = change(name to JsonPrimitive(if (v % 1 == 0f) v.toInt() else (v * 100).roundToInt() / 100f))
    private fun change(name: String, v: String) = change(name to JsonPrimitive(v))
    private fun change(name: String, v: Boolean) = change(name to JsonPrimitive(v))

    override fun finish() {
        if (shown) e.keepLive()
    }

    override fun cancel() {
        if (shown) e.dropLive()
    }

    /** Keeps the style, then runs a command on it. */
    private fun then(id: String) {
        e.finishTask()
        e.command(id, Empty)
    }

    // --- the list of effects ---

    @Composable
    override fun ColumnScope.Left(e: Editor) {
        val p = LocalPalette.current
        val upright = LocalUpright.current
        Box(Modifier.height(34.dp).padding(start = 8.dp), Alignment.CenterStart) { Label("Layer Style", size = 17, weight = Strong) }
        @Composable
        fun Effects() {
            for (k in Fx.entries) {
                val mine = rows.withIndex().filter { it.value.kind == k }
                if (mine.isEmpty()) EffectRow(k.label, missing == k && !blending, false, { insert(k) }) { show(k, false) }
                for ((n, r) in mine.withIndex()) EffectRow(
                    if (mine.size > 1) "${k.label} ${n + 1}" else k.label, r.index == at && !blending, r.value.on,
                    { rows = rows.mapIndexed { i, x -> if (i == r.index) x.copy(on = !x.on) else x }; at = r.index; blending = false; send() },
                ) { at = r.index; missing = null; blending = false }
            }
        }
        if (upright) Effects() else Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(2.dp)) { Effects() }
        Choice("Blending Options", Modifier.fillMaxWidth(), on = blending, ground = p.control) { blending = true }
    }

    @Composable
    private fun EffectRow(name: String, here: Boolean, on: Boolean, onSwitch: () -> Unit, onTap: () -> Unit) {
        val p = LocalPalette.current
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (here) p.selectedRow else Color.Transparent),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.weight(1f).height(48.dp).tap(name, onTap = onTap).padding(start = 10.dp), Alignment.CenterStart) { Label(name, weight = FontWeight.SemiBold) }
            Box(Modifier.width(66.dp).height(48.dp).tap("Switch $name", onTap = onSwitch).padding(horizontal = 4.dp), Alignment.CenterEnd) { Switch(on) }
        }
    }

    // --- the settings of one effect ---

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        if (blending) return Blend()
        val r = rows.getOrNull(at)
        if (r == null) {
            Label("This effect is off. Switch it on to see it on the picture.", colour = LocalPalette.current.secondary, lines = 3)
            missing?.let { k -> Choice("Switch it on", Modifier.fillMaxWidth()) { insert(k) } }
            return Foot()
        }
        when (r.kind) {
            Fx.DropShadow, Fx.InnerShadow -> {
                Pairs({ Mode(r, m = it) }, { Colour(r, "color", "Colour", it) })
                Percent(r, "opacity")
                Angle(r)
                Slide(r, "distance", 0f..30000f, " px", 5f)
                Percent(r, if (r.kind == Fx.DropShadow) "spread" else "choke")
                Slide(r, "size", 0f..250f, " px", 2f)
                Percent(r, "noise")
                Pairs({ Contour(r, "contour", "Contour", it) }, { Quality(r, "antiAlias", it) })
                On(r, "useGlobalLight", "Use Global Light")
                if (r.kind == Fx.DropShadow) On(r, "knocksOut", "Layer knocks out shadow")
            }
            Fx.InnerGlow, Fx.OuterGlow -> {
                val gradient = r["stops"] != null
                Tabs(listOf("Colour", "Gradient"), if (gradient) "Gradient" else "Colour", Modifier.fillMaxWidth()) { t ->
                    if (t == "Gradient" && !gradient) change("stops" to stopsJson(listOf(ColourStop(0f, colour(r, "color")), ColourStop(1f, Color.White))), "opacityStops" to clearJson(listOf(ClearStop(0f, 100f), ClearStop(1f, 0f))))
                    if (t == "Colour" && gradient) plain(r)
                }
                if (gradient) StopEditor(e, stops(r)) { put(it) }
                Pairs({ Mode(r, m = it) }, { if (gradient) Pick(r, "technique", "Technique", listOf("softer", "precise"), it) else Colour(r, "color", "Colour", it) })
                if (!gradient) Pairs({ Pick(r, "technique", "Technique", listOf("softer", "precise"), it) }, { if (r.kind == Fx.InnerGlow) Pick(r, "source", "Source", listOf("edge", "center"), it) else Box(it) })
                else if (r.kind == Fx.InnerGlow) Pick(r, "source", "Source", listOf("edge", "center"), Modifier.fillMaxWidth())
                Percent(r, "opacity")
                Percent(r, if (r.kind == Fx.OuterGlow) "spread" else "choke")
                Slide(r, "size", 0f..250f, " px", 2f)
                Percent(r, "noise")
                Slide(r, "range", 1f..100f, "%")
                if (gradient) Percent(r, "jitter")
                Pairs({ Contour(r, "contour", "Contour", it) }, { Quality(r, "antiAlias", it) })
            }
            Fx.Stroke -> {
                Slide(r, "size", 1f..250f, " px", 2f)
                Pairs({ Pick(r, "position", "Position", listOf("outside", "inside", "center"), it) }, { Mode(r, m = it) })
                Percent(r, "opacity")
                val fill = r["fillType"].text ?: "color"
                Tabs(listOf("color", "gradient", "pattern"), fill, Modifier.fillMaxWidth(), ::words) { t ->
                    when (t) {
                        fill -> Unit
                        "gradient" -> change("fillType" to JsonPrimitive(t), "stops" to (r["stops"] ?: stopsJson(Plain.colours)))
                        "pattern" -> patterns.firstOrNull()?.let { change("fillType" to JsonPrimitive(t), "pattern" to (r["pattern"] ?: JsonPrimitive(it.first))) } ?: e.say("There are no patterns yet")
                        else -> change("fillType", t)
                    }
                }
                when (fill) {
                    "color" -> Colour(r, "color", "Colour", Modifier.fillMaxWidth())
                    "gradient" -> Gradient(r, listOf("linear", "radial", "angle", "reflected", "diamond", "shapeburst"))
                    else -> {
                        Pattern(r, "pattern", Modifier.fillMaxWidth())
                        Slide(r, "patternScale", 1f..1000f, "%", 3.3f, "Scale")
                        On(r, "link", "Link with layer")
                    }
                }
                On(r, "overprint", "Overprint")
            }
            Fx.Colour -> {
                Pairs({ Mode(r, m = it) }, { Colour(r, "color", "Colour", it) })
                Percent(r, "opacity")
            }
            Fx.Gradient -> {
                Mode(r, m = Modifier.fillMaxWidth())
                Percent(r, "opacity")
                Gradient(r, listOf("linear", "radial", "angle", "reflected", "diamond"))
            }
            Fx.Pattern -> {
                Pairs({ Mode(r, m = it) }, { Pattern(r, "pattern", it) })
                Percent(r, "opacity")
                Turn(r, "angle")
                Slide(r, "scale", 1f..1000f, "%", 3.3f)
                On(r, "link", "Link with layer")
            }
            Fx.Satin -> {
                Pairs({ Mode(r, m = it) }, { Colour(r, "color", "Colour", it) })
                Percent(r, "opacity")
                Turn(r, "angle")
                Slide(r, "distance", 1f..250f, " px", 2f)
                Slide(r, "size", 0f..250f, " px", 2f)
                Pairs({ Contour(r, "contour", "Contour", it) }, { Quality(r, "antiAlias", it) })
                On(r, "invert", "Invert")
            }
            Fx.Bevel -> Bevel(r)
        }
        Foot()
    }

    @Composable
    private fun Bevel(r: Effect) {
        Pairs(
            { Pick(r, "style", "Style", listOf("inner", "outer", "emboss", "pillow", "stroke"), it) },
            { Pick(r, "technique", "Technique", listOf("smooth", "chiselHard", "chiselSoft"), it) },
            { Pick(r, "direction", "Direction", listOf("up", "down"), it) },
            { Contour(r, "glossContour", "Gloss contour", it) },
        )
        Slide(r, "depth", 1f..1000f, "%", 3.3f)
        Slide(r, "size", 0f..250f, " px", 2f)
        Slide(r, "soften", 0f..16f, " px")
        Angle(r)
        ValueSlider("Altitude", if (r["useGlobalLight"].on) light.second else r["altitude"].number(30f), 0f..90f, text = { "${it.roundToInt()}°" }) { v ->
            if (r["useGlobalLight"].on) shine(light.first, v.roundToInt().toFloat()) else change("altitude", v.roundToInt().toFloat())
        }
        On(r, "useGlobalLight", "Use Global Light")
        On(r, "glossAntiAlias", "Smooth gloss contour")
        Heading("Highlight")
        Pairs({ Mode(r, "highlightBlend", it) }, { Colour(r, "highlightColor", "Colour", it) })
        Slide(r, "highlightOpacity", 0f..100f, "%", label = "Opacity")
        Heading("Shadow")
        Pairs({ Mode(r, "shadowBlend", it) }, { Colour(r, "shadowColor", "Colour", it) })
        Slide(r, "shadowOpacity", 0f..100f, "%", label = "Opacity")
        On(r, "contour", "Contour")
        if (r["contour"].on) {
            Pairs({ Contour(r, "contourName", "Contour", it) }, { Quality(r, "contourAntiAlias", it) })
            Slide(r, "contourRange", 1f..100f, "%", label = "Range")
        }
        val texture = r["texture"].text.orEmpty()
        Toggle("Texture", texture.isNotEmpty()) { on ->
            if (on) patterns.firstOrNull()?.let { change("texture", it.first) } ?: e.say("There are no patterns yet") else change("texture", "")
        }
        if (texture.isNotEmpty()) {
            // The engine makes a texture anew from what it is given, so its settings always go together.
            fun put(name: String, v: JsonElement) = change(*(listOf("texture", "textureScale", "textureDepth", "textureInvert", "textureLink").mapNotNull { n -> r[n]?.let { n to it } } + (name to v)).toMap().toList().toTypedArray())
            Pattern(r, "texture", Modifier.fillMaxWidth()) { put("texture", it) }
            ValueSlider("Scale", r["textureScale"].number(100f), 1f..1000f, curve = 3.3f) { put("textureScale", JsonPrimitive(it.roundToInt())) }
            ValueSlider("Depth", r["textureDepth"].number(100f), -1000f..1000f) { put("textureDepth", JsonPrimitive(it.roundToInt())) }
            Toggle("Invert", r["textureInvert"].on) { put("textureInvert", JsonPrimitive(it)) }
            Toggle("Link with layer", r["textureLink"]?.on ?: true) { put("textureLink", JsonPrimitive(it)) }
        }
    }

    @Composable
    private fun Gradient(r: Effect, styles: List<String>) {
        StopEditor(e, stops(r)) { put(it) }
        Pairs(
            { Pick(r, "style", "Style", styles, it) },
            { m -> ChoicePicker("Interpolation", r["method"].text ?: "classic", Methods, m, { if (it == "custom") "As it is" else words(it) }) { change("method", it) } },
        )
        Turn(r, "angle")
        Slide(r, "scale", 10f..150f, "%")
        On(r, "reverse", "Reverse")
        On(r, "dither", "Dither")
    }

    /** What belongs to every effect and to the style as a whole. */
    @Composable
    private fun ColumnScope.Foot() {
        val r = rows.getOrNull(at)
        var lit by remember { mutableStateOf(false) }
        if (r != null) Pairs(
            { m -> if (r.kind.many) Choice("Add another", m, enabled = rows.count { it.kind == r.kind } < 10) { insert(r.kind) } else Choice("Reset", m) { reset(r) } },
            { m ->
                Choice("Delete effect", m) {
                    rows = rows.filterIndexed { n, _ -> n != at }
                    missing = r.kind
                    at = -1
                    send()
                }
            },
            { m -> if (r.kind.many) Choice("Reset", m) { reset(r) } else Box(m) },
            { m -> Choice("Make default", m) { e.command("layer.layerStyle.makeDefault") { put("kind", r.kind.id); put("params", JsonObject(r.values + r.changed - "patternName" - "textureName")) }; defaults = defaults + (r.kind to JsonObject(r.values + r.changed)); e.say("New ones start like this") } },
        )
        Heading("Style")
        Box {
            Pairs(
                { m -> Choice("Clear Layer Style", m) { rows = emptyList(); at = -1; missing = r?.kind ?: missing; send() } },
                { m -> Choice("Global Light", m) { lit = true } },
                { m -> Choice("Create Layer", m, enabled = rows.isNotEmpty()) { then("layer.layerStyle.createLayer") } },
                { m -> Choice("Hide All Effects", m) { then("layer.layerStyle.hideAllEffects") } },
            )
            if (lit) Floating({ lit = false }) {
                ValueSlider("Angle", light.first.mod(360f), 0f..360f, Modifier.width(276.dp), text = { "${it.roundToInt()}°" }) { shine(it.roundToInt().toFloat(), light.second) }
                ValueSlider("Altitude", light.second, 0f..90f, Modifier.width(276.dp), text = { "${it.roundToInt()}°" }) { shine(light.first, it.roundToInt().toFloat()) }
            }
        }
    }

    private fun reset(r: Effect) {
        val i = at
        rows = rows.mapIndexed { n, x -> if (n == i) fresh(r.kind) else x }
        send()
    }

    private fun shine(angle: Float, altitude: Float) {
        light = angle to altitude
        lightChanged = true
        send()
    }

    // --- one setting each ---

    @Composable
    private fun Slide(r: Effect, name: String, range: ClosedFloatingPointRange<Float>, unit: String, curve: Float = 1f, label: String = words(name)) =
        ValueSlider(label, r[name].number(range.start.coerceAtLeast(0f)), range, curve = curve, text = { "${it.roundToInt()}$unit" }) { change(name, it.roundToInt().toFloat()) }

    @Composable
    private fun Percent(r: Effect, name: String) = Slide(r, name, 0f..100f, "%")

    @Composable
    private fun Turn(r: Effect, name: String) = ValueSlider(words(name), r[name].number(0f).mod(360f), 0f..360f, text = { "${it.roundToInt()}°" }) { change(name, it.roundToInt().toFloat()) }

    /** Where the light comes from: the shared light's angle while the effect uses it. */
    @Composable
    private fun Angle(r: Effect) {
        val shared = r["useGlobalLight"].on
        ValueSlider("Angle", (if (shared) light.first else r["angle"].number(120f)).mod(360f), 0f..360f, text = { "${it.roundToInt()}°" }) {
            if (shared) shine(it.roundToInt().toFloat(), light.second) else change("angle", it.roundToInt().toFloat())
        }
    }

    @Composable
    private fun On(r: Effect, name: String, label: String) = Toggle(label, r[name].on) { change(name, it) }

    @Composable
    private fun Mode(r: Effect, name: String = "blend", m: Modifier) = ChoicePicker("Blend mode", r[name].text ?: "Normal", BlendModes.flatten(), m, { it }) { change(name, it) }

    @Composable
    private fun Pick(r: Effect, name: String, label: String, all: List<String>, m: Modifier) = ChoicePicker(label, r[name].text ?: all[0], all, m) { change(name, it) }

    @Composable
    private fun Quality(r: Effect, name: String, m: Modifier) = ChoicePicker("Quality", if (r[name].on) "Smooth" else "Sharp", listOf("Smooth", "Sharp"), m) { change(name, it == "Smooth") }

    @Composable
    private fun Contour(r: Effect, name: String, label: String, m: Modifier) {
        val now = r[name]
        val shown = (now as? JsonObject)?.get("name").text ?: now.text ?: "Linear"
        ChoicePicker(label, shown, (Contours + contours.keys).distinct().let { if (shown in it) it else it + shown }, m, { it }) { c -> if (c != shown) change(name to (contours[c] ?: JsonPrimitive(c))) }
    }

    @Composable
    private fun Colour(r: Effect, name: String, label: String, m: Modifier) = ColourField(e, label, colour(r, name), m) { change(name, it.hex) }

    @Composable
    private fun Pattern(r: Effect, name: String, m: Modifier, onPick: (JsonElement) -> Unit = { change(name to it) }) {
        val now = r[name].text.orEmpty()
        val shown = patterns.firstOrNull { it.first == now }?.second ?: r["${name}Name"].text ?: now.ifEmpty { "None" }
        ChoicePicker("Pattern", shown, patterns.map { it.second }.distinct(), m, { it }) { n -> onPick(JsonPrimitive(patterns.first { it.second == n }.first)) }
    }

    private fun colour(r: Effect, name: String) = r[name].text?.let(::colourOf) ?: Color.White

    private fun stops(r: Effect): Stops {
        val c = (r["stops"] as? JsonArray)?.map { it.jsonArray }?.map { (t, c) -> ColourStop(t.jsonPrimitive.float, colourOf(c.jsonPrimitive.content) ?: Color.Black) }
        val o = (r["opacityStops"] as? JsonArray)?.map { it.jsonArray }?.map { (t, v) -> ClearStop(t.jsonPrimitive.float, v.jsonPrimitive.float) }
        return if (c == null || c.size < 2) Plain else Stops(c, o.orEmpty())
    }

    private fun put(s: Stops) = change(*listOfNotNull("stops" to stopsJson(s.colours), if (s.clear.size > 1) "opacityStops" to clearJson(s.clear) else null).toTypedArray())

    /** A glow back from a gradient to one colour. */
    private fun plain(r: Effect) {
        val c = JsonPrimitive(stops(r).colours.first().colour.hex)
        val i = at
        rows = rows.mapIndexed { n, x -> if (n == i) x.copy(values = JsonObject(x.values - "stops" - "opacityStops"), changed = JsonObject(x.changed - "stops" - "opacityStops" + ("color" to c))) else x }
        send()
    }

    // --- blending options ---

    private fun blend(name: String, v: JsonElement) {
        blend = JsonObject(blend + (name to v))
        blendChanged = true
        send()
    }

    @Composable
    private fun ColumnScope.Blend() {
        var channel by remember { mutableStateOf(0) }
        val b = blend
        ChoicePicker("Blend mode", b["blend"].text ?: "Normal", BlendModes.flatten(), Modifier.fillMaxWidth(), { it }) { blend("blend", JsonPrimitive(it)) }
        ValueSlider("Opacity", b["opacity"].number(100f), 0f..100f) { blend("opacity", JsonPrimitive(it.roundToInt())) }
        ValueSlider("Fill opacity", b["fillOpacity"].number(100f), 0f..100f) { blend("fillOpacity", JsonPrimitive(it.roundToInt())) }
        val names = (b["channelNames"] as? JsonArray)?.map { it.jsonPrimitive.content }.orEmpty()
        val on = (b["channels"] as? JsonArray)?.map { it.on }.orEmpty()
        Heading("Channels")
        Grid(names.indices.toList(), names.size.coerceAtLeast(1)) { i, m -> Choice(names[i], m, on = on.getOrElse(i) { true }, side = 2.dp) { blend("channels", JsonArray(on.mapIndexed { n, v -> JsonPrimitive(if (n == i) !v else v) })) } }
        ChoicePicker("Knockout", b["knockout"].text ?: "none", listOf("none", "shallow", "deep"), Modifier.fillMaxWidth()) { blend("knockout", JsonPrimitive(it)) }
        for ((id, name) in listOf(
            "blendInteriorEffectsAsGroup" to "Blend interior effects as group", "blendClippedLayersAsGroup" to "Blend clipped layers as group",
            "transparencyShapesLayer" to "Transparency shapes layer", "layerMaskHidesEffects" to "Layer mask hides effects", "vectorMaskHidesEffects" to "Vector mask hides effects",
        )) Toggle(name, b[id].on) { blend(id, JsonPrimitive(it)) }
        val all = (b["blendIf"] as? JsonArray)?.map { it.jsonObject }.orEmpty()
        val now = all.getOrNull(channel) ?: return
        Heading("Blend if")
        val labels = if (all.size == names.size) names else listOf("Gray") + names
        Pairs(
            { m -> ChoicePicker("Channel", labels[channel], labels, m) { channel = labels.indexOf(it) } },
            { m ->
                Choice("Reset", m) {
                    val full = JsonArray(listOf(0, 0, 255, 255).map(::JsonPrimitive))
                    blend("blendIf", JsonArray(all.map { JsonObject(it + ("thisLayer" to full) + ("underlying" to full)) }))
                }
            },
        )
        val end = when (labels[channel]) { "Red" -> Color.Red; "Green" -> Color.Green; "Blue" -> Color.Blue; else -> Color.White }
        for ((id, name) in listOf("thisLayer" to "This layer", "underlying" to "Layers below"))
            FadeBar(name, now.getValue(id).jsonArray.map { it.jsonPrimitive.int }, end, {}) { v ->
                blend("blendIf", JsonArray(all.mapIndexed { n, o -> if (n == channel) JsonObject(o + (id to JsonArray(v.map(::JsonPrimitive)))) else o }))
            }
        Label("Drag the upper half of a knob to split it, so tones fade in softly.", size = 13, colour = LocalPalette.current.secondary, lines = 3)
    }

    // --- the bar ---

    private fun copy() {
        e.run { e.engine.command("layer.layerStyle.copyLayerStyle", buildJsonObject { put("layer", layer) }) }
        e.say("Style copied")
    }

    /** The copied style takes the place of what is here. Cancel still brings the old one back. */
    private fun paste() {
        shown = true
        scale = 100f
        e.live("layer.layerStyle.pasteLayerStyle", buildJsonObject { put("layer", layer) })
        read()
    }

    @Composable
    private fun Size(m: Modifier) = ValueSlider("Scale Effects", scale, 1f..1000f, m, 3.32f) { scale = it.roundToInt().toFloat(); if (rows.isNotEmpty()) send() }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Copy Layer Style", side = 13.dp) { copy() }
        Choice("Paste Layer Style", side = 13.dp) { paste() }
        Size(Modifier.weight(1f))
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Size(Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            Choice("Copy Layer Style", Modifier.weight(1f)) { copy() }
            Choice("Paste Layer Style", Modifier.weight(1f)) { paste() }
            Choice("Cancel", Modifier.weight(1f)) { e.cancelTask() }
            Choice("Done", Modifier.weight(1f), on = true) { e.finishTask() }
        }
    }

    private companion object {
        val Plain = Stops(listOf(ColourStop(0f, Color.Black), ColourStop(1f, Color.White)))
        fun stopsJson(all: List<ColourStop>) = JsonArray(all.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.colour.hex))) })
        fun clearJson(all: List<ClearStop>) = JsonArray(all.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.opacity))) })

        val JsonElement?.text get() = (this as? JsonPrimitive)?.contentOrNull
        val JsonElement?.on get() = (this as? JsonPrimitive)?.booleanOrNull == true
        fun JsonElement?.number(start: Float) = (this as? JsonPrimitive)?.floatOrNull ?: start
    }
}
