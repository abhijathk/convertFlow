package app.brushflow.menu

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Tabs
import app.brushflow.ui.tap

/** Every command in one place: menus at the left or on top, their pages as tabs, and big buttons. */
@Composable
fun MenuScreen(runner: MenuRunner, upright: Boolean, close: () -> Unit) {
    var menu by rememberSaveable { mutableStateOf("File") }
    var page by rememberSaveable { mutableStateOf("") }
    val pages = MenuPages.filter { it.menu == menu }
    val now = pages.firstOrNull { it.title == page } ?: pages.first()
    fun open(m: String) { menu = m; page = "" }
    if (upright) {
        Column(Modifier.fillMaxSize(), Arrangement.spacedBy(18.dp)) {
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(LocalPalette.current.panel).padding(horizontal = 2.dp)) {
                for (m in MenuNames) MenuButton(m, m == menu, Modifier.weight(1f), 14, 24.dp, true) { open(m) }
            }
            Page(runner, pages, now, 5, 14.dp, 16.dp, { page = it }, close)
        }
    } else {
        Row(Modifier.fillMaxSize(), Arrangement.spacedBy(14.dp)) {
            Column(
                Modifier.width(148.dp).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(LocalPalette.current.panel)
                    .verticalScroll(rememberScrollState()).padding(10.dp),
                Arrangement.spacedBy(4.dp),
            ) { for (m in MenuNames) MenuButton(m, m == menu, Modifier.fillMaxWidth(), 15, 16.dp, false) { open(m) } }
            Page(runner, pages, now, 7, 12.dp, 9.dp, { page = it }, close)
        }
    }
}

@Composable
private fun MenuButton(name: String, on: Boolean, modifier: Modifier, size: Int, radius: Dp, middle: Boolean, onTap: () -> Unit) {
    val p = LocalPalette.current
    Box(
        modifier.height(52.dp).clip(RoundedCornerShape(radius)).background(if (on) p.accent else Color.Transparent).tap(onTap = onTap)
            .padding(horizontal = if (middle) 0.dp else 14.dp),
        if (middle) Alignment.Center else Alignment.CenterStart,
    ) { Label(name, size = size, weight = FontWeight.SemiBold, colour = if (on) p.onAccent else if (middle) p.secondary else p.text) }
}

/** The same page names, shorter where an upright tablet has less room. */
private val Short = mapOf("Adjustment and filter" to "Adjust and filter", "Smart, video, rasterise" to "Smart, video")

@Composable
private fun Page(runner: MenuRunner, pages: List<MenuPage>, now: MenuPage, columns: Int, inside: Dp, gap: Dp, pick: (String) -> Unit, close: () -> Unit) {
    val p = LocalPalette.current
    val upright = columns == 5
    Column(Modifier.fillMaxSize().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(inside), Arrangement.spacedBy(if (upright) 16.dp else 10.dp)) {
        if (pages.size > 1 || !upright) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            if (pages.size > 1) Tabs(pages, now, Modifier.weight(1f), { if (upright) Short[it.title] ?: it.title else it.title }, side = 10.dp) { pick(it.title) }
            else Label(now.menu, Modifier.weight(1f), 18, FontWeight.SemiBold)
            if (!upright) Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(7.dp).background(if (p.light) p.text else p.accent, CircleShape))
                Label("New in brushFlow", size = 13, colour = p.secondary)
            }
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), Arrangement.spacedBy(gap)) {
            for (s in now.sections.filter { s -> s.items.any { !runner.hidden(it) } }) Column(verticalArrangement = Arrangement.spacedBy(if (upright) 7.dp else 6.dp)) {
                Heading(s.title)
                Grid(s.items.filter { !runner.hidden(it) }, columns, if (upright) 6.dp else 5.dp) { i, m ->
                    Choice(i.name, m.alpha(if (runner.works(i) && runner.ready(i)) 1f else .4f), size = 13, side = 6.dp, new = i.new) {
                        close()
                        runner.run(i)
                    }
                }
            }
        }
    }
}
