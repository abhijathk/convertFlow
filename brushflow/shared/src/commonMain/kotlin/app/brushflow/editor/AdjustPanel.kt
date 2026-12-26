package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.Image
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.engine.Layer
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** Adjustment layers under the names of the design. */
private val Kinds = listOf(
    "brightnessContrast" to "Brightness/\u200BContrast", "levels" to "Levels", "curves" to "Curves", "exposure" to "Exposure", "vibrance" to "Vibrance",
    "hueSaturation" to "Hue/\u200BSaturation", "colorBalance" to "Colour Balance", "blackWhite" to "Black & White", "photoFilter" to "Photo Filter",
    "channelMixer" to "Channel Mixer", "colorLookup" to "Colour Lookup", "invert" to "Invert", "posterize" to "Posterise", "threshold" to "Threshold",
    "gradientMap" to "Gradient Map", "selectiveColor" to "Selective Colour",
)
private val Quicks = listOf("light" to "Light", "clarityDehaze" to "Clarity and Dehaze", "grain" to "Grain")
private val First = listOf("levels", "exposure", "vibrance", "colorBalance", "hueSaturation")

private val Layer.kindOf get() = adjustment?.get("kind")?.jsonPrimitive?.content.orEmpty()

/** Picks up the adjustment in hand, and what the panel remembers about it. */
@Composable
private fun knobs(e: Editor, l: Layer): Pair<Knobs, FormView> {
    val kind = l.kindOf
    val params = l.adjustment?.get("params") as? JsonObject ?: JsonObject(emptyMap())
    val held = remember(l.id, kind) {
        Knobs(kind, JsonObject(resets(kind) + params)) { changed, last -> e.live("layer.setAdjustment", JsonObject(changed + ("layer" to JsonPrimitive(l.id))), last) } to FormView()
    }
    LaunchedEffect(held, params) { held.first.follow(params) }
    return held
}

@Composable
fun AdjustPanel(e: Editor) {
    val l = e.picture?.active?.takeIf { it.adjustment != null }
    if (l == null) {
        QuickAdjust(e)
        OneTap(e)
        Heading("Add an adjustment")
        Kinds(e, null)
        return
    }
    val (k, v) = knobs(e, l)
    Title(e, l)
    k.Head(e, v)
    Settings(e, k, v)
    Uses(e, l, k)
    Heading("Add an adjustment")
    Kinds(e, l.kindOf)
}

/** The left column of an upright tablet. */
@Composable
fun AdjustNow(e: Editor) {
    val l = e.picture?.active?.takeIf { it.adjustment != null } ?: return QuickAdjust(e)
    val (k, v) = knobs(e, l)
    Title(e, l)
    Settings(e, k, v)
}

@Composable
fun AdjustMore(e: Editor) {
    var all by remember { mutableStateOf(false) }
    val l = e.picture?.active?.takeIf { it.adjustment != null }
    if (l == null) OneTap(e) else {
        val (k, v) = knobs(e, l)
        k.Head(e, v)
        Uses(e, l, k, clip = all)
    }
    if (all || l == null) Kinds(e, l?.kindOf) else Grid(First.map { id -> Kinds.first { it.first == id } } + ("" to "Every adjustment"), 2) { (id, name), m ->
        Choice(name, m, on = id == l.kindOf) { if (id.isEmpty()) all = true else add(e, id) }
    }
}

private fun add(e: Editor, kind: String) {
    if (e.picture?.active?.kindOf == kind) return
    e.slides = true
    e.command("layer.newAdjustmentLayer.$kind")
}

@Composable
private fun Kinds(e: Editor, now: String?) = Grid(Kinds + Quicks + listOf("" to "Every filter"), 2) { (id, name), m ->
    Choice(name, m, on = id == now) { if (id.isEmpty()) e.everyFilter = true else add(e, id) }
}

@Composable
private fun Title(e: Editor, l: Layer) {
    if (e.picture?.masking != true) {
        Label((Kinds + Quicks).firstOrNull { it.first == l.kindOf }?.second?.replace("\u200B", "") ?: l.name, size = 16, weight = Strong)
        return
    }
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(p.selectedRow).padding(start = 10.dp, top = 6.dp, bottom = 6.dp),
        Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) {
        Box(Modifier.size(56.dp, 44.dp).clip(RoundedCornerShape(10.dp)).background(p.control)) {
            e.masks[l.id]?.let { Image(it, null, Modifier.size(56.dp, 44.dp), contentScale = ContentScale.Crop) }
        }
        Column(Modifier.weight(1f).heightIn(min = 48.dp), Arrangement.spacedBy(3.dp, Alignment.CenterVertically)) {
            Label(l.name, weight = FontWeight.SemiBold)
            Label("Painting its mask", size = 13, colour = p.secondary)
        }
        IconButton(if (l.visible) Lines.Eye else Lines.EyeOff, if (l.visible) "Hide ${l.name}" else "Show ${l.name}") { e.props(l.id) { put("visible", !l.visible) } }
    }
    Pairs({ Choice("Paint in", it, on = e.paintsIn) { e.paintsIn = true } }, { Choice("Paint out", it, on = !e.paintsIn) { e.paintsIn = false } })
}

@Composable
private fun Settings(e: Editor, k: Knobs, v: FormView) {
    if (!k.Body(e, v)) k.Form(e, v, "layer.newAdjustmentLayer.${k.kind}")
}

@Composable
private fun Uses(e: Editor, l: Layer, k: Knobs, clip: Boolean = true) {
    Acts(
        3,
        Act("Auto", can = k.hasAuto) { k.auto(e, l.id) },
        Act("Reset") { k.set(*resets(k.kind).map { it.key to it.value }.toTypedArray()) },
        Act("Compare", on = !l.visible) { e.props(l.id) { put("visible", !l.visible) } },
    )
    if (k.kind == "levels") {
        var open by remember { mutableStateOf(false) }
        Box {
            Choice("Pick a tone on the picture", Modifier.fillMaxWidth()) { open = true }
            if (open) ChoiceList(listOf("Black", "Grey", "White"), "", { open = false }) { n ->
                e.askPlace("Tap what should be ${n.lowercase()}") { at ->
                    e.command("layer.setAdjustment") {
                        put("layer", l.id)
                        put("eyedropper", buildJsonObject { put("point", if (n == "Grey") "gray" else n.lowercase()); put("at", at.json()); put("size", 3) })
                    }
                }
            }
        }
    }
    if (clip) Toggle("Clip to layer", l.clipped) { on -> e.props(l.id) { put("clipped", on) } }
}

/** Below the picture while an adjustment is in hand. */
@Composable
fun RowScope.AdjustBar(e: Editor) {
    val l = e.picture?.active ?: return
    val paints = e.picture?.masking == true
    Choice("Slide on the picture", on = !paints && e.slides, side = 13.dp) {
        e.slides = true
        if (paints) e.maskInHand(l.id, false)
    }
    Choice("Paint it on", on = paints, side = 13.dp) { if (!paints) paintOn(e, l) }
    if (paints) {
        val s = e.of(Tool.Brush)
        ValueSlider("Size", s.size, Sizes, Modifier.weight(1f), SIZE_CURVE, ::px) { v -> e.set(Tool.Brush) { copy(size = if (v < 10) number(v) else v.roundToInt().toFloat()) } }
        ValueSlider("Strength", s.opacity, 1f..100f, Modifier.weight(1f)) { v -> e.set(Tool.Brush) { copy(opacity = v) } }
    } else Strength(e, l, Modifier.weight(1f))
}

@Composable
fun Strength(e: Editor, l: Layer, modifier: Modifier) {
    var held by remember(l.id) { mutableStateOf<Float?>(null) }
    LaunchedEffect(l.opacity) { held = null }
    fun put(v: Float, last: Boolean) = e.live("layer.setProps", buildJsonObject { put("layer", l.id); put("opacity", v / 100) }, last)
    ValueSlider("Strength", held ?: (l.opacity * 100), 0f..100f, modifier, onDone = { held?.let { put(it, true) } }) { v -> held = v.roundToInt().toFloat(); put(held!!, false) }
}

/** Hides the adjustment, then the brush brings it back where it paints. A mask that is there already is kept. */
private fun paintOn(e: Editor, l: Layer) {
    e.pick(Tool.Brush)
    e.paintsIn = true
    e.run {
        val px = ByteArray(64 * 64 * 4)
        val size = if (l.hasMask) e.engine.thumbnail(-1 - l.id, 64, px) else null
        val none = buildJsonObject { put("layer", l.id) }
        if (!l.hasMask) e.engine.command("layer.layerMask.hideAll", none)
        else if (size != null && (0 until size.first * size.second).all { px[it * 4].toInt() == -1 })
            e.together(listOf("layer.layerMask.delete" to none, "layer.layerMask.hideAll" to none))
        e.maskInHand(l.id, true)
    }
    e.say("Paint where you want it")
}

// --- the quick ones ---

private class Quick(val name: String, val kind: String, val key: String, val to: Float = 100f, val from: Float = -to, val unit: String = "", val by: Float = 1f)

private val QuickOnes = listOf(
    "Light" to listOf(Quick("Brightness", "light", "exposure", by = .025f), Quick("Contrast", "light", "contrast"), Quick("Shadows", "light", "shadows"), Quick("Highlights", "light", "highlights")),
    "Colour and vibrance" to listOf(Quick("Vibrance", "vibrance", "vibrance"), Quick("Warmth", "vibrance", "temperature"), Quick("Tint", "vibrance", "tint")),
    "Clarity and dehaze" to listOf(Quick("Clarity", "clarityDehaze", "clarity"), Quick("Dehaze", "clarityDehaze", "dehaze")),
    "Grain" to listOf(Quick("Amount", "grain", "amount", 100f, 0f, "%"), Quick("Size", "grain", "size", 100f, 0f, "%")),
)

/** A quick slider under the finger: the layer it changes and the one in hand, both as they were when it was touched. */
private data class Touched(val quick: Quick, val value: Float, val layer: Long?, val active: Long?, val lifted: Boolean = false)

/** The usual sliders at once. Each group keeps its settings on an adjustment layer that comes with the first touch. */
@Composable
private fun QuickAdjust(e: Editor) {
    var held by remember { mutableStateOf<Touched?>(null) }
    LaunchedEffect(e.picture?.revision) { if (held?.lifted == true) held = null }
    for ((title, all) in QuickOnes) {
        Label(title, size = 16, weight = Strong)
        val l = e.picture?.layers?.firstOrNull { it.kindOf == all[0].kind && !it.locked }
        val now = l?.adjustment?.get("params")?.jsonObject
        for (q in all) {
            val v = held?.takeIf { it.quick === q }?.value ?: (now?.number(q.key, if (q.key == "size") 25f else 0f)?.div(q.by) ?: if (q.key == "size") 25f else 0f)
            fun put(last: Boolean) {
                val h = held ?: return
                val x = JsonPrimitive(h.value * q.by)
                if (h.layer != null) e.live("layer.setAdjustment", buildJsonObject { put("layer", h.layer); put(q.key, x) }, last)
                // The layer in hand stays in hand.
                else e.live(listOf("layer.newAdjustmentLayer.${q.kind}" to buildJsonObject { put(q.key, x) }) + listOfNotNull(h.active?.let { "layer.select" to buildJsonObject { put("layer", it) } }), last)
            }
            ValueSlider(q.name, v, q.from..q.to, Modifier.fillMaxWidth(), text = { if (q.from < 0) signed(it) else "${it.roundToInt()}${q.unit}" }, onDone = { put(true); held = held?.copy(lifted = true) }) { x ->
                val h = held?.takeIf { it.quick === q && !it.lifted } ?: Touched(q, 0f, l?.id, e.picture?.activeLayer)
                held = h.copy(value = x.roundToInt().toFloat())
                put(false)
            }
        }
    }
}

@Composable
private fun OneTap(e: Editor) {
    Heading("One tap")
    Commands(
        e, "Auto Tone" to "image.autoTone", "Auto Contrast" to "image.autoContrast", "Auto Colour" to "image.autoColor", "Desaturate" to "image.adjustments.desaturate",
        "Match Colour" to "image.adjustments.matchColor", "Replace Colour" to "image.adjustments.replaceColor", "Equalise" to "image.adjustments.equalize",
        "Shadows/\u200BHighlights" to "image.adjustments.shadowsHighlights", "HDR Toning" to "image.adjustments.hdrToning",
    )
}
