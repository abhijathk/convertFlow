package app.brushflow.editor

import kotlinx.serialization.json.JsonObject
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.unit.dp
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Icon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Handle
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.MainButton
import app.brushflow.ui.Note
import app.brushflow.ui.Pill
import app.brushflow.ui.Strong
import app.brushflow.ui.Tight
import app.brushflow.ui.shade
import app.brushflow.ui.tap

/** Where the header's buttons lead. */
class EditorLinks(
    val back: () -> Unit,
    val menu: () -> Unit,
    val search: () -> Unit,
    val timeline: () -> Unit,
    val export: () -> Unit,
    val importBrush: () -> Unit,
    val photoPalette: () -> Unit,
    /** Writes the brush of this name to a file. */
    val exportBrush: (String) -> Unit = {},
    /** Asks for a file and gives its path. */
    val pick: ((path: String) -> Unit) -> Unit = {},
    /** Makes a film, a GIF or single files of pictures that each stay for so many beats. */
    val film: (kind: Film, frames: List<Pair<JsonObject, Int>>, rate: Float) -> Unit = { _, _, _ -> },
    /** Asks for footage and gives a file or folder the engine can read. */
    val footage: ((path: String) -> Unit) -> Unit = {},
    /** Opens the time-lapse of this picture. */
    val replay: () -> Unit = {},
    val saveReplay: () -> Unit = {},
    /** Whether each step is kept for the time-lapse. */
    val records: () -> Boolean = { false },
    val record: (Boolean) -> Unit = {},
    /** Where a file is kept that a picture links to. */
    val linked: (name: String) -> String = { it },
    /** Takes a photo and makes a palette from it. */
    val cameraPalette: () -> Unit = {},
    val pickPhoto: ((path: String) -> Unit) -> Unit = {},
    /** Runs a command that writes a file of this name, then keeps the file where the user's files are. */
    val keep: (name: String, id: String, params: JsonObject) -> Unit = { _, _, _ -> },
    /** Puts the picture on paper with these settings of `file.print`. */
    val print: (JsonObject) -> Unit = {},
    /** Asks for a photo and gives it small, as ARGB. */
    val photo: ((width: Int, height: Int, argb: IntArray) -> Unit) -> Unit = {},
    /** Memory in use and at hand, in bytes. */
    val memory: () -> Pair<Long, Long>? = { null },
)

/** True on a tablet that stands. */
val LocalUpright = staticCompositionLocalOf { false }

/** The whole editor. Lying down it has its tools on the left and its panel on the right, upright both are below. */
@Composable
fun EditorScreen(e: Editor, links: EditorLinks, over: (@Composable (upright: Boolean) -> Unit)? = null) {
    val p = LocalPalette.current
    androidx.compose.runtime.SideEffect { e.links = links }
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    androidx.compose.runtime.SideEffect { e.copyText = { clipboard.setText(androidx.compose.ui.text.AnnotatedString(it)) } }
    var origin by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
    BoxWithConstraints(Modifier.fillMaxSize().background(p.background).onGloballyPositioned { origin = it.positionInRoot() }) {
        when {
            e.studio != null -> CompositionLocalProvider(LocalUpright provides (maxWidth <= maxHeight)) { e.studio?.let { StudioScreen(e, it) } }
            e.focus -> Focus(e)
            maxWidth > maxHeight -> Landscape(e, links, over?.let { { it(false) } })
            else -> CompositionLocalProvider(LocalUpright provides true) { Portrait(e, links, over?.let { { it(true) } }) }
        }
        e.note?.let { Note(it, Modifier.align(Alignment.TopCenter).padding(top = 84.dp)) }
        StrangeProfile(e)
        if (e.clipboardAsked) ClipboardBar(e, Modifier.align(Alignment.Center))
        Carried(e, origin)
    }
}

@Composable
private fun Focus(e: Editor) {
    val p = LocalPalette.current
    Box(Modifier.fillMaxSize().background(p.surround)) {
        CanvasView(e)
        QuickRing(e)
        SnapBar(e, Modifier.align(Alignment.TopCenter).padding(top = 18.dp))
        Beside(e)
        Box(
            Modifier.align(Alignment.BottomEnd).padding(24.dp).size(60.dp).shade(18.dp, 4.dp, .5f, CircleShape)
                .clip(CircleShape).background(p.panel).tap("Back to the normal view") { e.focus = false },
            Alignment.Center,
        ) { LineIcon(Lines.Minimize, p.text, 26.dp) }
    }
}

@Composable
private fun Landscape(e: Editor, links: EditorLinks, over: (@Composable () -> Unit)?) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        Header(e, links, short = false)
        val left = e.task?.takeIf { it.hasLeft }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (over != null) {
                over()
                return@Box
            }
            if (e.everyFilter) {
                ToolBar(e, upright = true, Modifier.fillMaxHeight())
                EveryFilter(e, Modifier.padding(start = barWidth(e) + 14.dp).fillMaxSize())
                return@Box
            }
            val swapped = e.habits.toolsRight
            val wide = if (left != null) 236.dp else barWidth(e)
            Row(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
                if (swapped) { if (e.panelShown) SidePanel(e, links, Modifier.width(320.dp).fillMaxHeight()) } else Box(Modifier.width(wide).fillMaxHeight())
                Column(Modifier.weight(1f).fillMaxHeight(), Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.weight(1f).fillMaxWidth()) {
                        Sheet(e, Modifier.fillMaxSize())
                        if (!e.barShown || e.reel.on) {
                            if (e.task == null && e.tool.reach == Reach.Stroke && e.habits.edgeSliders) EdgeSliders(e, Modifier.align(if (swapped) Alignment.CenterEnd else Alignment.CenterStart).padding(horizontal = 12.dp))
                            if (!e.habits.locked && !e.barShown) Handle("Show the bottom bar", Lines.ChevronUp, false, Modifier.align(Alignment.BottomCenter)) { e.barShown = true }
                        }
                    }
                    if (e.barShown && e.layerActions == null) Box {
                        OptionsBar(e, Modifier.fillMaxWidth())
                        if (!e.habits.locked) Handle("Minimise the bottom bar", Lines.ChevronDown, false, Modifier.align(Alignment.TopCenter).offset(y = (-20).dp)) { e.barShown = false }
                    }
                }
                if (swapped) Box(Modifier.width(wide).fillMaxHeight()) else if (e.panelShown) SidePanel(e, links, Modifier.width(320.dp).fillMaxHeight())
            }
            val out = if (e.panelShown) (-317).dp else 14.dp
            if (!e.habits.locked) Handle(
                if (e.panelShown) "Minimise the side panel" else "Show the side panel",
                if (e.panelShown != swapped) Lines.ChevronRight else Lines.ChevronLeft, true,
                Modifier.align(if (swapped) Alignment.CenterStart else Alignment.CenterEnd).offset(x = if (swapped) -out else out),
            ) { e.panelShown = !e.panelShown }
            val side = Modifier.align(if (swapped) Alignment.CenterEnd else Alignment.CenterStart)
            if (left == null) ToolBar(e, upright = true, side.fillMaxHeight())
            else Column(side.width(236.dp).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(horizontal = 12.dp, vertical = 14.dp), Arrangement.spacedBy(2.dp)) { with(left) { Left(e) } }
        }
    }
}

@Composable
private fun Portrait(e: Editor, links: EditorLinks, over: (@Composable () -> Unit)?) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxSize()) {
        Box(Modifier.padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 18.dp)) { Header(e, links, short = true) }
        if (over != null) {
            Box(Modifier.weight(1f).fillMaxWidth().padding(start = 24.dp, end = 24.dp, bottom = 24.dp)) { over() }
            return@Column
        }
        if (e.everyFilter) {
            EveryFilter(e, Modifier.weight(1f).fillMaxWidth().padding(start = 24.dp, end = 24.dp, bottom = 24.dp))
            return@Column
        }
        Box(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 24.dp)) {
            Sheet(e, Modifier.fillMaxSize())
            if (e.reel.on && e.task == null && e.tool.reach == Reach.Stroke && e.habits.edgeSliders) EdgeSliders(e, Modifier.align(Alignment.CenterStart).padding(horizontal = 12.dp))
        }
        Box {
            Column(
                Modifier.fillMaxWidth().padding(top = 18.dp).clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(p.panel)
                    .padding(start = 22.dp, end = 22.dp, top = if (e.panelShown) 26.dp else 20.dp, bottom = 18.dp),
                Arrangement.spacedBy(13.dp),
            ) {
                if (e.panelShown) Box(Modifier.fillMaxWidth().then(if (e.task == null) Modifier.height(when (if (e.pane != null || e.showsTools || e.showsBrush) PanelTab.Layers else e.tab) { PanelTab.Colour -> if (e.showsReel) 230.dp else 356.dp; PanelTab.Brushes -> if (e.showsReel) 230.dp else 404.dp; else -> if (e.showsReel) 230.dp else if (e.showsTools && e.tool.group == Group.Select) 216.dp else 334.dp }) else Modifier.heightIn(max = 334.dp))) { WidePanel(e, links) }
                if (e.barShown || e.task != null) OptionsBar(e, Modifier.fillMaxWidth(), plain = true)
                Box(Modifier.height(50.dp).fillMaxWidth())
            }
            if (!e.habits.locked) Handle(
                if (e.panelShown) "Minimise the panel" else "Show the panel", if (e.panelShown) Lines.ChevronDown else Lines.ChevronUp, false,
                Modifier.align(Alignment.TopCenter).offset(y = 4.dp), 28.dp,
            ) { e.panelShown = !e.panelShown }
            ToolBar(e, upright = false, Modifier.align(Alignment.BottomCenter).padding(start = 22.dp, end = 22.dp, bottom = 18.dp).fillMaxWidth())
        }
    }
}

/** The grey area with the picture. */
@Composable
private fun Sheet(e: Editor, modifier: Modifier) = Box(modifier.clip(RoundedCornerShape(23.dp)).background(LocalPalette.current.surround)) {
    CanvasView(e)
    MarksOver(e)
    QuickRing(e)
    if (e.layerActions != null) {
        Box(Modifier.fillMaxSize().tap("Close the layer actions") { e.layerActions = null })
        LayerActions(e, Modifier.align(Alignment.TopCenter).padding(10.dp).fillMaxWidth())
    }
    SnapBar(e, Modifier.align(Alignment.TopCenter).padding(top = 18.dp))
}

@Composable
private fun Header(e: Editor, links: EditorLinks, short: Boolean) {
    val picture = e.picture
    val layers = picture?.layers?.size ?: 0
    val frames = if (e.reel.turning || e.reel.notes.animated) e.reel.frames().size else 0
    val count = if (frames > 0) (if (frames == 1) "1 frame" else "$frames frames") else if (layers == 1) "1 layer" else "$layers layers"
    val more = if (picture == null) "" else if (short) "$count · ${if (e.saved) "saved" else "saving"}" else "${picture.width} × ${picture.height} · $count"
    if (e.everyFilter && e.task == null) return TopBar("Every filter", "Tap one, then slide on the picture or paint it on", Lines.ChevronLeft, "Back to the picture", { e.everyFilter = false }) { HeaderButtons(e, links) }
    if (e.inside.isNotEmpty()) return TopBar(picture?.name.orEmpty(), "Inside ${e.inside.last()}", Lines.ChevronLeft, "Put the contents back", e::leaveContents) { HeaderButtons(e, links) }
    TopBar(picture?.name.orEmpty(), more, Lines.LayoutGrid, "Back to gallery", links.back) { HeaderButtons(e, links) }
}

@Composable
private fun RowScope.HeaderButtons(e: Editor, links: EditorLinks) {
    val picture = e.picture
    Pill {
        IconButton(Lines.Menu, "Menu", onTap = links.menu)
        IconButton(Lines.Search, "Search every tool and command", onTap = links.search)
        IconButton(Lines.Clapperboard, "Timeline", on = e.reel.on, onTap = links.timeline)
    }
    Pill {
        IconButton(Lines.Undo2, "Undo", enabled = picture?.canUndo == true || e.task?.canUndo == true) { e.undo() }
        IconButton(Lines.Redo2, "Redo", enabled = picture?.canRedo == true) { e.redo() }
    }
    Pill { IconButton(Lines.Maximize, "Focus mode") { e.focus = true } }
    val task = e.task
    // With both bars out of the way, the way out of a task moves up here.
    if (task != null && task.buttons && !LocalUpright.current && !e.panelShown && !e.barShown) {
        MainButton(task.no, quiet = true) { e.cancelTask() }
        MainButton(task.done) { e.finishTask() }
    } else MainButton("Export", Lines.Share, onTap = links.export)
}

/** The bar at the top of every screen: a round button that leads back, a title with a line below it, and [more]. */
@Composable
fun TopBar(title: String, below: String, icon: Icon, back: String, onBack: () -> Unit, more: @Composable RowScope.() -> Unit) {
    val p = LocalPalette.current
    Row(Modifier.height(48.dp).fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        IconButton(icon, back, shape = CircleShape, ground = p.panel, onTap = onBack)
        Column(Modifier.weight(1f).padding(start = 4.dp, bottom = 5.dp), Arrangement.spacedBy(1.5.dp)) {
            Label(title, size = 18, weight = Strong, more = Tight)
            Label(below, size = 13, colour = p.secondary)
        }
        more()
    }
}

/** Three fingers swiped down ask for this. */
@Composable
private fun ClipboardBar(e: Editor, modifier: Modifier) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(26.dp)
    val choices = remember {
        listOf<Pair<String, (Editor) -> Unit>>(
            "Cut" to { it.cut() }, "Copy" to { it.copy() }, "Copy all" to { it.command("edit.copyMerged") },
            "Paste" to { it.paste() }, "Duplicate" to { it.command("layer.duplicate") }, "Close" to {},
        )
    }
    Row(modifier.shade(34.dp, 10.dp, .6f, shape).clip(shape).background(p.panel).padding(horizontal = 6.dp)) {
        for ((name, act) in choices) Box(
            Modifier.height(52.dp).clip(shape).tap { e.clipboardAsked = false; act(e) }.padding(horizontal = 16.dp), Alignment.Center,
        ) { Label(name, weight = androidx.compose.ui.text.font.FontWeight.SemiBold) }
    }
}
