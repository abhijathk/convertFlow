package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import app.brushflow.icons.Ground
import app.brushflow.icons.ToolIcon
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.shade
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

private const val COLUMNS = 4

/**
 * The twelve tool groups. A tap takes the group's tool. A long press opens the group's window without lifting the
 * finger: slide to a tool and lift, or lift at once and tap one.
 */
@Composable
fun ToolBar(e: Editor, upright: Boolean, modifier: Modifier) {
    val p = LocalPalette.current
    val haptic = LocalHapticFeedback.current
    val habits by rememberUpdatedState(e.habits)
    var open by remember { mutableStateOf<Group?>(null) }
    var under by remember { mutableStateOf<Tool?>(null) }
    val buttons = remember { HashMap<Group, Rect>() }
    val cells = remember { HashMap<Tool, Rect>() }
    val here = remember { arrayOfNulls<LayoutCoordinates>(1) }

    fun take(t: Tool, chosen: Boolean = true) {
        open = null
        under = null
        e.pick(t)
        // The bar's own button only opens the guides. Picking one from the group shows it.
        if (chosen) t.guide?.let { k -> e.guide.set { copy(kind = k) } }
        e.say(t.label)
    }

    val touch = Modifier.onPlaced { here[0] = it }.pointerInput(e) {
        awaitEachGesture {
            val down = awaitFirstDown()
            down.consume()
            fun root(o: Offset) = here[0]?.localToRoot(o) ?: o
            val group = buttons.entries.firstOrNull { it.value.contains(root(down.position)) }?.key ?: return@awaitEachGesture
            var lifted = false
            withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis) {
                while (true) {
                    val c = awaitPointerEvent().changes.first()
                    c.consume()
                    if (!c.pressed) { lifted = true; break }
                    if ((c.position - down.position).getDistance() > viewConfiguration.touchSlop * 2) break
                }
            }
            if (lifted) {
                val t = e.lead[group] ?: group.tools.first()
                // A second tap on the group in use shows what else it holds.
                if (e.tool.group == group) open = group else take(t, false)
                return@awaitEachGesture
            }
            if (!habits.toolWindow) return@awaitEachGesture
            open = group
            while (true) {
                val c = awaitPointerEvent().changes.first()
                c.consume()
                val at = root(c.position)
                val now = cells.entries.firstOrNull { it.key.group == group && it.value.contains(at) }?.key
                if (now != under && now != null && habits.ticks) haptic.performHapticFeedback(HapticFeedbackType.SegmentTick)
                under = now
                if (!c.pressed) break
            }
            under?.let { take(it) }
        }
    }
    val shape = RoundedCornerShape(23.dp)
    @Composable
    fun buttons(cell: Modifier) = Group.entries.filter { it !in e.habits.hiddenGroups }.forEach { g ->
        val on = e.tool.group == g
        val lead = e.lead[g] ?: g.tools.first()
        val ink = if (on) p.onAccent else p.text
        val name = if (lead == g.tools.first()) g.label else lead.label
        Box(
            cell.clip(RoundedCornerShape(16.dp)).background(if (on) p.accent else Color.Transparent)
                .onGloballyPositioned { buttons[g] = it.boundsInRoot() }
                .semantics(mergeDescendants = true) {
                    contentDescription = name
                    role = Role.Button
                    selected = on
                    onClick { take(lead, false); true }
                    onLongClick("Show the group") { open = g; true }
                },
            Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Box(Modifier.size(25.dp), Alignment.Center) {
                    ToolIcon(if (lead == g.tools.first()) g.icon else lead.icon, ink, 25.dp, ground = if (on) Ground.Active else Ground.Panel)
                    if (g != Group.More || !upright) Mark(ink)
                }
                if (e.habits.toolNames && !(upright && e.habits.narrowTools)) Label(short(g, lead), size = 12, weight = FontWeight.SemiBold, colour = ink)
            }
        }
    }
    Box(modifier) {
        if (upright) Column(
            Modifier.width(barWidth(e)).fillMaxHeight().clip(shape).background(p.panel).then(touch).padding(horizontal = if (e.habits.narrowTools) 5.dp else 8.dp, vertical = 7.dp),
            Arrangement.spacedBy(1.dp),
        ) { buttons(Modifier.weight(1f).fillMaxWidth()) }
        else Row(Modifier.fillMaxWidth().height(50.dp).then(touch), Arrangement.spacedBy(2.dp)) { buttons(Modifier.weight(1f).fillMaxHeight()) }
        open?.let { g -> HoldWindow(e, g, under, upright, buttons[g], here[0], cells, { open = null; under = null }) { take(it) } }
    }
}

/** How wide the bar is beside the picture. */
internal fun barWidth(e: Editor) = if (e.habits.narrowTools) 58.dp else 84.dp

/** The bar's label is one short word; a tool with a longer name keeps its group's. */
private fun short(g: Group, t: Tool) = if (t == g.tools.first() || t.label.length > 8) g.label else t.label

/** The small sign that a button holds more tools. */
@Composable
private fun Mark(ink: Color) = Canvas(Modifier.requiredSize(4.dp).offset(16.dp, 10.dp)) {
    val s = size.width
    drawPath(Path().apply { moveTo(s, 0f); lineTo(s, s); lineTo(0f, s); close() }, ink, .5f)
}

@Composable
private fun HoldWindow(
    e: Editor,
    group: Group,
    under: Tool?,
    upright: Boolean,
    button: Rect?,
    bar: LayoutCoordinates?,
    cells: HashMap<Tool, Rect>,
    close: () -> Unit,
    take: (Tool) -> Unit,
) {
    val p = LocalPalette.current
    if (button == null || bar == null) return
    val density = androidx.compose.ui.platform.LocalDensity.current
    val at = with(density) {
        val area = bar.boundsInRoot()
        val rows = ceil(group.tools.size / COLUMNS.toFloat()).toInt()
        val high = (16 + rows * 52 + (rows - 1) * 4).dp.toPx()
        val wide = (16 + minOf(COLUMNS, group.tools.size) * 56 - 4).dp.toPx()
        if (upright) IntOffset(if (e.habits.toolsRight) (-wide - 10.dp.toPx()).roundToInt() else (barWidth(e) + 10.dp).roundToPx(), (button.center.y - area.top - high / 2).coerceIn(0f, max(0f, area.height - high)).roundToInt())
        else IntOffset((button.center.x - area.left - wide / 2).coerceIn(0f, max(0f, area.width - wide)).roundToInt(), (-high - 14.dp.toPx()).roundToInt())
    }
    cells.keys.retainAll(group.tools.toSet())
    Popup(offset = at, onDismissRequest = close, properties = PopupProperties(focusable = false, clippingEnabled = false)) {
        val origin = remember { arrayOfNulls<LayoutCoordinates>(1) }
        Box {
            Column(
                Modifier.onPlaced { origin[0] = it }.shade(34.dp, 10.dp, .6f, RoundedCornerShape(22.dp)).clip(RoundedCornerShape(22.dp)).background(p.panel)
                    .pointerInput(group) {
                        awaitEachGesture {
                            val c = awaitFirstDown()
                            c.consume()
                            val q = origin[0]?.localToRoot(c.position) ?: c.position
                            val area = bar.boundsInRoot()
                            val spot = q + Offset(at.x.toFloat(), at.y.toFloat()) + area.topLeft
                            do { val ev = awaitPointerEvent(); ev.changes.forEach { it.consume() } } while (ev.changes.any { it.pressed })
                            cells.entries.firstOrNull { it.value.contains(spot) }?.let { take(it.key) }
                        }
                    }.padding(8.dp),
                Arrangement.spacedBy(4.dp),
            ) {
                for ((row, tools) in group.tools.chunked(COLUMNS).withIndex()) Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    for ((column, t) in tools.withIndex()) {
                        val on = t == e.tool
                        with(density) {
                            // Cells are known by where they must be: the finger that opened the window belongs to the bar.
                            val area = bar.boundsInRoot()
                            val x = area.left + at.x + (8 + column * 56).dp.toPx()
                            val y = area.top + at.y + (8 + row * 56).dp.toPx()
                            cells[t] = Rect(x, y, x + 52.dp.toPx(), y + 52.dp.toPx())
                        }
                        Box(
                            Modifier.size(52.dp).semantics(mergeDescendants = true) {
                                contentDescription = t.label
                                role = Role.Button
                                selected = on
                                onClick { take(t); true }
                            },
                            Alignment.Center,
                        ) {
                            Box(
                                Modifier.size(52.dp).clip(RoundedCornerShape(15.dp))
                                    .background(if (on) p.accent else if (t == under) p.selectedRow else Color.Transparent),
                                Alignment.Center,
                            ) { ToolIcon(t.icon, if (on) p.onAccent else p.text, 26.dp, ground = if (on) Ground.Active else Ground.Panel) }
                            if (t == under) Box(
                                Modifier.requiredSize(70.dp).background(Color(0x40808080), CircleShape).border(2.dp, Color(0xE6FFFFFF), CircleShape),
                            )
                        }
                    }
                }
            }
            if (under != null && e.habits.nameWhileSliding) {
                val i = group.tools.indexOf(under)
                Box(
                    Modifier.offset((8 + i % COLUMNS * 56 + 26 - 90).dp, (8 + i / COLUMNS * 56 - 62).dp).width(180.dp),
                    Alignment.Center,
                ) {
                    val shape = RoundedCornerShape(14.dp)
                    Box(Modifier.shade(16.dp, 4.dp, .45f, shape).clip(shape).background(Color(0xFFFDF6E6)).padding(horizontal = 14.dp, vertical = 10.dp)) {
                        Label(under.label, size = 14, weight = FontWeight.SemiBold, colour = Color(0xFF1B1E25))
                    }
                }
            }
        }
    }
}
