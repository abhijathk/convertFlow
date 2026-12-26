package app.brushflow.editor

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.put
import app.brushflow.engine.imageOf
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Tabs
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.buildJsonObject

/** The panels beside the everyday ones. Those of one [set] share a row of tabs. They stay open until Done or a tool that needs the room. */
enum class Pane(val label: String, val set: Int = 0) {
    Channels("Channels", 1), Paths("Paths", 1), Info("Info", 1), Navigator("Navigator", 1),
    History("History", 2), Actions("Actions", 2), Comps("Comps", 2),
    Patterns("Patterns"), Styles("Styles"), CharacterStyles("Character Styles"), ParagraphStyles("Paragraph Styles"),
    CloneSource("Clone Source"), Properties("Properties"), Histogram("Histogram"), Notes("Notes"), Measures("Measurement Log"),
    Keys("Modifier Keys"), NextSteps("Contextual Task Bar"), Reference("Reference picture"), Smart("Smart object"),
}

fun Editor.show(p: Pane) {
    if (p == Pane.Paths && tool.group != Group.Shape) pick(Tool.PathSelection)
    // Shapes, pens and paths work beside a panel. Everything else that has settings of its own ends first.
    if (task != null && task !is ShapeTask) leaveTask()
    brushEditing = false
    pane = p
    paneBar = true
    panelShown = true
    barShown = true
}

@Composable
private fun PaneTabs(e: Editor, now: Pane) {
    val set = Pane.entries.filter { it.set == now.set }
    if (now.set > 0) Tabs(set, now, Modifier.fillMaxWidth(), { it.label }) { e.show(it) }
    else Box(Modifier.height(36.dp).padding(start = 4.dp), Alignment.CenterStart) { Label(now.label, size = 18, weight = Strong) }
}

@Composable
fun ColumnScope.PaneSide(e: Editor, links: EditorLinks) {
    val now = e.pane ?: return
    PaneTabs(e, now)
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(13.dp)) {
        First(e, links, now)
        Second(e, links, now)
    }
    Choice("Done", Modifier.fillMaxWidth()) { e.pane = null }
}

@Composable
fun WidePane(e: Editor, links: EditorLinks) {
    val now = e.pane ?: return
    Column(Modifier.fillMaxSize(), Arrangement.spacedBy(13.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { PaneTabs(e, now) }
            Choice("Done", side = 16.dp) { e.pane = null }
        }
        Row(Modifier.weight(1f), Arrangement.spacedBy(18.dp)) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) { First(e, links, now) }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) { Second(e, links, now) }
        }
    }
}

/** What stands at the top of a panel lying down, and in the first column upright. */
@Composable
private fun ColumnScope.First(e: Editor, links: EditorLinks, now: Pane) = when (now) {
    Pane.Channels -> ChannelRows(e)
    Pane.Paths -> PathRows(e)
    Pane.Info -> InfoValues(e, links)
    Pane.Navigator -> NavigatorView(e)
    Pane.History -> HistoryRows(e)
    Pane.Actions -> ActionRows(e)
    Pane.Comps -> CompRows(e)
    Pane.Patterns -> PatternCells(e)
    Pane.Styles -> StyleCells(e)
    Pane.CharacterStyles -> TextStyles(e, "characterStyle")
    Pane.ParagraphStyles -> TextStyles(e, "paragraphStyle")
    Pane.CloneSource -> CloneSources(e)
    Pane.Properties -> LayerPlace(e)
    Pane.Histogram -> HistogramView(e)
    Pane.Notes -> NoteRows(e)
    Pane.Measures -> MeasureRows(e)
    Pane.Keys -> KeyChoices(e)
    Pane.NextSteps -> NextStepsSettings(e)
    Pane.Reference -> ReferenceView(e, links)
    Pane.Smart -> SmartSource(e)
}

@Composable
private fun ColumnScope.Second(e: Editor, links: EditorLinks, now: Pane) = when (now) {
    Pane.Channels -> ChannelWork(e)
    Pane.Paths -> PathWork(e, links)
    Pane.Info -> Samplers(e)
    Pane.Navigator -> NavigatorInfo(e, links)
    Pane.History -> HistoryWork(e)
    Pane.Actions -> ActionWork(e, links)
    Pane.Comps -> CompWork(e)
    Pane.Patterns -> PatternWork(e, links)
    Pane.Styles -> StyleWork(e, links)
    Pane.CloneSource -> CloneOverlay(e)
    Pane.Properties -> LayerPlaceWork(e)
    Pane.Histogram -> HistogramNumbers(e)
    Pane.Notes -> NoteWork(e)
    Pane.Measures -> MeasureWork(e, links)
    Pane.Smart -> SmartWork(e)
    else -> Unit
}

/** The bar below the picture that belongs to a panel. False leaves it to the tool. */
val Pane.hasBar get() = set > 0 || this == Pane.Smart

@Composable
fun RowScope.PaneBar(e: Editor) = when (e.pane) {
    Pane.Channels -> ChannelBar(e)
    Pane.Paths -> PathBar(e)
    Pane.Info, Pane.Navigator -> ViewBar(e)
    Pane.History -> HistoryBar(e)
    Pane.Actions -> ActionBar(e)
    Pane.Comps -> CompBar(e)
    Pane.Smart -> SmartBar(e)
    else -> Unit
}

// --- parts the panels share ---

/** What the engine answers to a question, asked again after every change. */
@Composable
fun <T> Editor.told(vararg keys: Any?, ask: () -> T): T? {
    var r by remember(*keys) { mutableStateOf<T?>(null) }
    LaunchedEffect(asked, *keys) { r = ask(ask) }
    return r
}

/** Tells of a command whether it can run now, asked again after every change. */
@Composable
fun Editor.can(): (id: String) -> Boolean {
    LaunchedEffect(asked) { readCommands() }
    return { id -> commands.any { it.id == id && it.enabled } }
}

@Composable
fun Editor.told(id: String, vararg keys: Any?, params: JsonObjectBuilder.() -> Unit = {}): JsonObject? =
    told<JsonElement>(id, *keys) { engine.command(id, buildJsonObject(params)) } as? JsonObject

/** One line of a list: a small picture or an icon, two lines of text and what stands at the end. */
@Composable
fun PaneRow(
    name: String, below: String = "", on: Boolean = false, icon: Icon? = null, image: ImageBitmap? = null, tile: Boolean = false, faint: Boolean = false,
    onLong: (() -> Unit)? = null, end: @Composable () -> Unit = {}, onTap: () -> Unit,
) {
    val p = LocalPalette.current
    val big = image != null || tile
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (on) p.selectedRow else Color.Transparent).semantics { selected = on }
            .tap(name, onLong = onLong, onTap = onTap).heightIn(min = 48.dp).graphicsLayer { alpha = if (faint) .55f else 1f }
            .padding(start = if (big) 10.dp else 12.dp, top = if (big) 6.dp else 0.dp, bottom = if (big) 6.dp else 0.dp),
        Arrangement.spacedBy(if (big) 10.dp else 12.dp), Alignment.CenterVertically,
    ) {
        if (image != null) Image(image, null, Modifier.size(56.dp, 44.dp).clip(RoundedCornerShape(10.dp)), contentScale = ContentScale.Crop)
        else if (tile && icon != null) Box(Modifier.size(56.dp, 44.dp).clip(RoundedCornerShape(10.dp)).background(p.control), Alignment.Center) { LineIcon(icon, p.text, 20.dp) }
        else if (icon != null) LineIcon(icon, p.text, 18.dp)
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
            Label(name, weight = FontWeight.SemiBold)
            if (below.isNotEmpty()) Label(below, size = 13, colour = p.secondary)
        }
        end()
    }
}

@Composable
fun EyeButton(name: String, on: Boolean, onTap: () -> Unit) = IconButton(if (on) Lines.Eye else Lines.EyeOff, if (on) "Hide $name" else "Show $name", onTap = onTap)

/** A few words where a list would be. */
@Composable
fun Hollow(text: String) = Label(text, Modifier.padding(horizontal = 4.dp), colour = LocalPalette.current.secondary, lines = 12)

/** A button and whether it can be used. */
class Act(val name: String, val can: Boolean = true, val on: Boolean = false, val new: Boolean = false, val run: () -> Unit)

@Composable
fun Acts(columns: Int, vararg all: Act) = Grid(all.toList(), columns) { a, m -> Choice(a.name, m, side = if (columns > 2) 2.dp else 8.dp, on = a.on, enabled = a.can, new = a.new, onTap = a.run) }

/** A small picture of what [commands] make on an empty sheet, or of the open picture as it was when [photo] was first used, with the user's patterns and styles at hand. */
@Composable
fun Editor.sample(key: String, width: Int, height: Int, vararg commands: Pair<String, JsonObject>, photo: String? = null): ImageBitmap? {
    var r by remember(key) { mutableStateOf(samples[key]) }
    if (r == null) LaunchedEffect(key) {
        r = ask {
            val out = ByteArray(width * height * 4)
            engine.pad(buildJsonObject {
                if (photo != null) put("photo", photo)
                put("commands", kotlinx.serialization.json.JsonArray(commands.map { (id, p) -> kotlinx.serialization.json.JsonArray(listOf(kotlinx.serialization.json.JsonPrimitive(id), p)) }))
            }, width, height, out)
            imageOf(out, width, height)
        }?.also { samples[key] = it }
    }
    return r
}

/** Lets a column run on past the edge of the screen. */
@Composable
fun Modifier.scrolls() = verticalScroll(rememberScrollState())

/** Lines of a list, close together. */
@Composable
fun Close(content: @Composable ColumnScope.() -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(2.dp), content = content)
