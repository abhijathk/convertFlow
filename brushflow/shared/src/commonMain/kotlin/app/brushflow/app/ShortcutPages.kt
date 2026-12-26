package app.brushflow.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.editor.ChoicePicker
import app.brushflow.editor.Field
import app.brushflow.editor.NameWindow
import app.brushflow.editor.Rest
import app.brushflow.editor.TopBar
import app.brushflow.editor.Window
import app.brushflow.icons.Lines
import app.brushflow.menu.MenuPages
import app.brushflow.editor.Group
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import app.brushflow.ui.Switch
import app.brushflow.ui.Tabs
import app.brushflow.ui.flowRing
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

private val Orange = Color(0xFFF4764F)
private val Teal = Color(0xFF45B3B6)
private val Violet = Color(0xFF8F8FF0)
private val Pink = Color(0xFFDC6BB0)
private val Blue = Color(0xFF4A9FE3)
private val Green = Color(0xFF6FBF5F)
private val Yellow = Color(0xFFFFC53D)

private class Touch(val name: String, val how: String, val draw: DrawScope.(ink: Color) -> Unit)

/** A finger as a dot in an open ring, on a drawing 240 wide and 160 high. */
private fun DrawScope.finger(x: Float, y: Float, colour: Color, ink: Color) {
    drawCircle(colour, 17f, Offset(x, y))
    flowRing(ink, 27f, 5f, Offset(x, y))
}

private fun DrawScope.line(ink: Color, vararg points: Float) {
    val path = Path().apply {
        moveTo(points[0], points[1])
        for (i in 2 until points.size step 2) lineTo(points[i], points[i + 1])
    }
    drawPath(path, ink, style = Stroke(5f, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

private fun DrawScope.curve(ink: Color, build: Path.() -> Unit) = drawPath(Path().apply(build), ink, style = Stroke(5f, cap = StrokeCap.Round, join = StrokeJoin.Round))

private val Touches = listOf(
    Touch("Undo", "Tap with two fingers") { finger(90f, 92f, Orange, it); finger(150f, 78f, Teal, it) },
    Touch("Redo", "Tap with three fingers") { finger(70f, 96f, Orange, it); finger(120f, 74f, Violet, it); finger(170f, 92f, Teal, it) },
    Touch("Focus mode", "Tap with four fingers") { finger(55f, 102f, Orange, it); finger(97f, 74f, Pink, it); finger(143f, 74f, Blue, it); finger(186f, 102f, Green, it) },
    Touch("Zoom and turn", "Pinch, spread or twist") {
        finger(90f, 92f, Orange, it); finger(150f, 78f, Teal, it)
        line(it, 66f, 120f, 40f, 146f); line(it, 40f, 126f, 40f, 146f, 60f, 146f)
        line(it, 174f, 50f, 200f, 24f); line(it, 180f, 24f, 200f, 24f, 200f, 44f)
    },
    Touch("Cut, copy, paste", "Swipe down with three fingers") {
        finger(70f, 78f, Orange, it); finger(120f, 56f, Violet, it); finger(170f, 74f, Teal, it)
        line(it, 120f, 106f, 120f, 140f); line(it, 106f, 126f, 120f, 140f, 134f, 126f)
    },
    Touch("Quick ring", "Hold one finger still, for undo, pick a colour and more") {
        finger(120f, 90f, Yellow, it)
        curve(it) { moveTo(120f, 36f); cubicTo(150f, 36f, 172f, 58f, 174f, 86f) }
        line(it, 160f, 76f, 174f, 90f, 186f, 76f)
    },
    Touch("Snap a shape", "Draw, then keep the finger still") {
        curve(it) { moveTo(52f, 126f); cubicTo(44f, 60f, 90f, 34f, 126f, 34f); cubicTo(176f, 34f, 200f, 66f, 192f, 98f); cubicTo(180f, 140f, 90f, 150f, 60f, 104f) }
        drawCircle(Yellow, 48f, Offset(122f, 84f), style = Stroke(8f))
    },
    Touch("Pick a colour", "Hold one finger still") {
        curve(it) { moveTo(40f, 124f); cubicTo(70f, 84f, 86f, 134f, 114f, 104f); cubicTo(130f, 84f, 140f, 60f, 162f, 56f) }
        finger(178f, 52f, Yellow, it)
    },
)

/** What fingers do on the picture, drawn. */
@Composable
fun TouchShortcuts(app: App, upright: Boolean) {
    val p = LocalPalette.current
    val h = app.settings.habits
    // Only what is switched on.
    val shown = Touches.filter {
        when (it.name) {
            "Undo" -> h.twoFingerUndo
            "Redo" -> h.threeFingerRedo
            "Focus mode" -> h.fourFingerFocus
            "Zoom and turn" -> h.pinch || h.twist
            "Cut, copy, paste" -> h.swipeClipboard
            "Quick ring" -> h.rest == Rest.Ring
            "Snap a shape" -> h.holdToSnap
            else -> h.rest == Rest.Pick
        }
    }
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        Row(Modifier.fillMaxWidth().height(48.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            IconButton(Lines.ArrowLeft, "Back", shape = CircleShape, ground = p.panel) { app.back() }
            Label("Touch shortcuts", Modifier.weight(1f), 22, Strong)
            TopButton("Change shortcuts") { app.settingsPage = "Pen and touch" }
        }
        val columns = if (upright) 2 else 4
        Column(Modifier.fillMaxSize(), Arrangement.spacedBy(18.dp)) {
            for (row in shown.chunked(columns)) Row(Modifier.fillMaxWidth().weight(1f), Arrangement.spacedBy(18.dp)) {
                for (t in row) Column(Modifier.weight(1f).fillMaxSize().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(20.dp), Arrangement.spacedBy(4.dp)) {
                    Canvas(Modifier.fillMaxWidth().weight(1f)) {
                        val k = minOf(size.width / 240f, size.height / 160f).coerceAtMost(1.05f * density)
                        val at = Offset((size.width - 240 * k) / 2, (size.height - 160 * k) / 2)
                        drawContext.transform.translate(at.x, at.y)
                        scale(k, Offset.Zero) { with(t) { draw(p.text) } }
                        drawContext.transform.translate(-at.x, -at.y)
                    }
                    Label(t.name, size = 18, weight = Strong)
                    Box(Modifier.height(64.dp)) { Label(t.how, size = 15, colour = p.secondary, lines = 3) }
                }
                repeat(columns - row.size) { Box(Modifier.weight(1f)) }
            }
            if (shown.isEmpty()) Label("Every touch shortcut is switched off.", colour = p.secondary)
        }
    }
}

private val KeyTabs = listOf("Tools and commands", "Panel menus", "Toolbar", "Menus")
private const val DEFAULT = "brushFlow default"

/** Keys for a connected keyboard, and which tools and menu items show. */
@Composable
fun KeyboardShortcuts(app: App, upright: Boolean, start: String) {
    val p = LocalPalette.current
    val s = app.settings
    var tab by remember(start) { mutableStateOf(start) }
    var text by remember { mutableStateOf("") }
    var finding by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var asked by remember { mutableStateOf<KeyAction?>(null) }
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        TopBar(if (tab in KeyTabs.take(2)) "Keyboard shortcuts" else "Menus and Toolbar", "For a keyboard connected to the tablet".takeIf { tab in KeyTabs.take(2) } ?: "What shows and what doesn't", Lines.ArrowLeft, "Back", { app.back() }) {
            if (finding) Field(text, "", Modifier.width(220.dp), focus = true) { text = it }
            IconButton(Lines.Search, "Search", shape = CircleShape, ground = p.panel, on = finding) { finding = !finding; text = "" }
            TopButton("Reset to default") { app.set { if (tab in KeyTabs.take(2)) copy(keys = emptyMap(), keySet = "") else copy(hiddenMenu = emptySet(), habits = habits.copy(hiddenGroups = emptySet())) } }
            TopButton("Save set", true) { saving = true }
        }
        Column(Modifier.fillMaxSize().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(horizontal = 20.dp, vertical = 14.dp), Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Tabs(KeyTabs, tab, Modifier.weight(1f), { if (upright && it == KeyTabs[0]) "Tools" else it }) { tab = it }
                ChoicePicker("Set", s.keySet.ifEmpty { DEFAULT }, listOf(DEFAULT) + s.keySets.keys, Modifier.width(if (upright) 200.dp else 258.dp), { it }) { n -> app.keys.use(if (n == DEFAULT) "" else n) }
            }
            fun fits(name: String) = text.isBlank() || name.contains(text.trim(), true)
            when (tab) {
                "Toolbar" -> Rows(Group.entries.filter { fits(it.label) }, upright, { it.label }) { g ->
                    val on = g !in s.habits.hiddenGroups
                    // One group has to stay.
                    KeyRow(g.label, { app.habit { copy(hiddenGroups = if (on && hiddenGroups.size < Group.entries.size - 1) hiddenGroups + g else hiddenGroups - g) } }) { Switch(on) }
                }
                "Menus" -> Rows(MenuPages.flatMap { m -> m.sections.flatMap { it.items } }.filter { fits(it.name) }, upright, { "${it.menu}/${it.section}/${it.id}/${it.name}" }) { i ->
                    val key = i.id.ifEmpty { i.name }
                    val on = key !in s.hiddenMenu
                    KeyRow(i.name, { app.set { copy(hiddenMenu = if (on) hiddenMenu + key else hiddenMenu - key) } }, "${i.menu}, ${i.section}") { Switch(on) }
                }
                else -> Rows(app.keys.all.filter { it.panel == (tab == "Panel menus") && fits(it.name) }, upright, { it.id }) { a ->
                    val keys = app.keys.of(a.id)
                    KeyRow(a.name, { asked = a }) {
                        Box(Modifier.clip(RoundedCornerShape(10.dp)).background(p.control).padding(horizontal = 12.dp, vertical = 5.dp)) {
                            Label(keys.ifEmpty { "None" }, size = 14, weight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
    if (saving) NameWindow("Save set", "Keeps the keys as they are now under a name.", s.keySet, { saving = false }) { app.keys.save(it); saving = false }
    asked?.let { a -> KeyWindow(app, a) { asked = null } }
}

@Composable
private fun <T : Any> Rows(all: List<T>, upright: Boolean, key: (T) -> String, row: @Composable (T) -> Unit) = LazyVerticalGrid(
    GridCells.Fixed(if (upright) 2 else 3), Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(28.dp),
) { items(all, key) { row(it) } }

@Composable
private fun KeyRow(name: String, act: () -> Unit, below: String = "", end: @Composable () -> Unit) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxWidth().tap(name, onTap = act)) {
        Row(Modifier.fillMaxWidth().height(51.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Label(name, size = 15, weight = FontWeight.SemiBold)
                if (below.isNotEmpty()) Label(below, size = 12, colour = p.secondary)
            }
            end()
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(p.control))
    }
}

/** Waits for the keys that shall do [a]. */
@Composable
private fun KeyWindow(app: App, a: KeyAction, close: () -> Unit) {
    var keys by remember { mutableStateOf(app.keys.of(a.id)) }
    DisposableEffect(a) {
        app.keys.asked = { keys = it }
        onDispose { app.keys.asked = null }
    }
    val p = LocalPalette.current
    Window(a.name, close) {
        Label("Press the keys on your keyboard.", colour = p.secondary, size = 15)
        Box(Modifier.fillMaxWidth().height(72.dp).clip(RoundedCornerShape(16.dp)).background(p.control), Alignment.Center) { Label(keys.ifEmpty { "None" }, size = 22, weight = Strong) }
        Grid(listOf("No keys", "Cancel", "Save"), 3) { n, m ->
            Choice(n, m, on = n == "Save") {
                if (n != "Cancel") app.keys.set(a.id, if (n == "Save") keys else "")?.let { app.editor.say("$it has no keys now") }
                close()
            }
        }
    }
}

private val Kinds = linkedMapOf("brushes" to "Brushes", "tools" to "Tools", "patterns" to "Patterns", "customShapes" to "Shapes", "contours" to "Contours")

/** Every preset by its kind, to rename, sort or delete. */
@Composable
fun PresetManager(app: App, upright: Boolean) {
    val p = LocalPalette.current
    val e = app.editor
    var kind by remember { mutableStateOf("brushes") }
    var all by remember { mutableStateOf<List<String>>(emptyList()) }
    var round by remember { mutableStateOf(0) }
    var on by remember(kind) { mutableStateOf(-1) }
    var naming by remember { mutableStateOf(false) }
    val id = "edit.presets.presetManager"
    LaunchedEffect(kind, round) {
        val told = e.ask { e.engine.command(id, JsonObject(mapOf("action" to JsonPrimitive("list"), "kind" to JsonPrimitive(kind)))) }?.jsonObject?.get(kind)?.jsonArray.orEmpty()
        all = told.map { (it as? JsonPrimitive ?: it.jsonObject["name"] as? JsonPrimitive)?.contentOrNull.orEmpty() }
    }
    fun act(action: String, more: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit = {}) = e.command(id, {
        e.engine.command("brushflow.keepLibrary")
        e.book.read()
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) { round++ }
    }) {
        put("action", action)
        put("kind", kind)
        put("index", on)
        more()
    }
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        TopBar("Preset Manager", "${all.size} ${Kinds.getValue(kind).lowercase()}", Lines.ArrowLeft, "Back", { app.back() }) {}
        Column(Modifier.fillMaxSize().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(20.dp), Arrangement.spacedBy(12.dp)) {
            Tabs(Kinds.keys.toList(), kind, Modifier.fillMaxWidth(), { Kinds.getValue(it) }) { kind = it }
            Box(Modifier.weight(1f)) {
                LazyVerticalGrid(GridCells.Fixed(if (upright) 3 else 5), Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(all.indices.toList()) { i -> Choice(all[i], Modifier.fillMaxWidth(), on = i == on, side = 8.dp) { on = if (on == i) -1 else i } }
                }
                if (all.isEmpty()) Label("Nothing of this kind yet.", Modifier.align(Alignment.Center), colour = p.secondary)
            }
            val any = on in all.indices
            Grid(listOf("Rename", "Move forward", "Move back", "Delete"), 4) { n, m ->
                Choice(n, m, enabled = any && when (n) { "Move forward" -> on > 0; "Move back" -> on < all.lastIndex; else -> true }) {
                    when (n) {
                        "Rename" -> naming = true
                        "Move forward" -> { act("move") { put("to", on - 1) }; on-- }
                        "Move back" -> { act("move") { put("to", on + 1) }; on++ }
                        else -> { act("delete"); on = -1 }
                    }
                }
            }
        }
    }
    if (naming) NameWindow("Rename", "", all.getOrElse(on) { "" }, { naming = false }) { n -> act("rename") { put("newName", n) }; naming = false }
}
