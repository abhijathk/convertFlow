package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.unit.dp
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Tabs
import app.brushflow.ui.Toggle
import app.brushflow.ui.tap
import androidx.compose.ui.text.font.FontWeight
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

enum class BrushTab { Settings, Library, Presets }

/** Whether the panel shows the settings of the brush in hand instead of the layers and the rest. */
val Editor.showsBrush get() = brushEditing && task == null && inHand.hasBrush && picture != null

/** The name of a brush as the design has it. */
fun brushName(preset: String?): String = if (preset == null) "Round brush" else BrushShelves.firstNotNullOfOrNull { (_, all) -> all.firstOrNull { it.preset == preset }?.name } ?: preset

fun shelfOf(preset: String?) = BrushShelves.firstOrNull { (_, all) -> all.any { it.preset == preset } }?.first

@Composable
private fun Editor.form(): BrushForm? {
    val t = inHand
    val s = of(t)
    return book.look(s)?.let { BrushForm(s, it, 12.dp) { change -> set(t, change) } }
}

@Composable
private fun BrushTabs(e: Editor) = Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
    IconButton(Lines.ChevronLeft, "Back to the layers", ground = LocalPalette.current.control) { e.brushEditing = false }
    Tabs(BrushTab.entries, e.brushTab, Modifier.weight(1f)) { e.brushTab = it }
}

/** The settings of the brush in hand, beside the picture, so each change can be tried at once. */
@Composable
fun ColumnScope.BrushSettings(e: Editor, links: EditorLinks) {
    BrushTabs(e)
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(13.dp)) {
        when (e.brushTab) {
            BrushTab.Settings -> {
                Strip(e)
                e.form()?.let { Shape(e, it); Dynamics(e, it) }
                BrushUses(e, links, false)
                Keeping(e, links)
            }
            BrushTab.Library -> BrushList(e)
            BrushTab.Presets -> { Kits(e); Groups(e) }
        }
    }
}

/** The same upright, in two columns. */
@Composable
fun WideBrushSettings(e: Editor, links: EditorLinks) = Column(Modifier.fillMaxSize(), Arrangement.spacedBy(13.dp)) {
    BrushTabs(e)
    @Composable
    fun two(a: @Composable ColumnScope.() -> Unit, b: @Composable ColumnScope.() -> Unit) = Row(Modifier.weight(1f), Arrangement.spacedBy(18.dp)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp), content = a)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp), content = b)
    }
    when (e.brushTab) {
        BrushTab.Settings -> {
            val f = e.form()
            two({ Strip(e); f?.let { Shape(e, it) } }, { f?.let { Dynamics(e, it) }; BrushUses(e, links, false); Keeping(e, links) })
        }
        BrushTab.Library -> two({ BrushList(e) }, { BrushUses(e, links, false); Keeping(e, links) })
        BrushTab.Presets -> two({ Kits(e) }, { Groups(e) })
    }
}

@Composable
private fun Strip(e: Editor) {
    val p = LocalPalette.current
    val t = e.inHand
    val s = e.of(t)
    BrushPad(e, t, s, "Preview of the brush", Modifier.fillMaxWidth().height(64.dp).clip(RoundedCornerShape(16.dp)).background(p.control)) { at ->
        val d = at.height / 64f
        val size = (s.size * d).coerceIn(4 * d, 28 * d)
        listOf(PadStroke(wave(28 * d, at.width - 28 * d, at.height / 2f, 13 * d, s.taper, size), p.text, size))
    }
}

@Composable
private fun Shape(e: Editor, f: BrushForm) {
    val t = e.inHand
    val s = f.s
    f.Number("Size", s.size, Sizes, ::px, SIZE_CURVE) { v -> f.change { copy(size = if (v < 10) number(v) else v.roundToInt().toFloat()) } }
    if (e.whole(t) && (t != Tool.Eraser || s.brush != null)) f.Part("Hardness", "hardness")
    else f.Number("Hardness", s.hardness, 0f..100f, { "${it.roundToInt()}%" }) { v -> f.change { copy(hardness = v) } }
    f.Part("Spacing", "spacing", 1f, 300f, 2f)
    if (e.whole(t)) {
        f.Number("Angle", f.v.number("angle"), -180f..180f, degrees) { f.set("angle", it.roundToInt().toFloat()) }
        f.Part("Roundness", "roundness", 1f)
    }
    f.Part("Flow", "flow", 1f)
}

@Composable
private fun Dynamics(e: Editor, f: BrushForm) {
    val t = e.inHand
    if (!e.whole(t)) {
        Label("${t.label} paints with a round tip, so it has no dynamics. Pick a brush from the library to give it one.", colour = LocalPalette.current.secondary, lines = 3)
        return
    }
    val v = f.v
    Heading("Dynamics")
    Column(verticalArrangement = Arrangement.spacedBy(13.dp)) {
        f.Flag("Shape Dynamics", "shapeDynamics.enabled")
        f.Flag("Scattering", "scattering.enabled")
        f.Flag("Texture", "texture.enabled")
        f.Flag("Dual Brush", "dualBrush.enabled")
        f.Flag("Colour Dynamics", "colorDynamics.enabled")
        f.Flag("Transfer", "transfer.enabled")
        f.Flag("Brush Pose", "pose.enabled")
        f.Flag("Noise", "noise")
        Toggle("Smoothing", f.s.smoothing > 0) { on -> f.change { copy(smoothing = if (on) 40f else 0f) } }
        f.Flag("Protect Texture", "protectTexture")
    }
    Heading("Pen")
    Column(verticalArrangement = Arrangement.spacedBy(13.dp)) {
        @Composable
        fun follows(name: String, path: String, control: String, off: String) {
            val on = v.on("${path.substringBefore('.')}.enabled") && v.word("$path.control") == control
            Toggle(name, on) { f.put("$path.control" to JsonPrimitive(if (it) control else off)) }
        }
        follows("Pressure changes size", "shapeDynamics.size", "penPressure", "off")
        follows("Tilt changes angle", "shapeDynamics.angle", "penTilt", "off")
        follows("Pressure changes opacity", "transfer.opacity", "penPressure", "off")
    }
}

/** Where a brush goes when it is right. */
@Composable
private fun Keeping(e: Editor, links: EditorLinks) {
    Heading("Presets")
    val t = e.inHand
    val s = e.of(t)
    val lent = if (e.whole(t)) s else e.of(Tool.Brush)
    var naming by remember { mutableStateOf<String?>(null) }
    val all = listOf<Triple<String, Boolean, () -> Unit>>(
        Triple("Open in Brush studio", true) { e.studio = BrushStudio(e, if (t in WholeBrush) t else Tool.Brush, lent) },
        Triple("Define Brush Preset", true) { naming = "brush" },
        Triple("Define Pattern", true) { naming = "pattern" },
        Triple("Tool Presets", true) { e.brushTab = BrushTab.Presets },
        Triple("Import", true, links.importBrush),
        Triple("Export", lent.brush != null) { lent.brush?.let(links.exportBrush) },
    )
    Grid(all, 2) { (name, can, act), m -> Choice(name, m, enabled = can, size = 13, onTap = act) }
    when (naming) {
        "brush" -> NameWindow("Define Brush Preset", "The picture, or the part of it that is selected, becomes the tip.", "My brush", { naming = null }) { name ->
            e.command("edit.defineBrushPreset", { e.book.read(); withContext(Dispatchers.Main) { e.say("$name is in your brushes") } }) { put("name", name) }
        }
        "pattern" -> NameWindow("Define Pattern", "The picture, or the part of it that is selected, becomes a pattern.", "My pattern", { naming = null }) { name ->
            e.command("edit.definePattern", { e.book.read(); withContext(Dispatchers.Main) { e.say("$name is in your patterns") } }) { put("name", name) }
        }
    }
}

/** Asks for a name. */
@Composable
fun NameWindow(title: String, about: String, start: String, close: () -> Unit, yes: String = "Save", act: (String) -> Unit) = Window(title, close) {
    var name by remember { mutableStateOf(start) }
    fun done() { if (name.isNotBlank()) act(name.trim()) }
    if (about.isNotEmpty()) Label(about, colour = LocalPalette.current.secondary, lines = 4)
    Field(name, "Name", Modifier.fillMaxWidth(), onDone = { close(); done() }) { name = it }
    WindowButtons(yes, close, ::done)
}

/** A line in a list that can be taken in hand, with its buttons at the right. */
@Composable
private fun Line(name: String, below: String, on: Boolean, onTap: () -> Unit, more: @Composable () -> Unit = {}) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (on) p.selectedRow else p.panel).tap(name, onTap = onTap)
            .padding(start = 12.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(vertical = 6.dp), Arrangement.spacedBy(3.dp)) {
            Label(name, weight = FontWeight.SemiBold)
            if (below.isNotEmpty()) Label(below, size = 13, colour = p.secondary)
        }
        more()
    }
}

/** Tools the user kept with their settings. */
@Composable
private fun Kits(e: Editor) {
    var naming by remember { mutableStateOf(false) }
    val t = e.inHand
    Heading("Tool presets")
    if (e.book.kits.isEmpty()) Label("Keep a tool with its brush and settings to get it back in one tap.", colour = LocalPalette.current.secondary, lines = 3)
    Column {
        for (k in e.book.kits) Line(k.name, k.tool.label, k.tool == t && k.settings == e.of(t), { e.useKit(k) }) {
            IconButton(Lines.Trash, "Delete ${k.name}") { e.book.dropKit(k) }
        }
    }
    Choice("Keep ${t.label} as it is", Modifier.fillMaxWidth(), icon = Lines.Plus) { naming = true }
    if (naming) NameWindow("Keep this tool", "", "${brushName(e.of(t).brush)}, ${px(e.of(t).size)}", { naming = false }) { e.book.keepKit(ToolPreset(it, t, e.of(t))) }
}

/** Every brush there is, in the engine's groups. */
@Composable
private fun Groups(e: Editor) {
    val now = e.of(if (e.whole(e.inHand)) e.inHand else Tool.Brush).brush
    var renaming by remember { mutableStateOf<String?>(null) }
    for ((group, names) in e.book.groups) {
        Heading(group)
        Column {
            for (n in names) Line(brushName(n), "", n == now, { e.useBrush(BrushKind(brushName(n), n)) }) {
                if (n in e.book.own) {
                    IconButton(Lines.Pencil, "Rename $n") { renaming = n }
                    IconButton(Lines.Trash, "Delete $n") { e.book.delete(n) }
                } else if (n == now) LineIcon(Lines.Check, LocalPalette.current.text, 18.dp)
            }
        }
    }
    renaming?.let { old -> NameWindow("Rename brush", "", old, { renaming = null }, "Rename") { if (it != old) e.book.rename(old, it) } }
}
