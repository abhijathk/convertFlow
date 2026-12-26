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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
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
import app.brushflow.editor.Floating
import app.brushflow.editor.Field
import app.brushflow.editor.TopBar
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.tap

/** A page of settings: one column of [left] and one of [right]. [words] help to find it. */
class SettingsPage(val name: String, val words: String, val left: @Composable ColumnScope.(App) -> Unit, val right: @Composable ColumnScope.(App) -> Unit = {})

/** Settings for the whole app. */
@Composable
fun SettingsScreen(app: App, upright: Boolean) {
    when (app.settingsPage) {
        "Touch shortcuts" -> return TouchShortcuts(app, upright)
        "Keyboard Shortcuts", "Keyboard Shortcuts & Menus" -> return KeyboardShortcuts(app, upright, "Tools and commands")
        "Menus and Toolbar" -> return KeyboardShortcuts(app, upright, "Toolbar")
        "Preset Manager" -> return PresetManager(app, upright)
    }
    val p = LocalPalette.current
    val page = SettingsPages.firstOrNull { it.name == app.settingsPage } ?: SettingsPages.first { it.name == "Pen and touch" }
    LaunchedEffect(Unit) { app.editor.prefs.ask() }
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        TopBar("Settings", "For the whole app", Lines.ArrowLeft, "Back", { app.back() }) {
            Find(app)
            TopButton("Reset to default") { app.resetSettings() }
        }
        val names = SettingsPages.map { it.name }
        if (upright) Column(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(12.dp)) { PageList(app, names, page.name, 4) }
            PageBody(app, page, false)
        } else Row(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
            Box(Modifier.width(372.dp).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(p.panel).verticalScroll(rememberScrollState()).padding(12.dp)) { PageList(app, names, page.name, 2) }
            PageBody(app, page, true)
        }
    }
}

@Composable
private fun PageList(app: App, names: List<String>, now: String, columns: Int) {
    val p = LocalPalette.current
    Grid(names, columns, 4.dp) { n, m ->
        Box(
            m.heightIn(min = 51.dp).clip(RoundedCornerShape(15.dp)).background(if (n == now) p.accent else Color.Transparent).tap { app.settingsPage = n }.padding(horizontal = 12.dp),
            Alignment.CenterStart,
        ) { Label(n, size = 14, weight = FontWeight.SemiBold, colour = if (n == now) p.onAccent else p.text, lines = 2) }
    }
}

@Composable
private fun PageBody(app: App, page: SettingsPage, wide: Boolean) = Column(
    Modifier.fillMaxSize().clip(RoundedCornerShape(23.dp)).background(LocalPalette.current.panel).verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 20.dp),
    Arrangement.spacedBy(14.dp),
) {
    Label(page.name, size = 20, weight = Strong)
    if (wide) Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(11.dp)) { with(page) { left(app) } }
        Column(Modifier.weight(1f), Arrangement.spacedBy(11.dp)) { with(page) { right(app) } }
    } else Column(verticalArrangement = Arrangement.spacedBy(11.dp)) { with(page) { left(app); right(app) } }
}

@Composable
internal fun TopButton(text: String, on: Boolean = false, act: () -> Unit) {
    val p = LocalPalette.current
    Box(Modifier.height(48.dp).clip(RoundedCornerShape(24.dp)).background(if (on) p.accent else p.panel).tap(onTap = act).padding(horizontal = 22.dp), Alignment.Center) {
        Label(text, size = 15, weight = FontWeight.SemiBold, colour = if (on) p.onAccent else p.text)
    }
}

/** Finds a page by its name or by what is on it. */
@Composable
private fun Find(app: App) {
    var open by remember { mutableStateOf(false) }
    var text by remember { mutableStateOf("") }
    Box {
        IconButton(Lines.Search, "Search settings", shape = CircleShape, ground = LocalPalette.current.panel) { text = ""; open = true }
        if (open) Floating({ open = false }) {
            Field(text, "Search settings", Modifier.fillMaxWidth(), focus = true) { text = it }
            val found = SettingsPages.filter { text.isNotBlank() && (it.name + " " + it.words).contains(text.trim(), true) }
            for (f in found.take(8)) Choice(f.name, Modifier.fillMaxWidth()) { open = false; app.settingsPage = f.name }
            if (text.isNotBlank() && found.isEmpty()) Heading("Nothing found")
        }
    }
}

/** One of four greys, or any colour for those who switched that on. */
@Composable
internal fun Around(now: Int, on: Int, name: String, modifier: Modifier, pick: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(12.dp)
    Box(modifier.height(48.dp).clip(shape).background(Color(0xFF000000L or on.toLong())).border(if (on == now) 3.dp else 1.dp, if (on == now) p.accent else Color(0x59808080), shape).tap(name, onTap = pick))
}
