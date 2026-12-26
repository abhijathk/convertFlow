package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Picker
import app.brushflow.ui.Strong
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** Groups whose tools share a panel of their own. It opens with the tool and leaves for the layers with the arrow. */
val Editor.showsTools get() = toolsOpen && task == null && pane == null && picture?.quickMask != true && tool.group in Panelled

private val Panelled = setOf(Group.Select, Group.Heal, Group.Smudge)

@Composable
private fun Head(e: Editor) = Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
    IconButton(Lines.ChevronLeft, "Back to the layers", ground = LocalPalette.current.control) { e.toolsOpen = false }
    Label(if (e.tool.group == Group.Heal) "Retouch" else e.tool.group.label, size = 18, weight = Strong)
}

@Composable
fun ColumnScope.ToolSide(e: Editor) {
    Head(e)
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(13.dp)) {
        ToolFirst(e)
        ToolSecond(e)
    }
}

@Composable
fun WideTools(e: Editor) = Column(Modifier.fillMaxSize(), Arrangement.spacedBy(13.dp)) {
    if (e.tool.group == Group.Select) return@Column WideSelect(e)
    Head(e)
    Row(Modifier.weight(1f), Arrangement.spacedBy(18.dp)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) { ToolFirst(e) }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) { ToolSecond(e) }
    }
}

@Composable
private fun ToolFirst(e: Editor) = when (e.tool.group) {
    Group.Select -> SelectWork(e)
    Group.Heal -> RetouchTools(e)
    else -> SmudgeTools(e)
}

@Composable
private fun ToolSecond(e: Editor) = when (e.tool.group) {
    Group.Select -> SelectMore(e)
    Group.Heal -> RetouchMore(e)
    else -> SmudgeMore(e)
}

@Composable
private fun Tools(e: Editor, columns: Int, vararg all: Tool) =
    Grid(all.toList(), columns) { t, m -> Choice(t.label, m, on = e.tool == t, side = if (columns > 2) 2.dp else 8.dp) { e.pick(t); e.toolsOpen = true } }

/** Whether strokes keep to the drawing guide. Without a guide it opens them. */
@Composable
private fun FollowGuide(e: Editor, what: Steered, m: Modifier) {
    val g = e.guide.now
    val on = g.kind != null && g.assist && what in g.steers
    Choice("Follow a guide", m, on = on, new = true) {
        if (g.kind == null) {
            e.guide.set { copy(steers = steers + what, assist = true) }
            e.pick(Tool.Perspective)
            e.say("Pick a guide, then go back to the tool")
        } else e.guide.set { if (on) copy(steers = steers - what) else copy(steers = steers + what, assist = true) }
    }
}

/** The brush a tool borrows from the library, and whether it keeps to the guide. */
@Composable
private fun Tip(e: Editor) {
    val s = e.now
    Grid(listOf(true, false), 2) { brush, m ->
        if (brush) Choice(if (s.brush != null) brushName(s.brush) else "Any brush in the library", m, on = s.brush != null, new = true) { e.tab = PanelTab.Brushes; e.toolsOpen = false }
        else FollowGuide(e, Steered.Brush, m)
    }
    if (s.brush != null) Choice("Back to the round tip", Modifier.fillMaxWidth()) { e.set { copy(brush = null, edits = JsonObject(emptyMap()), taper = Taper()) } }
}

// --- the engine's own settings of a tool ---

internal fun Editor.more(name: String) = now.more[name] as? JsonPrimitive
internal fun Editor.more(name: String, v: JsonElement?) = set { copy(more = if (v == null) JsonObject(more - name) else JsonObject(more + (name to v))) }

@Composable
private fun MoreFlag(e: Editor, label: String, name: String, start: Boolean) {
    val on = e.more(name)?.content?.toBoolean() ?: start
    Toggle(label, on) { e.more(name, JsonPrimitive(it)) }
}

@Composable
private fun MoreChoice(e: Editor, label: String, name: String, start: String, all: List<String>, m: Modifier) =
    ChoicePicker(label, e.more(name)?.content ?: start, all, m) { e.more(name, JsonPrimitive(it)) }

private val SmudgeModes = listOf("normal", "darken", "lighten", "hue", "saturation", "color", "luminosity")

// --- smudge, blur, sharpen, dodge, burn and sponge ---

@Composable
private fun SmudgeTools(e: Editor) {
    val t = e.tool
    val s = e.of(t)
    Heading("Focus and tone")
    Tools(e, 3, *Group.Smudge.tools.toTypedArray())
    if (t == Tool.Smudge) {
        Heading("Smudge with")
        Grid(BrushShelves.first().second, 2) { b, m -> BrushCell(b, b.preset == s.brush, m) { e.useBrush(b) } }
    }
}

@Composable
private fun SmudgeMore(e: Editor) {
    val t = e.tool
    val s = e.of(t)
    when (t) {
        Tool.Smudge -> {
            Heading("Mixing")
            if (s.brush != null) {
                ValueSlider("Paint on the brush", s.load, 0f..100f) { v -> e.set { copy(load = v) } }
                ValueSlider("Wetness", s.wet, 0f..100f) { v -> e.set { copy(wet = v) } }
            } else Hollow("Pick a brush above to smudge with its tip, with paint and wetness. Without one the tip is round.")
            if (s.brush == null) MoreFlag(e, "Finger painting", "fingerPainting", false)
            Toggle("Sample all layers", s.allLayers) { e.set { copy(allLayers = it) } }
            if (s.brush == null) MoreChoice(e, "Mode", "mode", "normal", SmudgeModes, Modifier.fillMaxWidth())
        }
        Tool.Blur, Tool.Sharpen -> {
            Heading(t.label)
            Toggle("Sample all layers", s.allLayers) { e.set { copy(allLayers = it) } }
            if (t == Tool.Sharpen) MoreFlag(e, "Protect detail", "protectDetail", true)
            MoreChoice(e, "Mode", "mode", "normal", SmudgeModes, Modifier.fillMaxWidth())
        }
        Tool.Dodge, Tool.Burn, Tool.Sponge -> {
            Heading("Dodge and burn")
            if (t == Tool.Sponge) {
                MoreChoice(e, "Sponge", "mode", "desaturate", listOf("saturate", "desaturate"), Modifier.fillMaxWidth())
                MoreFlag(e, "Protect colours", "vibrance", true)
            } else {
                MoreChoice(e, "Range", "range", "midtones", listOf("shadows", "midtones", "highlights"), Modifier.fillMaxWidth())
                MoreFlag(e, "Protect tones", "protectTones", true)
            }
        }
        else -> Unit
    }
    Heading("Brush tip")
    if (s.brush == null) ValueSlider("Hardness", s.hardness, 0f..100f) { v -> e.set { copy(hardness = v) } }
    Tip(e)
}

// --- heal, copy and fill ---

@Composable
private fun RetouchTools(e: Editor) {
    Heading("Heal")
    Tools(e, 2, *Group.Heal.tools.take(6).toTypedArray())
    Heading("Copy")
    Tools(e, 2, Tool.CloneStamp, Tool.PatternStamp)
    if (e.tool == Tool.CloneStamp || e.tool == Tool.HealingBrush && e.more("sourceMode")?.content != "pattern") Sources(e)
}

@Composable
private fun Sources(e: Editor) {
    Heading("Clone Source")
    val list = e.told("cloneSource.list")
    val at = list?.word("active")?.toIntOrNull() ?: 0
    val s = list.rows("sources").getOrNull(at)
    val off = (s?.get("offset") as? JsonArray)?.map { it.jsonPrimitive.float.roundToInt() }
    fun set(name: String, v: Float) = e.command("cloneSource.set") { put("index", at); put(name, v) }
    Pairs(
        { m -> ChoicePicker("Source", "$at", (0..4).map { "$it" }, m, { "${it.toInt() + 1} of 5" }) { i -> e.command("cloneSource.select", { withContext(Dispatchers.Main) { e.hand.slot(i.toInt()) } }) { put("index", i.toInt()) } } },
        { m ->
            Picker("Offset", off?.let { "${it[0]}, ${it[1]} px" } ?: "Not set", m) {
                e.hand.newSource()
                e.say("Tap where to copy from")
            }
        },
        { m -> NumberField("Scale", s?.number("width") ?: 100f, m, "%") { set("width", it) } },
        { m -> NumberField("Rotation", s?.number("rotation") ?: 0f, m, "°") { set("rotation", it) } },
    )
    val o = list?.get("overlay") as? JsonObject
    Toggle("Show overlay", o?.on("show") == true) { on -> e.command("cloneSource.overlay") { put("show", on) } }
    MoreFlag(e, "Aligned", "aligned", true)
}

@Composable
private fun RetouchMore(e: Editor) {
    val t = e.tool
    val s = e.of(t)
    val modes = listOf("normal", "replace", "multiply", "screen", "darken", "lighten", "color", "luminosity")
    when (t) {
        Tool.SpotHealing -> {
            Heading("How it heals")
            Pairs(
                { m -> MoreChoice(e, "Type", "type", "contentAware", listOf("contentAware", "createTexture", "proximityMatch"), m) },
                { m -> MoreChoice(e, "Mode", "mode", "normal", modes, m) },
            )
            Toggle("Sample all layers", s.allLayers) { e.set { copy(allLayers = it) } }
        }
        Tool.Remove -> {
            Heading("How it removes")
            Toggle("Sample all layers", s.allLayers) { e.set { copy(allLayers = it) } }
            MoreFlag(e, "Close loops", "closeLoops", true)
            MoreFlag(e, "On a new layer", "newLayer", false)
        }
        Tool.HealingBrush, Tool.CloneStamp -> {
            Heading("What it copies")
            Pairs(
                { m -> MoreChoice(e, "Sample", "sampleLayer", "current", listOf("current", "currentAndBelow", "all"), m) },
                { m -> MoreChoice(e, "Mode", "mode", "normal", modes - "replace", m) },
            )
            if (t == Tool.HealingBrush) Toggle("Texture from a pattern", e.more("sourceMode")?.content == "pattern") { e.more("sourceMode", JsonPrimitive(if (it) "pattern" else "sampled")) }
        }
        Tool.Patch, Tool.ContentAwareMove -> {
            val patch = t == Tool.Patch
            Heading(if (patch) "How it patches" else "How it moves")
            Hollow(if (patch) "Draw around the spot, then drag it to a good place." else "Draw around a thing, then drag it to its new place.")
            if (patch) Grid(listOf("source" to "Mend this spot", "destination" to "Copy it there"), 2) { (id, name), m ->
                Choice(name, m, on = (e.more("mode")?.content ?: "source") == id) { e.more("mode", JsonPrimitive(id)) }
            } else Grid(listOf("move" to "Move", "extend" to "Copy"), 2) { (id, name), m ->
                Choice(name, m, on = (e.more("mode")?.content ?: "move") == id) { e.more("mode", JsonPrimitive(id)) }
            }
            if (patch) MoreFlag(e, "Content-aware", "contentAware", false)
            if (!patch || e.more("contentAware")?.content == "true") {
                fun amount(name: String, start: Float) = e.more(name)?.float ?: start
                ValueSlider("Structure", amount("structure", 4f), 1f..7f, text = { "${it.roundToInt()}" }) { e.more("structure", JsonPrimitive(it.roundToInt())) }
                ValueSlider("Colour", amount("color", 0f), 0f..10f, text = { "${it.roundToInt()}" }) { e.more("color", JsonPrimitive(it.roundToInt())) }
                MoreFlag(e, "Sample all layers", "sampleAllLayers", false)
            } else {
                ValueSlider("Diffusion", e.more("diffusion")?.float ?: 5f, 1f..7f, text = { "${it.roundToInt()}" }) { e.more("diffusion", JsonPrimitive(it.roundToInt())) }
            }
        }
        Tool.RedEye -> {
            Heading("Red eye")
            Hollow("Tap a red pupil.")
            ValueSlider("Pupil size", e.more("pupilSize")?.float ?: 50f, 1f..100f) { e.more("pupilSize", JsonPrimitive(it.roundToInt())) }
            ValueSlider("Darken", e.more("darken")?.float ?: 50f, 0f..100f) { e.more("darken", JsonPrimitive(it.roundToInt())) }
        }
        Tool.PatternStamp -> {
            Heading("Pattern")
            ValueSlider("Scale", e.more("scale")?.float ?: 100f, 1f..1000f, curve = 3f) { e.more("scale", JsonPrimitive(it.roundToInt())) }
            ValueSlider("Angle", e.more("angle")?.float ?: 0f, -180f..180f, text = { "${it.roundToInt()}°" }) { e.more("angle", JsonPrimitive(it.roundToInt())) }
            MoreFlag(e, "Aligned", "aligned", true)
            MoreFlag(e, "Impressionist", "impressionist", false)
            Choice("Choose a pattern", Modifier.fillMaxWidth()) { e.show(Pane.Patterns) }
        }
        else -> Unit
    }
    if (t.reach == Reach.Stroke) {
        Heading("Brush tip")
        Tip(e)
    }
    Heading("Fill")
    val can = e.can()
    Acts(
        2, *listOf("Content-Aware Fill" to "edit.contentAwareFill", "Content-Aware Scale" to "edit.contentAwareScale", "Fill" to "edit.fill")
            .map { (name, id) -> Act(name, can(id)) { e.menu(id) } }.toTypedArray(),
    )
}

// --- selections ---

@Composable
private fun SelectWork(e: Editor) {
    val can = e.can()
    fun run(name: String, id: String) = Act(name, can(id) || id.isEmpty()) { e.menu(id) }
    fun now(name: String, id: String) = Act(name, can(id)) { e.command(id) { if (id == "select.subject" || id == "select.sky") put("mode", e.join.id) } }
    Heading("Quick selections")
    Acts(
        2, now("Subject", "select.subject"), now("Sky", "select.sky"), run("Colour Range", "select.colorRange"), run("Focus Area", "select.focusArea"),
        Act("Select and Mask", e.picture?.hasSelection == true) { e.start(RefineTask(e)) }, now("Edit in Quick Mask Mode", "select.editInQuickMaskMode"),
    )
    Heading("Selection")
    Grid(Join.entries, 4) { j, m -> Choice(j.label, m, on = e.join == j, side = 2.dp) { e.join = j } }
    Acts(
        2, now("All", "select.all"), now("Deselect", "select.deselect"), now("Reselect", "select.reselect"), now("Inverse", "select.inverse"), now("Grow", "select.grow"),
        now("Similar", "select.similar"), run("Transform Selection", "select.transformSelection"), now("Convert to Shape", "select.convertToShape"),
    )
    EdgeWays(e)
}

@Composable
private fun EdgeWays(e: Editor) {
    Heading("Draw the edge with")
    Grid(listOf(0, 1, 2, 3), 2) { i, m ->
        when (i) {
            0 -> Choice("Brush library", m, new = true) {
                e.command("select.editInQuickMaskMode") { put("on", true) }
                e.pick(Tool.Brush)
                e.tab = PanelTab.Brushes
                e.say("Paint the selection with any brush, then tap Done")
            }
            1 -> FollowGuide(e, Steered.Select, m)
            2 -> Choice("Hold to snap", m, on = e.snapsOutline, new = true) { e.snapsOutline = !e.snapsOutline }
            else -> Choice("Drag threshold", m, on = e.wandSlides, new = true) { e.wandSlides = !e.wandSlides }
        }
    }
}

/** The same on an upright tablet, what is used most first. */
@Composable
private fun ColumnScope.WideSelect(e: Editor) {
    val can = e.can()
    fun run(name: String, id: String) = Act(name, can(id)) { e.menu(id) }
    fun now(name: String, id: String) = Act(name, can(id)) { e.command(id) { if (id == "select.subject" || id == "select.sky") put("mode", e.join.id) } }
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
            Column(Modifier.weight(1f), Arrangement.spacedBy(11.dp)) {
                Grid(Join.entries, 4) { j, m -> Choice(j.label, m, on = e.join == j, side = 2.dp) { e.join = j } }
                Acts(
                    2, now("Subject", "select.subject"), now("Sky", "select.sky"), run("Colour Range", "select.colorRange"), run("Focus Area", "select.focusArea"),
                    Act("Select and Mask", e.picture?.hasSelection == true) { e.start(RefineTask(e)) }, now("Quick Mask", "select.editInQuickMaskMode"),
                )
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(11.dp)) {
                Acts(
                    2, now("All", "select.all"), now("Deselect", "select.deselect"), now("Inverse", "select.inverse"), now("Similar", "select.similar"),
                    now("Grow", "select.grow"), run("Transform", "select.transformSelection"),
                )
                Acts(3, run("Expand", "select.modify.expand"), run("Contract", "select.modify.contract"), run("Smooth", "select.modify.smooth"))
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
            Column(Modifier.weight(1f), Arrangement.spacedBy(11.dp)) {
                EdgeWays(e)
                Acts(2, now("Reselect", "select.reselect"), now("Convert to Shape", "select.convertToShape"))
                Choice("Back to the layers", Modifier.fillMaxWidth()) { e.toolsOpen = false }
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(11.dp)) { SelectMore(e) }
        }
    }
}

@Composable
private fun SelectMore(e: Editor) {
    val can = e.can()
    var asking by remember { mutableStateOf("") }
    Heading("Modify")
    Acts(2, *listOf("Border", "Smooth", "Expand", "Contract", "Feather").map { n -> "select.modify.${n.lowercase()}".let { id -> Act(n, can(id)) { e.menu(id) } } }.toTypedArray(), Act("Anti-alias", on = e.softEdge) { e.softEdge = !e.softEdge })
    Heading("Layers")
    Acts(
        2, Act("All Layers", can("select.allLayers")) { e.command("select.allLayers") }, Act("Deselect Layers", can("select.deselectLayers")) { e.command("select.deselectLayers") },
        Act("Find Layers") { asking = "find" }, Act("Isolate Layers", can("select.isolateLayers")) { e.command("select.isolateLayers"); e.toolsOpen = false },
    )
    Heading("Keep it")
    Box {
        Acts(2, Act("Load Selection") { asking = "load" }, Act("Save Selection", e.picture?.hasSelection == true) { asking = "save" })
        if (asking == "load") {
            val kept = e.told("channel.list").rows("alpha").map { it.word("name") }
            val layer = e.picture?.active
            val more = buildList { add("What is painted" to "transparency"); if (layer?.hasMask == true) add("The layer's mask" to "mask"); add("The light parts" to "composite") }
            ChoiceList(kept + more.map { it.first }, "", { asking = "" }) { n ->
                e.command("select.loadSelection") {
                    val i = kept.indexOf(n)
                    if (i >= 0) put("channel", i) else put("channel", more.first { it.first == n }.second)
                    put("operation", if (e.join == Join.New) "new" else e.join.id)
                }
            }
        }
    }
    when (asking) {
        "find" -> NameWindow("Find Layers", "Selects the layers whose name holds these letters.", "", { asking = "" }, "Find") { e.find(it) }
        "save" -> NameWindow("Save Selection", "It is kept as a channel of the picture.", "My selection", { asking = "" }) { n -> e.command("select.saveSelection") { put("name", n) } }
    }
}

/** Selects every layer with [text] in its name. */
private fun Editor.find(text: String) {
    val found = picture?.layers.orEmpty().filter { text.lowercase() in it.name.lowercase() }
    if (found.isEmpty()) return say("No layer has \"$text\" in its name")
    command("layer.select") { put("layers", JsonArray(found.map { JsonPrimitive(it.id) })) }
    toolsOpen = false
    say(if (found.size == 1) found[0].name else "${found.size} layers")
}

/** What the selection tools have below the picture. */
@Composable
fun SelectBar(e: Editor, slider: @Composable () -> Unit) {
    for (t in listOf(Tool.Lasso, Tool.MagicWand, Tool.ObjectSelection)) Choice(if (t == Tool.ObjectSelection) "Object" else t.label, on = e.tool == t, side = 13.dp) { e.pick(t) }
    slider()
    Choice("Deselect", enabled = e.picture?.hasSelection == true, side = 13.dp) { e.command("select.deselect") }
}
