package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.engine.StrokePoint
import app.brushflow.engine.words
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.MainButton
import app.brushflow.ui.Strong
import app.brushflow.ui.Toggle
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import kotlin.math.roundToInt

private val Paper = Color(0xFFF4EFE4)
private val PaperInk = Color(0xFF292D37)
private val Samples = listOf(Color(0xFF24365E), Color(0xFFE0483E), Color(0xFF2F8F94))

enum class StudioPart(val label: String) {
    Stroke("Stroke"), Smoothing("Smoothing"), Taper("Taper"), Tip("Tip shape"), Grain("Grain and texture"), Colour("Colour changes"),
    Wet("Wet mix"), Pressure("Pen pressure"), Tilt("Pen tilt"), Dual("Dual brush"),
}

/** The screen where a brush is made. The tool keeps its brush until this one is saved. */
@Stable
class BrushStudio(private val e: Editor, val tool: Tool, start: ToolSettings) {
    var draft by mutableStateOf(start)
        private set
    var part by mutableStateOf(StudioPart.Stroke)

    /** Shown at first, so there is something to see. The trash clears them and what the user drew. */
    var samples by mutableStateOf(true)
    var lines by mutableStateOf<List<Pair<List<StrokePoint>, Color>>>(emptyList())

    /** The smallest size apart from how much of the size follows the pressure. */
    private var small by mutableStateOf<Float?>(null)

    val name get() = brushName(draft.brush)
    val set get() = shelfOf(draft.brush)?.let { "$it set" } ?: if (draft.brush in e.book.own) "Your brushes" else "Brush studio"
    val mine get() = draft.brush in e.book.own

    fun change(how: ToolSettings.() -> ToolSettings) { draft = draft.how() }

    fun save(name: String) {
        e.book.save(name, draft) { kept ->
            e.set(tool) { kept }
            e.shelf = "Yours"
            e.studio = null
            e.say("$name is in your brushes")
        }
    }

    /** How much of the size follows the pressure and what is left at none, as the user set them apart. */
    fun pressedSize(f: BrushForm): Pair<Float, Float> {
        if (!f.v.on("shapeDynamics.enabled") || f.v.word("shapeDynamics.size.control") != "penPressure") return 0f to (small ?: 0f)
        val least = f.v.number("shapeDynamics.size.minimum")
        val s = small?.takeIf { it <= least + .001f } ?: least
        return (if (s >= 1) 0f else (1 - least) / (1 - s)) to s
    }

    fun pressSize(f: BrushForm, part: Float, smallest: Float) {
        small = smallest
        f.put(
            "shapeDynamics.size.control" to JsonPrimitive(if (part > 0) "penPressure" else "off"),
            "shapeDynamics.size.minimum" to JsonPrimitive(1 - part * (1 - smallest)),
        )
    }
}

@Composable
fun StudioScreen(e: Editor, s: BrushStudio) {
    val p = LocalPalette.current
    var naming by remember { mutableStateOf(false) }
    val upright = LocalUpright.current
    Column(Modifier.fillMaxSize().background(p.background).padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        Row(Modifier.height(48.dp).fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
            Column(Modifier.weight(1f), Arrangement.spacedBy(1.5.dp)) {
                Label(s.name, size = 20, weight = Strong)
                Label(s.set, size = 13, colour = p.secondary)
            }
            Box(Modifier.height(48.dp).clip(RoundedCornerShape(24.dp)).background(p.panel).tap("Cancel") { e.studio = null }.padding(horizontal = 22.dp), Alignment.Center) {
                Label("Cancel", size = 15, weight = FontWeight.SemiBold)
            }
            MainButton("Save brush") { if (s.mine) s.save(s.draft.brush!!) else naming = true }
        }
        if (upright) {
            Pad(e, s, Modifier.fillMaxWidth().weight(.8f))
            Grid(StudioPart.entries, 5) { t, m -> Choice(t.label, m, on = t == s.part, ground = p.panel) { s.part = t } }
            Settings(e, s, Modifier.fillMaxWidth().weight(1f))
        } else Row(Modifier.weight(1f).fillMaxWidth(), Arrangement.spacedBy(16.dp)) {
            Column(
                Modifier.width(236.dp).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(p.panel).verticalScroll(rememberScrollState()).padding(12.dp),
                Arrangement.spacedBy(6.dp),
            ) {
                for (t in StudioPart.entries) Box(
                    Modifier.fillMaxWidth().heightIn(min = 52.dp).clip(RoundedCornerShape(16.dp)).background(if (t == s.part) p.accent else Color.Transparent)
                        .tap(t.label) { s.part = t }.padding(horizontal = 16.dp),
                    Alignment.CenterStart,
                ) { Label(t.label, size = 15, weight = FontWeight.SemiBold, colour = if (t == s.part) p.onAccent else p.text) }
            }
            Settings(e, s, Modifier.weight(1f).fillMaxHeight())
            Pad(e, s, Modifier.width(500.dp).fillMaxHeight())
        }
    }
    if (naming) NameWindow(
        "Save brush", if (s.draft.brush == null) "" else "The brush that came with the app stays as it is.", "My ${s.name.replaceFirstChar(Char::lowercase)}", { naming = false },
    ) { s.save(it) }
}

/** Paper to try the brush on. */
@Composable
private fun Pad(e: Editor, s: BrushStudio, modifier: Modifier) = Box(modifier.clip(RoundedCornerShape(23.dp)).background(Paper)) {
    val d = s.draft
    BrushPad(e, s.tool, d, "Paper to try the brush on", Modifier.fillMaxSize().pointerInput(s) {
        awaitEachGesture {
            val down = awaitFirstDown()
            down.consume()
            val colour = Samples[s.lines.size % Samples.size]
            val begin = down.uptimeMillis
            val points = mutableListOf(StrokePoint(down.position.x.toDouble(), down.position.y.toDouble(), 0.0))
            val before = s.lines
            s.lines = before + (points.toList() to colour)
            drag(down.id) { c ->
                for (h in c.historical) points += StrokePoint(h.position.x.toDouble(), h.position.y.toDouble(), (h.uptimeMillis - begin).toDouble())
                points += StrokePoint(c.position.x.toDouble(), c.position.y.toDouble(), (c.uptimeMillis - begin).toDouble())
                c.consume()
                s.lines = before + (points.toList() to colour)
            }
        }
    }) { at ->
        val u = minOf(at.width, at.height) / 560f
        val size = (d.size * u).coerceIn(8 * u, 84 * u)
        val waves = if (!s.samples) emptyList() else Samples.mapIndexed { i, c ->
            PadStroke(wave(60 * u, at.width - 60 * u, at.height * (.29f + .22f * i), minOf(76 * u, at.height * .08f), d.taper, size), c, size)
        }
        waves + s.lines.map { (points, c) ->
            val t = if (d.taper.on) Tapering(d.taper, d.size) else null
            val first = t?.next(points) ?: points
            PadStroke(t?.whole() ?: first, c, d.size)
        }
    }
    IconButton(Lines.Trash, "Clear the paper", Modifier.align(Alignment.TopEnd).padding(14.dp), shape = CircleShape, ground = PaperInk, ink = Color.White) {
        s.samples = false
        s.lines = emptyList()
    }
}

@Composable
private fun Settings(e: Editor, s: BrushStudio, modifier: Modifier) {
    val p = LocalPalette.current
    Column(modifier.clip(RoundedCornerShape(23.dp)).background(p.panel).padding(top = 22.dp, start = 22.dp, end = 22.dp), Arrangement.spacedBy(18.dp)) {
        Label(s.part.label, size = 18, weight = Strong)
        val v = e.book.look(s.draft) ?: return@Column
        val f = BrushForm(s.draft, v, 0.dp, s::change)
        key(s.part) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 22.dp), Arrangement.spacedBy(18.dp)) {
                when (s.part) {
                    StudioPart.Stroke -> StrokePart(f)
                    StudioPart.Smoothing -> SmoothingPart(f)
                    StudioPart.Taper -> TaperPart(f)
                    StudioPart.Tip -> TipPart(e, f)
                    StudioPart.Grain -> GrainPart(e, f)
                    StudioPart.Colour -> ColourPart(f)
                    StudioPart.Wet -> WetPart(f)
                    StudioPart.Pressure -> PressurePart(s, f)
                    StudioPart.Tilt -> TiltPart(f)
                    StudioPart.Dual -> DualPart(e, f)
                }
            }
        }
    }
}

@Composable
private fun StrokePart(f: BrushForm) {
    val s = f.s
    f.Number("Size", s.size, Sizes, ::px, SIZE_CURVE) { v -> f.change { copy(size = if (v < 10) number(v) else v.roundToInt().toFloat()) } }
    f.Number("Opacity", s.opacity, 1f..100f, { "${it.roundToInt()}%" }) { v -> f.change { copy(opacity = v) } }
    f.Part("Flow", "flow", 1f)
    f.Part("Spacing", "spacing", 1f, 300f, 2f)
    f.Part("Opacity varies", "transfer.opacity.jitter")
    f.Part("Flow varies", "transfer.flow.jitter")
    f.Part("Scatter", "scattering.scatter.jitter", 0f, 1000f, 2f)
    f.Number("Marks at each step", f.v.number("scattering.count", 1f), 1f..16f, { it.roundToInt().toString() }) { f.put("scattering.count" to JsonPrimitive(it.roundToInt())) }
    f.Part("Number of marks varies", "scattering.countJitter.jitter")
    f.Flag("Scatter along the stroke too", "scattering.bothAxes")
    f.Flag("Wet edges", "wetEdges")
    f.Flag("Build up while the finger rests", "buildUp")
    if (f.v.on("buildUp")) f.Number("Build-up speed", f.v.number("buildUpRate", 10f), 1f..100f, { "${it.roundToInt()} a second" }) { f.set("buildUpRate", it.roundToInt().toFloat()) }
}

@Composable
private fun SmoothingPart(f: BrushForm) {
    f.Number("Smoothing", f.s.smoothing, 0f..100f, { "${it.roundToInt()}%" }) { v -> f.change { copy(smoothing = v) } }
    f.Flag("Pull the brush on a string", "smoothing.pulledString")
    f.Flag("Catch up while the finger rests", "smoothing.catchUp")
    Toggle("Catch up at the end of the stroke", f.s.patch().on("smoothing.catchUpOnEnd")) { f.set("smoothing.catchUpOnEnd", it) }
    f.Flag("Less smoothing when zoomed in", "smoothing.adjustForZoom")
}

@Composable
private fun TaperPart(f: BrushForm) {
    val t = f.s.taper
    fun set(how: Taper.() -> Taper) = f.change { copy(taper = taper.how()) }
    val long: (Float) -> String = { if (it == 0f) "Off" else "${number(it).toString().removeSuffix(".0")} × size" }
    f.Number("Thin start", t.start, 0f..20f, long, 1.6f) { set { copy(start = number(it)) } }
    f.Number("Thin end", t.end, 0f..20f, long, 1.6f) { set { copy(end = number(it)) } }
    f.Number("Size at the tips", t.thin * 100, 0f..100f, { "${it.roundToInt()}%" }) { set { copy(thin = it.roundToInt() / 100f) } }
    Toggle("Fade the tips too", t.fade) { set { copy(fade = it) } }
    Label("Works with a finger. The end gets thin when the finger lifts.", colour = LocalPalette.current.secondary, lines = 3)
}

/** The controls that a moving brush can follow. */
private val Followed = listOf("off", "direction", "initialDirection", "penTilt", "rotation", "fade")
private val FollowedNames = mapOf(
    "off" to "Nothing", "direction" to "The stroke", "initialDirection" to "The start of the stroke", "penTilt" to "The pen's tilt",
    "rotation" to "The pen's turn", "fade" to "Fades out", "penPressure" to "The pen's pressure", "stylusWheel" to "The pen's wheel",
)

@Composable
private fun TipPart(e: Editor, f: BrushForm) {
    Tips(e, f, "")
    f.Part("Hardness", "hardness")
    f.Number("Angle", f.v.number("angle"), -180f..180f, degrees) { f.set("angle", it.roundToInt().toFloat()) }
    f.Part("Roundness", "roundness", 1f)
    ChoicePicker("Angle follows", f.v.word("shapeDynamics.angle.control"), Followed, Modifier.fillMaxWidth(), { FollowedNames[it] ?: it }) { f.set("shapeDynamics.angle.control", it) }
    f.Part("Size varies", "shapeDynamics.size.jitter")
    f.Part("Angle varies", "shapeDynamics.angle.jitter")
    f.Part("Roundness varies", "shapeDynamics.roundness.jitter")
    f.Part("Smallest roundness", "shapeDynamics.roundness.minimum")
    f.Flag("Mirror left and right", "flipX")
    f.Flag("Mirror top and bottom", "flipY")
    f.Flag("Mirror some marks left and right", "shapeDynamics.flipXJitter")
    f.Flag("Mirror some marks top and bottom", "shapeDynamics.flipYJitter")
    f.Flag("Rough edge", "noise")
}

/** The round tip and the pictures other brushes have for a tip. [section] is "" or `dualBrush.`. */
@Composable
private fun Tips(e: Editor, f: BrushForm, section: String) {
    val p = LocalPalette.current
    val lent = (f.s.edits.at("${section}tipFrom") as? JsonPrimitive)?.content
    val round = if (lent != null) lent.isEmpty() else f.v.word("${section}tip") == "round"
    val now = lent ?: f.s.brush.takeIf { section.isEmpty() }
    var open by remember { mutableStateOf(false) }
    Heading(if (section.isEmpty()) "Tip" else "Second tip")
    Grid(listOf("Round", "Picture"), 2) { name, m ->
        Choice(name, m, on = (name == "Round") == round) { if (name == "Round") { f.set("${section}tipFrom", ""); open = false } else open = !open }
    }
    if (open) Grid(e.book.tips, 4) { tip, m ->
        val on = !round && tip == now
        Column(
            m.clip(RoundedCornerShape(14.dp)).background(if (on) p.selectedRow else p.control).tap(brushName(tip)) { f.set("${section}tipFrom", tip) }.padding(8.dp),
            Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally,
        ) {
            BrushPad(e, Tool.Brush, remember(tip) { ToolSettings(opacity = 100f, brush = tip, edits = OneMark) }, tip, Modifier.fillMaxWidth().height(56.dp)) { at ->
                listOf(PadStroke(listOf(StrokePoint(at.width / 2.0, at.height / 2.0, 0.0)), p.text, at.height * .8f))
            }
            Label(brushName(tip), size = 12)
        }
    }
}

/** A brush reduced to one clean mark of its tip. */
private val OneMark = buildJsonObject {
    for (s in listOf("shapeDynamics", "scattering", "texture", "dualBrush", "colorDynamics", "transfer")) putJsonObject(s) { put("enabled", false) }
    put("flow", 1)
    put("wetEdges", false)
    put("noise", false)
}

private val Weaves = listOf("paper" to "Paper", "canvas" to "Canvas", "noise" to "Grain", "dots" to "Dots", "wash" to "Dried wash")
private val Masks = listOf("multiply", "subtract", "darken", "overlay", "colorDodge", "colorBurn", "linearBurn", "hardMix", "linearHeight", "height")

@Composable
private fun GrainPart(e: Editor, f: BrushForm) {
    val v = f.v
    Toggle("Grain", v.on("texture.enabled")) { f.set("texture.enabled", it) }
    val own = v.word("texture.patternId")
    val woven = if (own.isNotEmpty()) "" else v.word("texture.pattern.procedural.style")
    Grid(Weaves, 3) { (id, name), m ->
        Choice(name, m, on = v.on("texture.enabled") && id == woven) {
            f.put("texture.patternId" to kotlinx.serialization.json.JsonNull, "texture.pattern" to buildJsonObject { putJsonObject("procedural") { put("style", id); put("size", 128); put("seed", 1) } })
        }
    }
    if (e.book.patterns.isNotEmpty()) ChoicePicker(
        "Your patterns", own, e.book.patterns.map { it.first }, Modifier.fillMaxWidth(), { id -> e.book.patterns.firstOrNull { it.first == id }?.second ?: "None" },
    ) { f.set("texture.patternId", it) }
    f.Part("Scale", "texture.scale", 10f, 1000f, 2f)
    f.Part("Depth", "texture.depth")
    f.Part("Brightness", "texture.brightness", -100f)
    f.Part("Contrast", "texture.contrast", -100f)
    ChoicePicker("Mixes with the brush by", v.word("texture.mode"), Masks, Modifier.fillMaxWidth(), ::words) { f.set("texture.mode", it) }
    f.Flag("Invert", "texture.invert")
    f.Flag("New grain for each mark", "texture.eachTip")
    if (v.on("texture.eachTip")) {
        f.Part("Depth varies", "texture.depthJitter.jitter")
        f.Part("Smallest depth", "texture.depthJitter.minimum")
    }
    f.Flag("Same grain for every brush", "protectTexture")
}

@Composable
private fun ColourPart(f: BrushForm) {
    f.Part("Mixes in the second colour", "colorDynamics.fgBg.jitter")
    f.Part("Hue varies", "colorDynamics.hueJitter")
    f.Part("Saturation varies", "colorDynamics.saturationJitter")
    f.Part("Brightness varies", "colorDynamics.brightnessJitter")
    f.Part("Purity", "colorDynamics.purity", -100f)
    f.Flag("New colour for each mark", "colorDynamics.perTip")
}

@Composable
private fun WetPart(f: BrushForm) {
    f.Part("Wetness", "mixer.wet")
    f.Part("Paint on the brush", "mixer.load")
    f.Part("Mixing", "mixer.mix")
    f.Part("Flow", "mixer.flow")
    f.Flag("Clean the brush after each stroke", "mixer.cleanAfterStroke")
    f.Flag("Load the brush after each stroke", "mixer.loadAfterStroke")
    f.Flag("Pick up from all layers", "mixer.sampleAllLayers")
    Label("The Mixer Brush uses these.", colour = LocalPalette.current.secondary)
}

/** Lets [path] follow the pen by [part] of its value. */
private fun BrushForm.follow(path: String, control: String, part: Float) = put(
    "$path.control" to JsonPrimitive(if (part > 0) control else "off"), "$path.minimum" to JsonPrimitive((100 - part * 100).roundToInt() / 100f),
)

/** How much of [path] follows the pen, 0..1. */
private fun BrushForm.followed(path: String, control: String) =
    if (v.on("${path.substringBefore('.')}.enabled") && v.word("$path.control") == control) 1 - v.number("$path.minimum") else 0f

@Composable
private fun PressurePart(s: BrushStudio, f: BrushForm) {
    val paths = listOf("shapeDynamics.size", "transfer.opacity", "transfer.flow")
    val main = paths.firstOrNull { f.followed(it, "penPressure") > 0 } ?: paths[0]
    ResponseCurve(f.v.curve("$main.curve"), "Pressure curve") { points ->
        val c: JsonElement = points.points()
        // The curve alone switches nothing on.
        f.change { copy(edits = paths.fold(edits) { e, path -> e.with("$path.curve", c) }) }
    }
    val (part, small) = s.pressedSize(f)
    f.Number("Pressure changes size", part * 100, 0f..100f, { "${it.roundToInt()}%" }) { s.pressSize(f, it.roundToInt() / 100f, small) }
    for ((name, path) in listOf("Pressure changes opacity" to "transfer.opacity", "Pressure changes flow" to "transfer.flow"))
        f.Number(name, f.followed(path, "penPressure") * 100, 0f..100f, { "${it.roundToInt()}%" }) { f.follow(path, "penPressure", it.roundToInt() / 100f) }
    f.Number("Smallest size", small * 100, 0f..100f, { "${it.roundToInt()}%" }) { s.pressSize(f, part, it.roundToInt() / 100f) }
}

@Composable
private fun TiltPart(f: BrushForm) {
    for ((name, path) in listOf("Tilt changes size" to "shapeDynamics.size", "Tilt changes roundness" to "shapeDynamics.roundness", "Tilt changes opacity" to "transfer.opacity", "Tilt changes flow" to "transfer.flow"))
        f.Number(name, f.followed(path, "penTilt") * 100, 0f..100f, { "${it.roundToInt()}%" }) { f.follow(path, "penTilt", it.roundToInt() / 100f) }
    f.Part("Tilt stretches the tip", "shapeDynamics.tiltScale", 0f, 200f)
    Toggle("Tilt turns the tip", f.v.word("shapeDynamics.angle.control") == "penTilt") { f.set("shapeDynamics.angle.control", if (it) "penTilt" else "off") }
    f.Flag("Lay the tip on the paper like a real one", "shapeDynamics.brushProjection")
    Heading("Without a pen")
    f.Number("Lean to the side", f.v.number("pose.tiltX"), -90f..90f, degrees) { f.put("pose.tiltX" to JsonPrimitive(it.roundToInt())) }
    f.Number("Lean up and down", f.v.number("pose.tiltY"), -90f..90f, degrees) { f.put("pose.tiltY" to JsonPrimitive(it.roundToInt())) }
    f.Number("Turn", f.v.number("pose.rotation"), 0f..360f, degrees) { f.put("pose.rotation" to JsonPrimitive(it.roundToInt())) }
    f.Part("Pressure", "pose.pressure")
    val all = listOf("pose.overrideTiltX", "pose.overrideTiltY", "pose.overrideRotation", "pose.overridePressure")
    Toggle("Use these with a pen too", all.all { f.v.on(it) }) { on -> f.put(*all.map { it to JsonPrimitive(on) }.toTypedArray()) }
}

@Composable
private fun DualPart(e: Editor, f: BrushForm) {
    Toggle("Dual brush", f.v.on("dualBrush.enabled")) { f.set("dualBrush.enabled", it) }
    Tips(e, f, "dualBrush.")
    f.Number("Size", f.v.number("dualBrush.size", 20f), Sizes, ::px, SIZE_CURVE) { f.set("dualBrush.size", it.roundToInt().toFloat()) }
    f.Part("Hardness", "dualBrush.hardness")
    f.Part("Roundness", "dualBrush.roundness", 1f)
    f.Number("Angle", f.v.number("dualBrush.angle"), -180f..180f, degrees) { f.set("dualBrush.angle", it.roundToInt().toFloat()) }
    f.Part("Spacing", "dualBrush.spacing", 1f, 300f, 2f)
    f.Part("Scatter", "dualBrush.scatter", 0f, 1000f, 2f)
    f.Number("Marks at each step", f.v.number("dualBrush.count", 1f), 1f..16f, { it.roundToInt().toString() }) { f.put("dualBrush.count" to JsonPrimitive(it.roundToInt())) }
    ChoicePicker("Mixes with the brush by", f.v.word("dualBrush.mode"), Masks.dropLast(1), Modifier.fillMaxWidth(), ::words) { f.set("dualBrush.mode", it) }
    f.Flag("Scatter along the stroke too", "dualBrush.bothAxes")
    f.Flag("Mirror some marks", "dualBrush.flip")
}
