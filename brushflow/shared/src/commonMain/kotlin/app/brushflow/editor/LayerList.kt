package app.brushflow.editor

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import app.brushflow.engine.Layer
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.outline
import app.brushflow.ui.tap
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.abs
import kotlin.math.roundToInt

internal fun iconOf(l: Layer): Icon = when (l.kind) {
    "Text", "Type" -> Lines.Type
    "Adjustment" -> Lines.Spline
    "Group", "Artboard" -> if (l.expanded) Lines.FolderOpen else Lines.Folder
    "Fill" -> Lines.PaintBucket
    "Filter" -> Lines.SlidersHorizontal
    "Shape" -> Lines.Hexagon
    "Smart Object" -> Lines.Box
    else -> Lines.Paintbrush
}

private fun detail(l: Layer): String {
    val how = "${(l.opacity * 100).roundToInt()}%"
    val what = when (l.kind) {
        "Text", "Type" -> "Type"
        "Adjustment", "Group", "Fill", "Filter", "Shape" -> if (l.blend == "Normal" || l.blend == "Pass Through") l.kind else l.blend
        else -> l.blend
    }
    val more = when {
        l.locked -> "locked"
        l.clipped -> "clipped"
        l.alphaLocked -> "alpha lock"
        l.hasMask -> "mask"
        else -> null
    }
    return if (more != null && l.opacity == 1f) "$what · $more" else "$what · $how"
}

private val ROW = 60.dp
private val GAP = 2.dp

/** Where a layer that is being carried would land: in front of the row at this place, or in the group there. */
private data class Landing(val row: Int, val into: Boolean)

/** The rows of the layers. Tap to select, swipe left for Lock, Copy and Delete, swipe right to select one more, hold for a menu, hold and drag to move, pinch to merge. */
@Composable
internal fun LayerRows(e: Editor) {
    val rows = buildList {
        var hidden = Int.MAX_VALUE
        for (l in e.picture?.layers.orEmpty()) {
            if (l.depth > hidden) continue
            hidden = if ((l.kind == "Group" || l.kind == "Artboard") && !l.expanded) l.depth else Int.MAX_VALUE
            add(l)
        }
    }
    val p = LocalPalette.current
    val step = with(LocalDensity.current) { (ROW + GAP).toPx() }
    var swiped by remember { mutableStateOf<Long?>(null) }
    var menu by remember { mutableStateOf<Long?>(null) }
    var renaming by remember { mutableStateOf<Long?>(null) }
    var carried by remember { mutableStateOf<Long?>(null) }
    var by by remember { mutableStateOf(0f) }
    val shown by rememberUpdatedState(rows)

    fun landing(): Landing? {
        val from = shown.indexOfFirst { it.id == carried }
        if (from < 0) return null
        val at = from + .5f + by / step
        val row = at.toInt().coerceIn(0, shown.lastIndex)
        // Not into itself, nor into what it holds.
        val end = (from + 1..shown.lastIndex).firstOrNull { shown[it].depth <= shown[from].depth } ?: shown.size
        val part = at - row
        val into = shown[row].kind in listOf("Group", "Artboard") && part in .3f..<.7f
        val to = if (into) row else (at + .5f).toInt().coerceIn(0, shown.size)
        return if (into && row in from..<end || !into && to in from..end) null else Landing(to, into)
    }

    fun drop() {
        val l = landing()
        val id = carried
        carried = null
        if (l == null || id == null) return
        e.command("layer.moveTo") {
            put("layer", id)
            put("target", shown[l.row.coerceAtMost(shown.lastIndex)].id)
            put("position", if (l.into) "into" else if (l.row > shown.lastIndex) "below" else "above")
        }
    }

    fun merge(a: Int, b: Int) {
        val ids = shown.subList(minOf(a, b), maxOf(a, b) + 1).map { it.id }
        e.run {
            try {
                e.together(listOf("layer.select" to buildJsonObject { putJsonArray("layers") { ids.forEach { add(it) } } }, "layer.mergeLayers" to buildJsonObject {}))
            } finally {
                e.strokeDone()
            }
        }
    }

    Box {
        Column(
            Modifier.pointerInput(step) {
                awaitEachGesture {
                    // Two fingers on two rows, drawn together.
                    var start: Pair<Float, Float>? = null
                    var last = 0f to 0f
                    do {
                        val ev = awaitPointerEvent(PointerEventPass.Initial)
                        val down = ev.changes.filter { it.pressed }
                        if (down.size == 2) {
                            val (a, b) = down.map { it.position.y }.sorted()
                            if (start == null) start = a to b
                            last = a to b
                            ev.changes.forEach { it.consume() }
                        }
                    } while (ev.changes.any { it.pressed })
                    val (a, b) = start ?: return@awaitEachGesture
                    val (i, j) = (a / step).toInt() to (b / step).toInt()
                    if (i != j && i >= 0 && j <= shown.lastIndex && last.second - last.first < (b - a) * .6f) merge(i, j)
                }
            },
            Arrangement.spacedBy(GAP),
        ) {
            for (l in rows) androidx.compose.runtime.key(l.id) {
                val mine = carried == l.id
                Box(
                    Modifier.zIndex(if (mine) 1f else 0f).graphicsLayer { if (mine) { translationY = by; alpha = .85f } }.pointerInput(l.id) {
                        // A row that is let go where it was held shows its menu.
                        fun open() {
                            carried = null
                            if (e.picture?.activeLayer != l.id) e.command("layer.select") { put("layer", l.id) }
                            menu = l.id
                        }
                        detectDragGesturesAfterLongPress(
                            onDragStart = { carried = l.id; by = 0f; swiped = null },
                            // The part of the row under the finger may have taken the lift for a tap. A row that goes away ends here too, unheld.
                            onDragCancel = { if (carried == l.id && abs(by) < 10.dp.toPx()) open() else carried = null },
                            onDragEnd = { if (abs(by) < 10.dp.toPx()) open() else drop() },
                        ) { c, d -> c.consume(); by += d.y }
                    },
                ) {
                    if (swiped == l.id) Swiped(e, l) { swiped = null } else LayerRow(e, l) { left -> if (left) swiped = l.id else { swiped = null; e.command("layer.select") { put("layer", l.id); put("mode", "toggle") } } }
                    if (menu == l.id) QuickLayerMenu(e, l, { renaming = l.id }) { menu = null }
                    if (renaming == l.id) RenameLayer(e, l) { renaming = null }
                }
            }
        }
        landing()?.let { to ->
            val y = (ROW + GAP) * to.row
            if (to.into) Box(Modifier.offset(y = y).fillMaxWidth().height(ROW).outline(true, 16.dp))
            else Box(Modifier.offset(y = y - 2.dp).padding(start = 10.dp + 14.dp * (rows.getOrNull(to.row)?.depth ?: 0)).fillMaxWidth().height(3.dp).clip(RoundedCornerShape(2.dp)).background(p.accent))
        }
    }
}

/** What a swipe to the left brings out. */
@Composable
private fun Swiped(e: Editor, l: Layer, close: () -> Unit) {
    val p = LocalPalette.current
    Row(Modifier.fillMaxWidth().height(ROW).clip(RoundedCornerShape(16.dp)).background(p.control)) {
        Row(Modifier.width(104.dp).fillMaxHeight().tap("Close") { close() }.padding(start = 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)).background(p.panel), Alignment.Center) { Thumb(e, l) }
            Label(l.name, weight = FontWeight.SemiBold)
        }
        @Composable
        fun act(name: String, wide: Float, ground: Color, ink: Color, run: () -> Unit) =
            Box(Modifier.weight(wide).fillMaxHeight().background(ground).tap("$name ${l.name}") { close(); run() }, Alignment.Center) { Label(name, size = 13, weight = FontWeight.SemiBold, colour = ink) }
        act(if (l.locked) "Unlock" else "Lock", 1f, p.control, p.text) { e.lockAll(l, !l.locked) }
        act("Copy", 1.2f, p.track, p.text) { e.command("layer.duplicate") { put("layer", l.id) } }
        act("Delete", 1.2f, Color(0xFFE0483E), Color.White) { e.command("layer.delete") { put("layer", l.id) } }
    }
}

@Composable
private fun Thumb(e: Editor, l: Layer) {
    val image = e.thumbnails[l.id]
    if (image != null) Image(image, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) else LineIcon(iconOf(l), LocalPalette.current.text, 20.dp)
}

@Composable
private fun LayerRow(e: Editor, l: Layer, onSwipe: (left: Boolean) -> Unit) {
    val p = LocalPalette.current
    val on = l.id == e.picture?.activeLayer
    var shift by remember { mutableStateOf(0f) }
    val far = with(LocalDensity.current) { 56.dp.toPx() }
    Row(
        Modifier.catches(e, l.id).fillMaxWidth().height(ROW)
            .draggable(
                rememberDraggableState { shift = (shift + it).coerceIn(-far * 2, far * 1.5f) }, Orientation.Horizontal,
                onDragStopped = { if (abs(shift) > far) onSwipe(shift < 0); shift = 0f },
            )
            .graphicsLayer { translationX = shift }
            .clip(RoundedCornerShape(16.dp)).background(if (on || l.selected) p.selectedRow else Color.Transparent)
            .outline(e.drop.row?.id == l.id, 16.dp)
            .padding(start = 10.dp + 14.dp * l.depth.coerceAtMost(4)),
        Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(56.dp, 44.dp).clip(RoundedCornerShape(10.dp)).background(p.control).tap("${l.name} picture") {
                if (l.kind == "Group" || l.kind == "Artboard") e.command("layer.setExpanded") { put("layer", l.id); put("expanded", !l.expanded) }
                else e.command("layer.select") { put("layer", l.id) }
            },
            Alignment.Center,
        ) { Thumb(e, l) }
        Column(
            Modifier.weight(1f).height(48.dp).tap(l.name) { e.command("layer.select") { put("layer", l.id) } },
            Arrangement.spacedBy(3.dp, Alignment.CenterVertically),
        ) {
            Label(l.name, weight = FontWeight.SemiBold)
            Label(detail(l), size = 13, colour = p.secondary)
        }
        e.masks[l.id]?.let { mask ->
            val held = on && e.picture?.channels?.target?.kind == "layerMask"
            Image(mask, null, Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)).outline(held, 10.dp).tap("Mask of ${l.name}") { e.maskInHand(l.id, !held) }, contentScale = ContentScale.Crop)
        }
        IconButton(if (l.visible) Lines.Eye else Lines.EyeOff, if (l.visible) "Hide ${l.name}" else "Show ${l.name}") { e.props(l.id) { put("visible", !l.visible) } }
    }
}
