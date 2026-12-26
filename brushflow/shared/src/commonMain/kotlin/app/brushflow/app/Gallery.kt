package app.brushflow.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.brushflow.editor.Field
import app.brushflow.editor.Floating
import app.brushflow.editor.Window
import app.brushflow.editor.WindowButtons
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.AppIcon
import app.brushflow.ui.Choice
import app.brushflow.ui.FirstStroke
import app.brushflow.ui.Grid
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalFont
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Tabs
import app.brushflow.ui.style
import app.brushflow.ui.tap

private const val WEEK = 7 * 24 * 60 * 60 * 1000L

@Composable
fun Gallery(app: App, upright: Boolean) {
    val works = app.works ?: return
    if (works.isEmpty()) return Empty(app)
    var tab by remember { mutableStateOf("All work") }
    var folder by remember { mutableStateOf<String?>(null) }
    var words by remember { mutableStateOf<String?>(null) }
    Row(Modifier.fillMaxSize().padding(horizontal = 32.dp, vertical = 28.dp), Arrangement.spacedBy(32.dp)) {
        Column(Modifier.width(264.dp).fillMaxHeight(), Arrangement.spacedBy(12.dp)) {
            Name(Modifier.padding(bottom = 10.dp))
            Start("New canvas", "Pick a size or paste", Lines.Plus, null) { app.new() }
            Start("Open a photo", "JPG, PNG, HEIC, RAW", Lines.Image, Color(0xFFF5764F)) { app.openPhoto() }
            Start("Open a file", "PSD, TIFF, Krita, SVG", Lines.Folder, Color(0xFF4FA0E0)) { app.openFile() }
            Start("Take a photo", "Opens as a layer", Lines.Camera, Color(0xFFDC6BB0)) { app.takePhoto() }
            Start("New animation", "Comes with a later build", Lines.Clapperboard, Color(0xFF82C266), Modifier.alpha(.45f)) { app.editor.say("The timeline comes with a later build") }
            Spacer(Modifier.weight(1f))
            Row(
                Modifier.fillMaxWidth().height(52.dp).clip(RoundedCornerShape(18.dp)).tap { app.settings() }.padding(horizontal = 16.dp),
                Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
            ) {
                LineIcon(Lines.Settings, LocalPalette.current.text)
                Label("Settings", size = 15, weight = FontWeight.SemiBold)
            }
        }
        Column(Modifier.weight(1f).fillMaxHeight(), Arrangement.spacedBy(22.dp)) {
            Row(Modifier.fillMaxWidth().height(56.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                val w = words
                if (w == null) {
                    Tabs(listOf("All work", "Recent", "Folders"), tab, Modifier.widthIn(max = 360.dp).weight(1f, false).fillMaxWidth()) { tab = it; folder = null }
                    IconButton(Lines.Search, "Search your work", Modifier.padding(start = 12.dp), shape = CircleShape, ground = LocalPalette.current.panel) { words = "" }
                } else SearchField(w, { words = it }) { words = null }
            }
            val folders = works.mapNotNull { it.folder }.distinct().sorted()
            val shown = works.filter { x ->
                val w = words
                when {
                    !w.isNullOrBlank() -> x.name.contains(w.trim(), true)
                    tab == "Recent" -> works.first().changed - x.changed < WEEK
                    tab == "Folders" -> folder != null && x.folder == folder
                    else -> true
                }
            }
            val columns = GridCells.Fixed(if (upright) 2 else 3)
            if (tab == "Folders" && folder == null && words.isNullOrBlank()) {
                if (folders.isEmpty()) Message("No folders yet. Hold a picture and choose Move to folder.")
                else LazyVerticalGrid(columns, horizontalArrangement = Arrangement.spacedBy(24.dp), verticalArrangement = Arrangement.spacedBy(26.dp)) {
                    items(folders) { f -> FolderCard(app, f, works.filter { it.folder == f }) { folder = f } }
                }
            } else {
                folder?.let { f ->
                    Row(Modifier.height(48.dp).tap("All folders") { folder = null }, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                        LineIcon(Lines.ArrowLeft, LocalPalette.current.text)
                        Label(f, size = 18, weight = Strong)
                    }
                }
                if (shown.isEmpty()) Message("Nothing has that name.")
                else LazyVerticalGrid(columns, horizontalArrangement = Arrangement.spacedBy(24.dp), verticalArrangement = Arrangement.spacedBy(26.dp)) {
                    items(shown, { it.id }) { WorkCard(app, it, folders) }
                }
            }
        }
    }
}

@Composable
private fun Message(text: String) = Box(Modifier.fillMaxWidth().height(200.dp), Alignment.Center) { Label(text, size = 15, colour = LocalPalette.current.secondary, lines = 3) }

@Composable
private fun Name(modifier: Modifier = Modifier) = Row(modifier.height(56.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
    AppIcon()
    Label("brushFlow", size = 26, weight = FontWeight.Bold) { copy(letterSpacing = (-.6).sp) }
}

/** Ways to start a picture. Without an ink it is the main one. */
@Composable
private fun Start(name: String, below: String, icon: Icon, ink: Color?, modifier: Modifier = Modifier, onTap: () -> Unit) {
    val p = LocalPalette.current
    val text = if (ink == null) p.onAccent else p.text
    Row(
        modifier.fillMaxWidth().heightIn(min = 64.dp).clip(RoundedCornerShape(20.dp)).background(if (ink == null) p.accent else p.panel).tap(onTap = onTap)
            .padding(horizontal = 16.dp),
        Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
    ) {
        LineIcon(icon, ink ?: text)
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Label(name, size = 15, weight = Strong, colour = text)
            Label(below, size = 13, colour = if (ink == null) text else p.secondary)
        }
    }
}

@Composable
private fun SearchField(text: String, change: (String) -> Unit, close: () -> Unit) {
    val p = LocalPalette.current
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    Row(
        Modifier.fillMaxWidth().height(52.dp).clip(RoundedCornerShape(26.dp)).background(p.panel).padding(start = 18.dp, end = 2.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        LineIcon(Lines.Search, p.text, 20.dp)
        Box(Modifier.weight(1f)) {
            if (text.isEmpty()) Label("Search your work", size = 16, colour = p.secondary)
            BasicTextField(
                text, change, Modifier.fillMaxWidth().focusRequester(focus), singleLine = true, cursorBrush = SolidColor(p.accent),
                textStyle = style(16, FontWeight.Medium).copy(color = p.text, fontFamily = LocalFont.current),
            )
        }
        IconButton(Lines.X, "Close search", onTap = close)
    }
}

@Composable
private fun WorkCard(app: App, w: Work, folders: List<String>) {
    val p = LocalPalette.current
    var held by remember { mutableStateOf(false) }
    var asked by remember { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxWidth().tap(w.name, onLong = { held = true }) { app.openWork(w) }, Arrangement.spacedBy(10.dp)) {
        Box(Modifier.fillMaxWidth().aspectRatio(4 / 3f).clip(RoundedCornerShape(20.dp)).background(p.panel)) {
            app.thumbnails[w.id]?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
            if (held) Floating({ held = false }) {
                for ((name, icon) in listOf("Rename" to Lines.Pencil, "Duplicate" to Lines.Copy, "Move to folder" to Lines.Folder, "Delete" to Lines.Trash)) Row(
                    Modifier.width(230.dp).height(48.dp).clip(RoundedCornerShape(14.dp)).tap { held = false; if (name == "Duplicate") app.duplicate(w) else asked = name }
                        .padding(horizontal = 12.dp),
                    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
                ) {
                    LineIcon(icon, p.text, 20.dp)
                    Label(name, weight = FontWeight.SemiBold)
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Label(w.name, size = 15, weight = FontWeight.SemiBold)
            Label(if (w.frames > 1) "${w.frames} frames" else if (w.layers == 1) "1 layer" else "${w.layers} layers", size = 13, colour = p.secondary)
        }
    }
    val close = { asked = null }
    when (asked) {
        "Rename" -> Window("Rename picture", close) {
            var name by remember { mutableStateOf(w.name) }
            fun go() { close(); app.rename(w, name) }
            Field(name, "Name", Modifier.fillMaxWidth(), focus = true, onDone = ::go) { name = it }
            WindowButtons("Rename", close) { app.rename(w, name) }
        }
        "Move to folder" -> Window("Move to folder", close) {
            var name by remember { mutableStateOf("") }
            if (folders.isNotEmpty()) Grid(folders, 2) { f, m -> Choice(f, m, on = f == w.folder) { close(); app.move(w, f) } }
            if (w.folder != null) Choice("Take it out of ${w.folder}", Modifier.fillMaxWidth()) { close(); app.move(w, null) }
            Field(name, "New folder", Modifier.fillMaxWidth()) { name = it }
            WindowButtons("Move", close) { if (name.isNotBlank()) app.move(w, name.trim()) }
        }
        "Delete" -> Window("Delete ${w.name}?", close) {
            Label("The picture and all its layers go for good.", size = 15, colour = p.secondary, lines = 3)
            WindowButtons("Delete", close) { app.delete(w) }
        }
    }
}

@Composable
private fun FolderCard(app: App, name: String, all: List<Work>, onTap: () -> Unit) = Column(Modifier.fillMaxWidth().tap(name, onTap = onTap), Arrangement.spacedBy(10.dp)) {
    val p = LocalPalette.current
    Box(Modifier.fillMaxWidth().aspectRatio(4 / 3f).clip(RoundedCornerShape(20.dp)).background(p.panel).padding(8.dp)) {
        Grid((all.take(4).map { it.id } + List(4) { "" }).take(4), 2, 8.dp) { id, m ->
            Box(m.aspectRatio(4 / 3f).clip(RoundedCornerShape(12.dp)).background(p.control)) {
                app.thumbnails[id]?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
            }
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Label(name, size = 15, weight = FontWeight.SemiBold)
        Label(if (all.size == 1) "1 picture" else "${all.size} pictures", size = 13, colour = p.secondary)
    }
}

/** The first start: nothing painted yet. */
@Composable
private fun Empty(app: App) = Box(Modifier.fillMaxSize().padding(horizontal = 32.dp, vertical = 28.dp)) {
    val p = LocalPalette.current
    Name()
    IconButton(Lines.Settings, "Settings", Modifier.align(Alignment.TopEnd), shape = CircleShape, ground = p.panel) { app.settings() }
    Column(Modifier.fillMaxSize().padding(top = 56.dp, bottom = 40.dp), Arrangement.spacedBy(30.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        FirstStroke()
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Label("Paint your first picture", size = 30, weight = FontWeight.Bold) { copy(letterSpacing = (-.7).sp) }
            Label("Start with a blank canvas, or open a photo to edit.", size = 17, colour = p.secondary, lines = 2)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for ((name, icon) in listOf("New canvas" to Lines.Plus, "Open a photo" to Lines.Image)) {
                val main = icon === Lines.Plus
                Row(
                    Modifier.height(56.dp).clip(RoundedCornerShape(28.dp)).background(if (main) p.accent else p.panel)
                        .tap { if (main) app.new() else app.openPhoto() }.padding(horizontal = 26.dp),
                    Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
                ) {
                    LineIcon(icon, if (main) p.onAccent else p.text, 20.dp)
                    Label(name, size = 16, weight = Strong, colour = if (main) p.onAccent else p.text)
                }
            }
        }
    }
}
