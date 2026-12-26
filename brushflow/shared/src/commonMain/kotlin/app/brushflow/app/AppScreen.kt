package app.brushflow.app

import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.exclude
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.Window
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.menu.MenuScreen
import app.brushflow.menu.SearchWindow
import app.brushflow.ui.BrushFlowTheme
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Note
import app.brushflow.ui.ProgressRing
import app.brushflow.ui.Strong
import app.brushflow.ui.shade
import app.brushflow.ui.tap

/** Everything the app shows. */
@Composable
fun AppScreen(app: App) {
    val s = app.settings
    val light = s.theme == "light" || s.theme == "system" && !isSystemInDarkTheme()
    LaunchedEffect(app.editor.changes) { if (app.editor.changes > 0) app.changed() }
    LaunchedEffect(app.over) { if (app.over != Over.Nothing) app.editor.readCommands() }
    BrushFlowTheme(light, s.around?.let { Color(0xFF000000L or it.toLong()) }) {
        val p = LocalPalette.current
        BoxWithConstraints(Modifier.fillMaxSize().background(p.background).windowInsetsPadding(WindowInsets.safeDrawing.exclude(WindowInsets.ime))) {
            val upright = maxWidth <= maxHeight
            // The design is drawn for 1280 × 800. On a smaller tablet everything shrinks a little instead of falling out of the screen.
            val fit = minOf(1f, minOf(maxWidth, maxHeight) / 760.dp, maxOf(maxWidth, maxHeight) / 1180.dp).coerceAtLeast(.7f)
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density * fit, density.fontScale * s.textSize)) { Box(Modifier.fillMaxSize()) {
            when (app.screen) {
                Screen.Gallery -> Gallery(app, upright)
                Screen.New -> NewImage(app, upright)
                Screen.Jobs -> JobsScreen(app, upright)
                Screen.Replay -> ReplayScreen(app, upright)
                Screen.Settings -> SettingsScreen(app, upright)
                Screen.Editor -> {
                    val menu: (@Composable (Boolean) -> Unit)? =
                        if (app.over == Over.Menu) { u -> MenuScreen(app.menu, u) { app.over = Over.Nothing } } else null
                    EditorScreen(app.editor, app.links, menu)
                }
            }
            // The editor shows its own notes.
            if (app.screen != Screen.Editor) app.editor.note?.let { Note(it, Modifier.align(Alignment.TopCenter).padding(top = 84.dp)) }
            if (app.over == Over.Search) Box(
                Modifier.fillMaxSize().tap("Close search") { app.over = Over.Nothing }
                    .padding(start = 24.dp, end = if (upright) 24.dp else 336.dp, top = 106.dp, bottom = 24.dp),
                if (upright) Alignment.TopCenter else Alignment.TopEnd,
            ) {
                SearchWindow(
                    app.editor, app.menu, s.pinned, s.lately,
                    { n -> app.set { copy(pinned = if (n in pinned) pinned - n else pinned + n) } },
                    { n -> app.set { copy(lately = (listOf(n) + (lately - n)).take(8)) } },
                ) { app.over = Over.Nothing }
            }
            app.big?.let { BigCard(app, it) }
            app.busy?.let { BusyCard(it) }
            } }
        }
    }
}

/** A new picture is larger than this tablet's memory likes. */
@Composable
private fun BigCard(app: App, size: Pair<Int, Int>) = Window("This picture is very large", { app.big = null }) {
    val p = app.editor.picture
    Label("At ${p?.width} × ${p?.height} there is little memory left for layers and undo steps. A smaller copy works better here. The original file stays as it is.", size = 15, colour = LocalPalette.current.secondary, lines = 6)
    Grid(listOf("Keep the size", "Use ${size.first} × ${size.second}"), 2) { n, m -> Choice(n, m, on = n.startsWith("Use")) { if (n.startsWith("Use")) app.shrink(size) else app.big = null } }
}

@Composable
private fun BusyCard(b: App.Busy) = Box(Modifier.fillMaxSize().background(Color(0x9E0F1014)).tap {}, Alignment.Center) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(32.dp)
    Column(
        Modifier.width(420.dp).shade(44.dp, 14.dp, .5f, shape).clip(shape).background(p.panel).padding(start = 30.dp, end = 30.dp, top = 34.dp, bottom = 26.dp),
        Arrangement.spacedBy(22.dp), Alignment.CenterHorizontally,
    ) {
        ProgressRing(null)
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Label(b.title, size = 21, weight = Strong)
            Label(b.detail, size = 15, colour = p.secondary)
        }
        Box(Modifier.fillMaxWidth().height(52.dp).clip(RoundedCornerShape(26.dp)).background(p.control).tap(onTap = b.cancel), Alignment.Center) {
            Label("Cancel", size = 15, weight = FontWeight.SemiBold)
        }
    }
}
