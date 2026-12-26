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
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Swatch
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.flowRing
import app.brushflow.ui.shade
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

internal val Sizes = 1f..5000f

/** Gives the sizes used most the longest part of the slider. */
internal const val SIZE_CURVE = 4.4f

internal fun px(v: Float) = "${if (v < 10) number(v).toString().removeSuffix(".0") else v.roundToInt().toString()} px"

/** The settings of the tool in use, below the picture. */
@Composable
fun OptionsBar(e: Editor, modifier: Modifier, plain: Boolean = false) {
    val p = LocalPalette.current
    val look = if (plain) modifier else modifier.heightIn(min = 64.dp).clip(RoundedCornerShape(23.dp)).background(p.panel).padding(horizontal = 10.dp, vertical = 8.dp)
    val panes = e.pane?.hasBar == true && e.paneBar
    if (plain && panes) {
        Row(modifier, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) { PaneBar(e) }
        return
    }
    if (e.reel.on && e.task == null && !e.paneBar) return ReelBar(e, modifier, plain)
    if (plain) e.task?.let { t ->
        Column(modifier, Arrangement.spacedBy(13.dp)) { with(t) { Under(e) } }
        return
    }
    if (plain && e.tool.group == Group.Guides) return
    if (plain && e.adjusting) {
        e.picture?.active?.let { Strength(e, it, modifier) }
        return
    }
    Row(look, Arrangement.spacedBy(if (plain && e.tool.reach == Reach.Stroke) 0.dp else 6.dp), Alignment.CenterVertically) {
        if (panes) {
            PaneBar(e)
            return@Row
        }
        e.task?.let { t ->
            with(t) { Bar(e) }
            if (t.buttons && !e.panelShown) {
                Choice("Cancel", side = 13.dp) { e.cancelTask() }
                Choice(t.done, on = true, side = 13.dp) { e.finishTask() }
            }
            return@Row
        }
        if (e.adjusting) return@Row AdjustBar(e)
        val mask = e.picture?.masking == true && e.tool.usesColour
        if (mask) {
            Choice("Paint in", on = e.paintsIn, side = 12.dp) { e.paintsIn = true }
            Choice("Paint out", on = !e.paintsIn, side = 12.dp) { e.paintsIn = false }
        }
        Options(e, plain)
        if (e.picture?.quickMask == true) Choice("Done", side = 13.dp) { e.command("select.editInQuickMaskMode") { put("on", false) } }
        if (!plain && !mask && (e.tool.usesColour && e.tool != Tool.PaintBucket || e.tool.group == Group.Guides)) Colours(e)
    }
}

@Composable
private fun RowScope.Options(e: Editor, plain: Boolean) {
    // The guides have their settings in the panel, so the brush stays at hand here.
    val t = e.inHand
    val s = e.of(t)
    val part = Modifier.weight(1f)
    @Composable
    fun size() = ValueSlider("Size", s.size, Sizes, part, SIZE_CURVE, ::px) { v -> e.set(t) { copy(size = if (v < 10) number(v) else v.roundToInt().toFloat()) } }
    @Composable
    fun percent(name: String, v: Float, change: ToolSettings.(Float) -> ToolSettings) =
        ValueSlider(name, v, 0f..100f, part) { x -> e.set(t) { change(x) } }
    @Composable
    fun opacity() = percent("Opacity", s.opacity) { copy(opacity = it.coerceAtLeast(1f)) }
    @Composable
    fun everything(name: String) = Choice(name, Modifier.width(190.dp), on = s.allLayers) { e.set(t) { copy(allLayers = !allLayers) } }

    when (t) {
        Tool.Brush, Tool.HistoryBrush, Tool.ArtHistoryBrush, Tool.AdjustmentBrush -> {
            size()
            opacity()
            percent("Smoothing", s.smoothing) { copy(smoothing = it) }
        }
        Tool.Pencil, Tool.MixerBrush, Tool.PatternStamp -> { size(); opacity() }
        Tool.Eraser -> {
            size()
            opacity()
            // A brush from the library has its own hardness. Without one it is the tool's.
            val soft = s.brush?.let { e.book.look(s)?.number("hardness")?.times(100) }
            percent("Hardness", soft ?: s.hardness) { if (brush == null) copy(hardness = it) else copy(edits = edits.with("hardness", JsonPrimitive(it / 100))) }
        }
        Tool.ColourReplacement, Tool.BackgroundEraser -> { size(); percent("Threshold", s.tolerance) { copy(tolerance = it) } }
        Tool.Smudge, Tool.Blur, Tool.Sharpen, Tool.Dodge, Tool.Burn, Tool.Sponge -> {
            size()
            percent("Strength", s.strength) { copy(strength = it.coerceAtLeast(1f)) }
            if (plain) percent("Hardness", s.hardness) { copy(hardness = it) }
            else for (x in if (t in Group.Smudge.tools.take(3)) Group.Smudge.tools.take(3) else Group.Smudge.tools.drop(3)) Choice(x.label, on = x == t, side = 13.dp) { e.pick(x) }
        }
        Tool.SpotHealing, Tool.Remove, Tool.HealingBrush, Tool.CloneStamp -> {
            size()
            percent("Hardness", s.hardness) { copy(hardness = it) }
            if (t == Tool.CloneStamp) percent("Flow", if ("flow" in s.edits) s.edits.number("flow") * 100 else 100f) { copy(edits = edits.with("flow", JsonPrimitive(it.coerceAtLeast(1f) / 100))) }
            if (t == Tool.CloneStamp || t == Tool.HealingBrush) Choice("Set source", side = 13.dp, on = e.hand.source == null) {
                e.hand.newSource()
                e.say("Tap where to copy from")
            }
        }
        Tool.PaintBucket, Tool.MagicEraser -> {
            percent("Threshold", s.tolerance) { copy(tolerance = it) }
            opacity()
            everything(if (t == Tool.PaintBucket) "Fill all layers" else "All layers")
        }
        Tool.SelectionBrush, Tool.QuickSelection -> { size(); Joins(e); SelectionActions(e) }
        Tool.Lasso, Tool.PolygonalLasso, Tool.MagneticLasso, Tool.ObjectSelection, Tool.MagicWand, Tool.RectangularMarquee, Tool.EllipticalMarquee,
        Tool.SingleRowMarquee, Tool.SingleColumnMarquee -> {
            @Composable
            fun tolerance() = ValueSlider("Tolerance", e.of(Tool.MagicWand).tolerance * 2.55f, 0f..255f, part, 2f, { "${it.roundToInt()}" }) { x -> e.set(Tool.MagicWand) { copy(tolerance = x / 2.55f) } }
            @Composable
            fun feather() = ValueSlider("Feather", e.feather, 0f..250f, part, 3f, { "${it.roundToInt()} px" }) { e.feather = it.roundToInt().toFloat() }
            if (plain) { feather(); tolerance() }
            else SelectBar(e) {
                when (t) {
                    Tool.MagicWand -> { tolerance(); Choice("All layers", side = 13.dp, on = s.allLayers) { e.set(t) { copy(allLayers = !allLayers) } } }
                    Tool.PolygonalLasso -> { feather(); Choice("Close", side = 13.dp, enabled = e.corners.size > 2) { e.hand.closeCorners() } }
                    else -> feather()
                }
            }
        }
        Tool.Line -> size()
        Tool.OutlineFill, Tool.Rectangle, Tool.Ellipse, Tool.Triangle, Tool.Polygon, Tool.Star, Tool.CustomShape -> {
            if (t == Tool.OutlineFill) opacity() else Hint("Drag on the picture to draw it")
        }
        Tool.Move -> {
            val m = e.move
            Choice("Snap", on = m.snap, side = 13.dp) { m.snap = !m.snap }
            Choice("Free", on = m.free, side = 13.dp) { m.free = !m.free; if (m.free) e.say("The next move lines up with nothing") }
            val box = m.shown?.box ?: m.boxNow()
            for (vertical in listOf(true, false)) {
                val at = box?.let { if (vertical) it.left else it.top }?.toDouble()
                PlaceField(e, if (vertical) "X" else "Y", at?.let { e.rulers.placeText(vertical, it) } ?: "–", Modifier.width(128.dp)) { typed ->
                    e.rulers.place(vertical, typed)?.let { m.place(vertical, it) } != null
                }
            }
            Hint("")
            for ((name, id) in listOf("Flip" to "edit.transform.flipHorizontal", "Turn" to "edit.transform.rotate90Cw")) Choice(name, side = 13.dp) { e.command(id) }
        }
        Tool.Ruler -> Hint("Drag from one place to another to measure")
        Tool.Hand, Tool.RotateView, Tool.Zoom -> {
            Hint(if (t == Tool.Hand) "Drag to move the view" else if (t == Tool.Zoom) "Slide up to zoom in, down to zoom out" else "Drag around the middle to turn the view")
            Choice("Fit", Modifier.width(96.dp)) { e.fit() }
            Choice("100%", Modifier.width(96.dp)) {
                val middle = Offset(e.view.screen.width / 2, e.view.screen.height / 2)
                e.view = e.view.pinched(middle, middle, 1 / e.view.scale, 0f)
                e.viewSettled()
            }
            Choice("Flip view", Modifier.width(110.dp)) { e.flipView() }
        }
        else -> Hint(t.label)
    }
}

@Composable
private fun RowScope.Hint(text: String) =
    Box(Modifier.weight(1f).heightIn(min = 48.dp).padding(horizontal = 12.dp), Alignment.CenterStart) { Label(text, colour = LocalPalette.current.secondary, lines = 2) }

@Composable
private fun RowScope.Joins(e: Editor) = Row(Modifier.weight(1.6f), Arrangement.spacedBy(6.dp)) {
    for (j in Join.entries) Choice(j.label, Modifier.weight(1f), on = e.join == j) { e.join = j }
}

@Composable
private fun RowScope.SelectionActions(e: Editor) = Row(Modifier.weight(.9f), Arrangement.spacedBy(6.dp)) {
    val on = e.picture?.hasSelection == true
    Choice("Invert", Modifier.weight(1f), enabled = on) { e.command("select.inverse") }
    Choice("Clear", Modifier.weight(1f), enabled = on) { e.command("select.deselect") }
}

@Composable
private fun Colours(e: Editor) {
    val names = listOf("First", "Second", "Third", "Fourth")
    e.colours.forEachIndexed { i, c ->
        Swatch(c, i == e.colourAt, "${names[i]} colour") { if (i == e.colourAt) { e.tab = PanelTab.Colour; e.panelShown = true } else e.useColour(i) }
    }
}

/** Size, colour and opacity at the edge of the picture while the bar below is away. */
@Composable
fun EdgeSliders(e: Editor, modifier: Modifier) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(22.dp)
    val s = e.now
    // The timeline leaves the picture less room.
    val tall = if (e.reel.on) 110.dp else 150.dp
    Column(
        modifier.width(60.dp).shade(24.dp, 6.dp, .45f, shape).clip(shape).background(p.panel).padding(top = 14.dp, bottom = 10.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally,
    ) {
        Upright("Size", px(s.size), s.size, Sizes, SIZE_CURVE, tall) { v -> e.set { copy(size = if (v < 10) number(v) else v.roundToInt().toFloat()) } }
        Swatch(e.colour, true, "Colour") { e.tab = PanelTab.Colour; e.panelShown = true }
        Upright("Opacity", "${s.opacity.roundToInt()}%", s.opacity, 1f..100f, 1f, tall) { v -> e.set { copy(opacity = v) } }
    }
}

private val KNOB = 12.dp

@Composable
private fun Upright(name: String, text: String, value: Float, range: ClosedFloatingPointRange<Float>, curve: Float, tall: Dp, onChange: (Float) -> Unit) {
    val p = LocalPalette.current
    val change by rememberUpdatedState(onChange)
    fun up(x: Float, e: Float) = kotlin.math.exp(kotlin.math.ln(x.toDouble().coerceAtLeast(1e-9)) * e).toFloat()
    val span = range.endInclusive - range.start
    val part = up((value - range.start) / span, 1 / curve).coerceIn(0f, 1f)
    Column(Modifier.semantics { contentDescription = name }, Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
        Label(text, size = 13, weight = FontWeight.SemiBold)
        Box(
            Modifier.size(48.dp, tall).pointerInput(range, curve) {
                awaitEachGesture {
                    fun put(y: Float) = change(range.start + span * up((1 - (y - KNOB.toPx()) / (size.height - 2 * KNOB.toPx())).coerceIn(0f, 1f), curve))
                    val down = awaitFirstDown()
                    put(down.position.y)
                    down.consume()
                    drag(down.id) { put(it.position.y); it.consume() }
                }
            }.drawBehind {
                val w = 6.dp.toPx()
                val x = (size.width - w) / 2
                val r = KNOB.toPx()
                val y = r + (size.height - 2 * r) * (1 - part)
                drawRoundRect(p.track, Offset(x, 0f), Size(w, size.height), CornerRadius(w / 2))
                drawRoundRect(p.fill, Offset(x, y), Size(w, size.height - y), CornerRadius(w / 2))
                drawCircle(p.knob, r, Offset(size.width / 2, y))
                drawCircle(p.fill, 10.5.dp.toPx(), Offset(size.width / 2, y), style = Stroke(3.dp.toPx()))
            },
        )
        Label(name, size = 13, colour = p.secondary)
    }
}

/** Eight shortcuts around the finger that was held still. */
@Composable
fun QuickRing(e: Editor) {
    val at = e.ring ?: return
    val p = LocalPalette.current
    class Item(val x: Int, val y: Int, val name: String, val icon: Icon, val act: () -> Unit)
    val items = listOf(
        Item(124, 26, "Undo", Lines.Undo2) { e.undo() },
        Item(198, 57, "Pick colour", Lines.Pipette) { e.pick(Tool.Eyedropper) },
        Item(229, 131, "Flip view", Lines.CaretsToAxisDashedHorizontal) { e.flipView() },
        Item(198, 205, "New layer", Lines.Layers3) { e.command("layer.new.layer") },
        Item(124, 236, "Last brush", Lines.Paintbrush) { e.toolBefore() },
        Item(50, 205, "Fit", Lines.Maximize) { e.fit() },
        Item(19, 131, "Copy layer", Lines.Copy) { e.command("layer.duplicate") },
        Item(50, 57, "Redo", Lines.Redo2) { e.redo() },
    )
    Box(Modifier.fillMaxSize()) {
        val density = LocalDensity.current
        val screen = e.view.screen
        val left: Dp
        val top: Dp
        with(density) {
            left = (at.x.toDp() - 160.dp).coerceIn(4.dp, maxOf(4.dp, screen.width.toDp() - 324.dp))
            top = (at.y.toDp() - 160.dp).coerceIn(4.dp, maxOf(4.dp, screen.height.toDp() - 324.dp))
        }
        Box(
            Modifier.offset(left, top).size(320.dp).shade(30.dp, 12.dp, .55f, androidx.compose.foundation.shape.CircleShape).semantics { contentDescription = "Quick ring" },
        ) {
            Canvas(Modifier.fillMaxSize()) {
                val u = 1.dp.toPx()
                drawCircle(p.panel.copy(alpha = .97f), 150 * u)
                flowRing(p.text, 150 * u, 7 * u, from = -20f, sweep = 310f)
                drawCircle(p.background, 62 * u)
                flowRing(p.text, 42 * u, 5 * u, from = -20f, sweep = 310f)
                drawCircle(e.colour, 30 * u)
            }
            for (i in items) Column(
                Modifier.offset(i.x.dp, i.y.dp).size(72.dp, 58.dp).clip(RoundedCornerShape(16.dp)).background(Color.Transparent)
                    .tap(i.name) { e.ring = null; i.act() },
                Arrangement.spacedBy(3.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
            ) {
                LineIcon(i.icon, p.text)
                Label(i.name, size = 12, weight = FontWeight.SemiBold, more = { copy(fontSize = androidx.compose.ui.unit.TextUnit(11.5f, androidx.compose.ui.unit.TextUnitType.Sp)) })
            }
        }
    }
}
