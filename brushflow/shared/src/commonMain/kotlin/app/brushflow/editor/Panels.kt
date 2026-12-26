package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import app.brushflow.engine.Layer
import app.brushflow.icons.Ground
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.icons.ToolIcon
import app.brushflow.icons.ToolIcons
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Picker
import app.brushflow.ui.Slider
import app.brushflow.ui.Tabs
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.Strong
import app.brushflow.ui.outline
import app.brushflow.ui.shade
import app.brushflow.ui.tap
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** The panel at the right of a tablet lying down. */
@Composable
fun SidePanel(e: Editor, links: EditorLinks, modifier: Modifier) {
    val p = LocalPalette.current
    // With a guide tool in hand the guides come first.
    val tabs = if (e.tool.group == Group.Guides || e.tool == Tool.Move && e.rulers.choice.rulers) listOf(PanelTab.Guides, PanelTab.Layers, PanelTab.Colour) else PanelTab.entries.take(4)
    val tab = if (e.tab in tabs) e.tab else PanelTab.Layers
    Column(
        modifier.clip(RoundedCornerShape(23.dp)).background(p.panel).padding(14.dp),
        Arrangement.spacedBy(12.dp),
    ) {
        if (e.pane != null) {
            PaneSide(e, links)
            return@Column
        }
        e.task?.let { t ->
            TaskPanel(e, t)
            return@Column
        }
        if (e.picture?.quickMask == true && !e.brushEditing) {
            Box(Modifier.height(36.dp).padding(start = 4.dp), Alignment.CenterStart) { Label("Quick Mask", size = 18, weight = Strong) }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(13.dp)) {
                QuickMaskPanel(e, links)
                QuickMaskLook(e)
            }
            return@Column
        }
        if (e.showsBrush) {
            BrushSettings(e, links)
            return@Column
        }
        if (e.showsTools) return@Column ToolSide(e)
        if (e.showsReel) return@Column ReelSide(e)
        Tabs(tabs, tab, Modifier.fillMaxWidth(), { it.label }) { e.tab = it }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(13.dp)) {
            when (tab) {
                PanelTab.Colour -> ColourPanel(e, links)
                PanelTab.Brushes -> BrushPanel(e, links)
                PanelTab.Adjust -> AdjustPanel(e)
                PanelTab.Guides -> GuidePanel(e)
                else -> {
                    LayerRows(e)
                    Heading("Selected layer")
                    LayerSettings(e)
                }
            }
        }
    }
}

/** The panel below the picture of an upright tablet: two columns. */
@Composable
fun WidePanel(e: Editor, links: EditorLinks) {
    if (e.pane != null) {
        WidePane(e, links)
        return
    }
    e.task?.let { t ->
        WideTaskPanel(e, t)
        return
    }
    if (e.picture?.quickMask == true && !e.brushEditing) {
        Row(Modifier.fillMaxSize(), Arrangement.spacedBy(18.dp)) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) { QuickMaskPanel(e, links) }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) { QuickMaskLook(e) }
        }
        return
    }
    if (e.showsBrush) {
        WideBrushSettings(e, links)
        return
    }
    if (e.showsTools) return WideTools(e)
    if (e.showsReel) return WideReel(e)
    Column(Modifier.fillMaxSize(), Arrangement.spacedBy(13.dp)) {
        Tabs(PanelTab.entries, e.tab, Modifier.fillMaxWidth(), { it.label }) { if (it == PanelTab.History) e.show(Pane.History) else e.tab = it }
        @Composable
        fun two(a: @Composable ColumnScope.() -> Unit, b: @Composable ColumnScope.() -> Unit) = Row(Modifier.weight(1f), Arrangement.spacedBy(18.dp)) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp), content = a)
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp), content = b)
        }
        when (e.tab) {
            PanelTab.Layers -> two({ LayerRows(e) }, { LayerSettings(e) })
            PanelTab.Colour -> two({ ColourPicker(e) }, { ColourMore(e, links) })
            PanelTab.Brushes -> two({ BrushList(e) }, { BrushUses(e, links) })
            PanelTab.Adjust -> two({ AdjustNow(e) }, { AdjustMore(e) })
            PanelTab.Guides ->
                if (e.guide.now.kind != null) two({ GuideKinds(e); GuideSettings(e) }, { GuideSwitches(e); GuideActions(e) })
                else two({ GuideSwitches(e) }, { GuideActions(e); DrawingGuides(e) })
            PanelTab.History -> Unit
        }
    }
}

// --- layers ---

val BlendModes = listOf(
    listOf("Normal", "Dissolve"),
    listOf("Darken", "Multiply", "Color Burn", "Linear Burn", "Darker Color"),
    listOf("Lighten", "Screen", "Color Dodge", "Linear Dodge (Add)", "Lighter Color"),
    listOf("Overlay", "Soft Light", "Hard Light", "Vivid Light", "Linear Light", "Pin Light", "Hard Mix"),
    listOf("Difference", "Exclusion", "Subtract", "Divide"),
    listOf("Hue", "Saturation", "Color", "Luminosity"),
)

@Composable
internal fun LayerSettings(e: Editor) {
    val l = e.picture?.active ?: return
    var choosing by remember { mutableStateOf(false) }
    var filling by remember { mutableStateOf(false) }
    // The slider shows the finger at once and the engine follows when it lifts.
    var opacity by remember(l.id, l.opacity) { mutableStateOf(l.opacity * 100) }
    Box {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Picker("Blend mode", l.blend, Modifier.weight(1f)) { choosing = true }
            Picker("Fill", "${(l.fill * 100).roundToInt()}%", Modifier.weight(1f)) { filling = true }
        }
        if (choosing) ChoiceList(BlendModes.flatten(), l.blend, { choosing = false }) { m -> e.props(l.id) { put("blend", m) } }
        if (filling) Floating({ filling = false }) {
            var fill by remember { mutableStateOf(l.fill * 100) }
            ValueSlider("Fill", fill, 0f..100f, Modifier.width(276.dp), onDone = { e.props(l.id) { put("fill", fill / 100) } }) { fill = it }
        }
    }
    ValueSlider("Opacity", opacity, 0f..100f, onDone = { e.props(l.id) { put("opacity", opacity / 100) } }) { opacity = it }
    val all = listOf<Triple<String, Boolean, () -> Unit>>(
        Triple("Alpha lock", l.alphaLocked) { e.command("layer.toggleLockTransparency") { put("layer", l.id) } },
        Triple("Clip below", l.clipped) { e.props(l.id) { put("clipped", !l.clipped) } },
        Triple("Mask", l.hasMask) { e.command(if (l.hasMask) "layer.layerMask.delete" else if (e.picture?.hasSelection == true) "layer.layerMask.revealSelection" else "layer.layerMask.revealAll") { put("layer", l.id) } },
        Triple("Reference", e.reference == l.id) { e.reference = if (e.reference == l.id) null else l.id },
        Triple("Layer style", false) { e.start(StyleTask(e)) },
        Triple("Add layer", false) { e.command("layer.new.layer") },
    )
    // Held, two of them open the page with all their kinds.
    val more = mapOf("Mask" to LayerTab.Masks, "Add layer" to LayerTab.New)
    Grid(all, 2) { (name, on, act), m -> Choice(name, m, on, icon = if (name == "Add layer") Lines.Plus else null, onLong = more[name]?.let { { e.layerActions = it } }, onTap = act) }
    if (l.smart) Choice("Smart object", Modifier.fillMaxWidth(), icon = Lines.Box) { e.show(Pane.Smart) }
}

// --- lists that float ---

@Composable
fun Floating(close: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(20.dp)
    Popup(onDismissRequest = close, properties = PopupProperties(focusable = true)) {
        Column(
            Modifier.padding(8.dp).shade(34.dp, 10.dp, .6f, shape).clip(shape).background(p.panel).border(1.dp, p.control, shape).padding(8.dp),
            content = content,
        )
    }
}

@Composable
fun ChoiceList(all: List<String>, now: String, close: () -> Unit, pick: (String) -> Unit) = Floating(close) {
    val p = LocalPalette.current
    Column(Modifier.width(276.dp).heightIn(max = 460.dp).verticalScroll(rememberScrollState())) {
        for (m in all) Row(
            Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(14.dp)).background(if (m == now) p.selectedRow else Color.Transparent)
                .tap { close(); pick(m) }.padding(horizontal = 12.dp),
            Arrangement.SpaceBetween, Alignment.CenterVertically,
        ) {
            Label(m, weight = FontWeight.SemiBold)
            if (m == now) LineIcon(Lines.Check, p.text, 18.dp)
        }
    }
}

// --- brushes ---

/** A brush of the engine's library under the name the design gives it. */
class BrushKind(val name: String, val preset: String, val art: List<Art> = emptyList())

/** One line of a brush's picture in the list, on a 148 × 50 field. */
class Art(val path: String, val width: Float = 0f, val alpha: Float = 1f, val dash: FloatArray? = null, val round: Boolean = false, val down: Float = 0f)

private const val WAVE = "M8 34C30 10 52 12 74 26s44 10 66-14"

private fun spots(vararg v: Double) = Art(v.toList().chunked(3).joinToString("") { (x, y, r) -> "M${x - r} ${y}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0z" })

private val soft = listOf(22f, 18f, 14f, 10f, 6f).map { Art(WAVE, it, .14f, round = true) }
private val pencil = listOf(Art(WAVE, 5f, dash = floatArrayOf(1.5f, 1.3f)))
private val ink = listOf(Art("M8 36C30 10 52 12 74 27s44 9 66-15C120 40 96 46 70 36S30 18 8 36z"))
private val chalk = listOf(Art(WAVE, 13f, dash = floatArrayOf(2f, 1.6f)), Art(WAVE, 6f, dash = floatArrayOf(7f, 1f)))
private val bristle = listOf(-7f to .6f, -3.6f to 1f, 0f to .75f, 3.6f to 1f, 7f to .6f).map { (y, a) -> Art(WAVE, 2.6f, a, down = y) }
private val wet = listOf(Art(WAVE, 19f, .38f, round = true), Art(WAVE, 12f, .28f, round = true))
private val flat = listOf(Art(WAVE, 15f, .8f))
private val line = listOf(Art(WAVE, 4f, round = true))
private val spatter = listOf(
    spots(
        8.0, 26.0, 2.2, 15.0, 34.0, 3.8, 23.0, 38.0, 5.4, 30.0, 35.0, 3.0, 38.0, 28.0, 4.6, 45.0, 19.0, 2.2, 52.0, 14.0, 3.8, 60.0, 16.0, 5.4,
        67.0, 23.0, 3.0, 75.0, 31.0, 4.6, 82.0, 37.0, 2.2, 89.0, 37.0, 3.8, 97.0, 31.0, 5.4, 104.0, 22.0, 3.0, 112.0, 15.0, 4.6, 119.0, 14.0, 2.2,
        126.0, 20.0, 3.8, 134.0, 28.0, 5.4, 141.0, 36.0, 3.0,
    ),
)

val BrushShelves: List<Pair<String, List<BrushKind>>> = listOf(
    "Painting" to listOf(
        BrushKind("Ink pen", "Ink Pen", ink), BrushKind("Pencil", "Soft Pencil", pencil), BrushKind("Oil bristle", "Oil Bristle", bristle),
        BrushKind("Watercolour", "Watercolor Wet Edges", wet), BrushKind("Chalk", "Chalk", chalk), BrushKind("Soft airbrush", "Airbrush Soft", soft),
        BrushKind("Marker", "Gouache Flat", flat), BrushKind("Spatter", "Spatter", spatter),
    ),
    "Drawing" to listOf(
        BrushKind("Hard pencil", "Hard Pencil", pencil), BrushKind("Charcoal", "Charcoal", chalk), BrushKind("Pastel", "Pastel", chalk),
        BrushKind("Wax crayon", "Wax Crayon", chalk), BrushKind("Dry bristle", "Dry Bristle", bristle), BrushKind("Hard round", "Hard Round", flat),
        BrushKind("Soft round", "Soft Round", soft), BrushKind("Large soft round", "Soft Round Large", soft),
    ),
    "Inking" to listOf(
        BrushKind("Fine line", "Hard Round Fine", line), BrushKind("Calligraphy", "Calligraphy Flat", ink), BrushKind("Watercolour wash", "Watercolor Wash", wet),
        BrushKind("Watercolour detail", "Watercolor Detail", wet), BrushKind("Watercolour salt", "Watercolor Salt", spatter), BrushKind("Ink wash sponge", "Ink Wash Sponge", wet),
    ),
    "Texture" to listOf(
        BrushKind("Rake", "Rake", bristle), BrushKind("Stipple", "Stipple", spatter), BrushKind("Sponge", "Sponge Texture", spatter),
        BrushKind("Canvas", "Canvas Texture", chalk), BrushKind("Halftone dots", "Halftone Dots", spatter), BrushKind("Grain", "Dual Grain", chalk),
        BrushKind("Confetti", "Confetti", spatter), BrushKind("Foliage", "Foliage", spatter), BrushKind("Grass", "Grass", bristle), BrushKind("Sparkle", "Sparkle", spatter),
    ),
)

@Composable
private fun BrushPanel(e: Editor, links: EditorLinks) {
    BrushList(e)
    BrushUses(e, links)
}

@Composable
internal fun BrushList(e: Editor) {
    val shelves = BrushShelves + ("Yours" to e.book.own.map { BrushKind(it, it, flat) })
    val now = e.of(if (e.whole(e.inHand) || e.inHand in Borrowing) e.inHand else Tool.Brush).brush
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
        for ((name, _) in shelves) Choice(name, on = name == e.shelf, side = 14.dp) { e.shelf = name }
    }
    val brushes = shelves.first { it.first == e.shelf }.second
    if (brushes.isEmpty()) Label("Brushes you import or save show here.", colour = LocalPalette.current.secondary, lines = 3)
    Grid(brushes, 2) { b, m -> BrushCell(b, b.preset == now, m) { e.useBrush(b) } }
}

@Composable
internal fun BrushCell(b: BrushKind, on: Boolean, modifier: Modifier, onTap: () -> Unit) {
    val p = LocalPalette.current
    val ink = if (on) p.onAccent else p.text
    Column(
        modifier.clip(RoundedCornerShape(16.dp)).background(if (on) p.accent else p.control).tap(b.name, onTap = onTap)
            .padding(start = 10.dp, end = 10.dp, top = 10.dp, bottom = 8.dp),
    ) {
        val icon = remember(b.name) { b.art.map { app.brushflow.icons.Mark(it.path) to it } }
        Canvas(Modifier.fillMaxWidth().height(44.dp)) { brushArt(icon, ink) }
        Label(b.name, Modifier.padding(top = 1.dp, bottom = 1.dp), weight = FontWeight.SemiBold, colour = ink)
    }
}

@Composable
internal fun BrushUses(e: Editor, links: EditorLinks, buttons: Boolean = true) {
    Heading("Use this brush to")
    val p = LocalPalette.current
    val uses = listOf(
        Triple("Paint", ToolIcons.Brush, Tool.Brush), Triple("Smudge", ToolIcons.Smudge, Tool.Smudge), Triple("Erase", ToolIcons.Erase, Tool.Eraser),
        Triple("Select", ToolIcons.SelBrush, Tool.SelectionBrush), Triple("Mask", ToolIcons.Mask, Tool.QuickMask), Triple("Heal", ToolIcons.Heal, Tool.SpotHealing),
    )
    Grid(uses, 6, 4.dp) { (name, icon, t), m ->
        val mask = e.picture?.quickMask == true
        val on = if (t == Tool.QuickMask) mask else !mask && e.tool == t
        val ink = if (on) p.onAccent else p.text
        Column(
            m.height(58.dp).clip(RoundedCornerShape(14.dp)).background(if (on) p.accent else p.control).tap(name) {
                if ((t == Tool.QuickMask) != mask) e.command("select.editInQuickMaskMode") { put("on", !mask) }
                when (t) {
                    Tool.SelectionBrush -> e.pick(t)
                    Tool.QuickMask -> e.brushTo(Tool.Brush)
                    else -> e.brushTo(t)
                }
            }.padding(top = 6.dp),
            Arrangement.spacedBy(3.dp), Alignment.CenterHorizontally,
        ) {
            ToolIcon(icon, ink, 25.dp, ground = if (on) Ground.Active else Ground.Panel)
            Label(name, Modifier.wrapContentWidth(unbounded = true), size = 12, weight = FontWeight.SemiBold, colour = ink)
        }
    }
    if (buttons) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Choice("Import", Modifier.weight(1f), icon = Lines.Download, onTap = links.importBrush)
        Choice("Edit brush", Modifier.weight(1f), icon = Lines.SlidersHorizontal) {
            if (!e.inHand.hasBrush) e.pick(Tool.Brush)
            e.brushTab = BrushTab.Settings
            e.brushEditing = true
        }
    }
}
