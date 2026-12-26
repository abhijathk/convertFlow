package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.brushflow.engine.EngineError
import app.brushflow.engine.Layer
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.flowRing
import app.brushflow.ui.shade
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlin.math.max
import kotlin.math.roundToInt

/** A colour that a finger carries to where it shall go. Places are in the window's pixels. */
class ColourDrop(private val e: Editor) {
    var colour by mutableStateOf<Color?>(null)
        private set
    var at by mutableStateOf(Offset.Zero)
        private set

    /** Where the picture area and the rows of the layers lie. */
    var picture = Rect.Zero
    val rows = HashMap<Long, Rect>()

    val row: Layer? get() = if (colour == null) null else rows.entries.firstOrNull { at in it.value }?.let { r -> e.picture?.layers?.firstOrNull { it.id == r.key } }
    private val inPicture get() = at in picture && row == null

    /** What lifting the finger would do, or null where it would do nothing. */
    val words: String? get() = when {
        row != null -> "Fill ${row?.name}"
        inPicture -> if (e.picture?.hasSelection == true) "Fill the selection" else "Fill here"
        else -> null
    }

    fun take(c: Color, from: Offset) {
        colour = c
        at = from
    }

    fun carry(by: Offset) { at += by }

    fun leave() { colour = null }

    fun drop() {
        val c = colour ?: return
        val on = row
        val here = inPicture
        colour = null
        when {
            on != null -> e.fillLayer(on, c)
            here -> e.pour(e.view.toPicture(at - picture.topLeft), c)
        }
    }
}

/** Gives a layer the colour the way its kind takes one: text and shapes stay what they are. */
fun Editor.fillLayer(l: Layer, c: Color = colour) = when (l.kind) {
    "Type" -> command("type.setStyle") { put("layer", l.id); put("color", c.hex) }
    "Shape" -> command("shape.edit") { put("layer", l.id); put("fill", c.hex) }
    "Fill" -> command("layer.fill.solidColor.set") { put("layer", l.id); put("color", c.hex) }
    "Pixel" -> fillWith(l.id, c)
    else -> say("${l.name} takes no colour")
}

/** Fills the layer, or what is selected of it, and has it in hand after that. */
private fun Editor.fillWith(layer: Long, c: Color) = run {
    if (picture?.activeLayer != layer) engine.command("layer.select", buildJsonObject { put("layer", layer) })
    engine.command("edit.fill", buildJsonObject { put("color", c.hex) })
    strokeDone()
}.let {}

/** Drops [c] at [p]: into the selection, on the text or shape there, or into the area of like colour. */
fun Editor.pour(p: Offset, c: Color) {
    run {
        val hit = try {
            engine.command("layer.pickAt", buildJsonObject { put("x", p.x); put("y", p.y); put("select", false) }).jsonObject.word("layer").toLongOrNull()
        } catch (_: EngineError) {
            null
        }
        val l = engine.inspect()?.layers?.firstOrNull { it.id == hit }
        // A tint or a group holds no colour itself, so the paint under the finger takes it.
        if (l?.kind == "Pixel" && picture?.active?.kind != "Pixel") engine.command("layer.select", buildJsonObject { put("layer", l.id) })
        withContext(Dispatchers.Main) {
            when {
                picture?.hasSelection == true -> picture?.active?.let { fillLayer(it, c) }
                l != null && (l.kind == "Type" || l.kind == "Shape") -> fillLayer(l, c)
                else -> bucket(p, c.hex)
            }
        }
    }
}

/** The paint bucket. With a reference layer, that one says where the colour stops. */
fun Editor.bucket(p: Offset, c: String) {
    val s = of(Tool.PaintBucket)
    val lines = reference?.takeIf { r -> r != picture?.activeLayer && picture?.layers?.any { it.id == r } == true && !s.allLayers }
    command(if (lines == null) Tool.PaintBucket.command else "brushflow.pour") {
        put("x", p.x)
        put("y", p.y)
        put("tolerance", s.tolerance * 2.55f)
        put("opacity", max(1f, s.opacity))
        if (lines == null) put("sampleAllLayers", s.allLayers) else put("reference", lines)
        put("color", c)
    }
}

/** Lets a finger pull [colour] out and drop it on the picture or a layer. */
internal fun Modifier.carries(e: Editor, colour: Color): Modifier = composed {
    val now by rememberUpdatedState(colour)
    var place by remember { mutableStateOf<LayoutCoordinates?>(null) }
    onGloballyPositioned { place = it }.pointerInput(e) {
        detectDragGestures(
            onDragStart = { from -> place?.takeIf { it.isAttached }?.let { e.drop.take(now, it.localToRoot(from)) } },
            onDragEnd = { e.drop.drop() },
            onDragCancel = { e.drop.leave() },
        ) { change, by ->
            change.consume()
            e.drop.carry(by)
        }
    }
}

/** The row of a layer, for a colour that is dropped on it. */
@Composable
internal fun Modifier.catches(e: Editor, layer: Long): Modifier {
    DisposableEffect(layer) { onDispose { e.drop.rows.remove(layer) } }
    return onGloballyPositioned { e.drop.rows[layer] = it.boundsInRoot() }
}

/** The colour above the finger that carries it, with what it would fill. */
@Composable
internal fun Carried(e: Editor, origin: Offset) {
    val c = e.drop.colour ?: return
    val p = LocalPalette.current
    Canvas(Modifier.offset { (e.drop.at - origin).round() - IntOffset(32.dp.roundToPx(), 84.dp.roundToPx()) }.size(64.dp)) {
        drawCircle(p.panel, 32.dp.toPx())
        drawCircle(c, 20.dp.toPx())
        flowRing(p.text, 26.dp.toPx(), 4.dp.toPx())
    }
    val words = e.drop.words ?: return
    val shape = RoundedCornerShape(16.dp)
    Box(
        Modifier.offset { (e.drop.at - origin).round() + IntOffset(40.dp.roundToPx(), -70.dp.roundToPx()) }
            .shade(16.dp, 4.dp, .4f, shape).background(p.panel, shape).padding(horizontal = 14.dp, vertical = 9.dp),
    ) { Label(words, weight = FontWeight.SemiBold) }
}

private fun Offset.round() = IntOffset(x.roundToInt(), y.roundToInt())
