package app.brushflow.menu

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.editor.BrushShelves
import app.brushflow.editor.Editor
import app.brushflow.editor.Tool
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.icons.ToolIcon
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalFont
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.shade
import app.brushflow.ui.style
import app.brushflow.ui.tap

private enum class Kind(val label: String) { All("All"), Tools("Tools"), Commands("Commands"), Filters("Filters"), Brushes("Brushes") }

private class Hit(val name: String, val where: String, val kind: Kind, val icon: Icon, val twoTone: Boolean = false, val act: () -> Unit)

/** Finds tools, commands, filters and brushes by any part of their names. */
@Composable
fun SearchWindow(e: Editor, runner: MenuRunner, pinned: List<String>, lately: List<String>, onPin: (String) -> Unit, onUse: (String) -> Unit, close: () -> Unit) {
    val p = LocalPalette.current
    val all = remember(e, runner) {
        Tool.entries.map { t -> Hit(t.label, "${t.group.label} tools", Kind.Tools, t.icon, true) { e.pick(t) } } +
            MenuPages.flatMap { m -> m.sections.flatMap { it.items } }.map { i ->
                val where = if (i.section == i.menu) i.menu else "${i.menu}, ${i.section}"
                val icon = when (i.menu) {
                    "Window" -> Lines.PanelsTopLeft
                    "Filter" -> Lines.WandSparkles
                    "Layer" -> Lines.Layers3
                    else -> Lines.Blend
                }
                Hit(i.name, where, if (i.menu == "Filter") Kind.Filters else Kind.Commands, icon) { runner.run(i) }
            } +
            BrushShelves.flatMap { (shelf, all) -> all.map { b -> Hit(b.name, "$shelf brushes", Kind.Brushes, Lines.Paintbrush) { e.useBrush(b) } } }
    }
    var text by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf(Kind.All) }
    val found by remember(pinned) {
        derivedStateOf {
            val words = text.trim().lowercase()
            val some = all.filter { kind == Kind.All || it.kind == kind }
            if (words.isEmpty()) some.filter { it.name in pinned }.ifEmpty { if (kind == Kind.All) emptyList() else some }
            else some.mapNotNull { h ->
                val n = h.name.lowercase()
                val rank = when {
                    n == words -> 0
                    n.startsWith(words) -> 1
                    " $words" in n -> 2
                    words in n -> 3
                    words.split(' ').all { it in n || it in h.where.lowercase() } -> 4
                    else -> return@mapNotNull null
                }
                (rank - if (h.name in pinned) 5 else 0) to h
            }.sortedBy { it.first }.map { it.second }
        }
    }
    fun use(h: Hit) {
        onUse(h.name)
        close()
        h.act()
    }
    val shape = RoundedCornerShape(26.dp)
    Column(
        Modifier.widthIn(max = 620.dp).fillMaxWidth().shade(44.dp, 14.dp, .5f, shape).clip(shape).background(p.panel).tap {}.padding(14.dp),
        Arrangement.spacedBy(12.dp),
    ) {
        Row(
            Modifier.fillMaxWidth().height(52.dp).border(2.dp, p.accent, RoundedCornerShape(18.dp)).clip(RoundedCornerShape(18.dp)).background(p.control)
                .padding(start = 16.dp, end = 2.dp),
            Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
        ) {
            LineIcon(Lines.Search, p.text, 20.dp)
            Box(Modifier.weight(1f)) {
                if (text.isEmpty()) Label("Search every tool and command", size = 16, colour = p.secondary)
                BasicTextField(
                    text, { text = it }, Modifier.fillMaxWidth(), singleLine = true, cursorBrush = SolidColor(p.accent),
                    textStyle = style(16, FontWeight.Medium).copy(color = p.text, fontFamily = LocalFont.current),
                )
            }
            IconButton(Lines.X, "Close search", onTap = close)
        }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { for (k in Kind.entries) Choice(k.label, Modifier.weight(1f), on = k == kind) { kind = k } }
        if (found.isEmpty()) Box(Modifier.fillMaxWidth().height(60.dp), Alignment.Center) {
            Label(if (text.isBlank()) "Type a name. Pin what you use often, and it waits here." else "Nothing has that name.", colour = p.secondary)
        } else LazyColumn(Modifier.heightIn(max = 308.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            items(found.take(60)) { h ->
                val first = text.isNotBlank() && h === found.first()
                Row(
                    Modifier.fillMaxWidth().height(60.dp).clip(RoundedCornerShape(16.dp)).background(if (first) p.selectedRow else Color.Transparent)
                        .tap { use(h) }.padding(start = 16.dp),
                    Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
                ) {
                    if (h.twoTone) ToolIcon(h.icon, p.text, 22.dp) else LineIcon(h.icon, p.text, 22.dp)
                    Column(Modifier.weight(1f).padding(bottom = 1.dp), Arrangement.spacedBy(2.dp)) {
                        Label(h.name, size = 15, weight = FontWeight.SemiBold)
                        Label(h.where, size = 13, colour = p.secondary)
                    }
                    IconButton(Lines.Pin, if (h.name in pinned) "Unpin ${h.name}" else "Pin ${h.name}", on = h.name in pinned) { onPin(h.name) }
                }
            }
        }
        val used = lately.mapNotNull { n -> all.firstOrNull { it.name == n } }.take(4)
        if (used.isNotEmpty()) {
            Heading("Used lately")
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { for (h in used) Choice(h.name, Modifier.weight(1f)) { use(h) } }
        }
    }
}
