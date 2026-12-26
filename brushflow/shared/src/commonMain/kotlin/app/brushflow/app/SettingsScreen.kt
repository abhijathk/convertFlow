package app.brushflow.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.editor.TopBar
import app.brushflow.icons.Lines
import app.brushflow.res.Res
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Toggle
import app.brushflow.ui.tap

private val Greys = listOf(0x1F1F1F, 0x414141, 0x7A7A7A, 0xD2D2D2)
private val PagesShown = listOf("Interface", "Touch shortcuts", "Licences")

/** Settings for the whole app. It lists the pages that do something in this version. */
@Composable
fun SettingsScreen(app: App, upright: Boolean) {
    val p = LocalPalette.current
    val page = app.settingsPage.takeIf { it in PagesShown } ?: if (app.settingsPage == "General") "Interface" else "Touch shortcuts"
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        TopBar("Settings", "For the whole app", Lines.ArrowLeft, "Back", { app.back() }) {
            Box(
                Modifier.height(48.dp).clip(RoundedCornerShape(24.dp)).background(p.panel)
                    .tap { app.set { Settings(pinned = pinned, lately = lately, sizes = sizes, savedSizes = savedSizes) } }.padding(horizontal = 22.dp),
                Alignment.Center,
            ) { Label("Reset to default", size = 15, weight = FontWeight.SemiBold) }
        }
        Row(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
            Column(Modifier.width(if (upright) 180.dp else 372.dp).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(12.dp)) {
                Grid(PagesShown, if (upright) 1 else 2, 6.dp) { n, m ->
                    Box(
                        m.height(51.dp).clip(RoundedCornerShape(15.dp)).background(if (n == page) p.accent else Color.Transparent).tap { app.settingsPage = n }.padding(horizontal = 12.dp),
                        Alignment.CenterStart,
                    ) { Label(n, weight = FontWeight.SemiBold, colour = if (n == page) p.onAccent else p.text) }
                }
            }
            Column(
                Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(p.panel).verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 20.dp),
                Arrangement.spacedBy(16.dp),
            ) {
                Label(page, size = 20, weight = Strong)
                when (page) {
                    "Interface" -> Halves(upright, { Look(app) }, { Edges(app) })
                    "Touch shortcuts" -> Halves(upright, { Gestures(app) }, { More(app) })
                    else -> Licences()
                }
            }
        }
    }
}

@Composable
private fun Halves(upright: Boolean, a: @Composable ColumnScope.() -> Unit, b: @Composable ColumnScope.() -> Unit) {
    if (upright) Column(verticalArrangement = Arrangement.spacedBy(13.dp)) { a(); b() }
    else Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(13.dp), content = a)
        Column(Modifier.weight(1f), Arrangement.spacedBy(13.dp), content = b)
    }
}

@Composable
private fun Look(app: App) {
    val p = LocalPalette.current
    val s = app.settings
    Heading("Colour theme")
    Grid(listOf("dark" to "Studio dark", "light" to "Studio light", "system" to "Sync with System"), 3) { (id, name), m -> Choice(name, m, on = s.theme == id) { app.set { copy(theme = id) } } }
    Heading("Around the picture")
    val now = s.around ?: if (p.light) Greys[3] else Greys[1]
    Grid(Greys, 4, 4.dp) { g, m ->
        val shape = RoundedCornerShape(12.dp)
        Box(m.height(48.dp).clip(shape).background(Color(0xFF000000L or g.toLong())).border(if (g == now) 3.dp else 1.dp, if (g == now) p.accent else Color(0x59808080), shape).tap("Grey ${Greys.indexOf(g) + 1}") { app.set { copy(around = g) } })
    }
}

@Composable
private fun Edges(app: App) {
    val s = app.settings
    Heading("Tools")
    Toggle("Edge sliders when the bar is minimised", s.edgeSliders) { app.set { copy(edgeSliders = it) } }
    Heading("Focus mode")
    Toggle("Four finger tap", s.fourFingerFocus) { app.set { copy(fourFingerFocus = it) } }
    Toggle("Keep the quick ring", s.ringInFocus) { app.set { copy(ringInFocus = it) } }
}

@Composable
private fun Gestures(app: App) {
    val s = app.settings
    Heading("Fingers on the picture")
    Toggle("Two finger tap: undo", s.twoFingerUndo) { app.set { copy(twoFingerUndo = it) } }
    Toggle("Three finger tap: redo", s.threeFingerRedo) { app.set { copy(threeFingerRedo = it) } }
    Toggle("Four finger tap: focus mode", s.fourFingerFocus) { app.set { copy(fourFingerFocus = it) } }
    Toggle("Three fingers down: cut, copy and paste", s.swipeClipboard) { app.set { copy(swipeClipboard = it) } }
}

@Composable
private fun More(app: App) {
    val s = app.settings
    Heading("Holding still")
    Toggle("Hold on the picture: quick ring", s.quickRing) { app.set { copy(quickRing = it) } }
    Toggle("Draw, then hold: snap to shape", s.holdToSnap) { app.set { copy(holdToSnap = it) } }
}

@Composable
private fun Licences() {
    val p = LocalPalette.current
    var text by remember { mutableStateOf(emptyList<String>()) }
    LaunchedEffect(Unit) { text = Res.readBytes("files/notices.txt").decodeToString().split("\n\n") }
    Label("brushFlow uses open source software. Each part stays under its own licence.", size = 15, lines = 4)
    for (t in text) Label(t.trim(), size = 13, colour = p.secondary, lines = Int.MAX_VALUE)
}
