package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.dp
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.serialization.json.addJsonArray
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.roundToInt

private enum class Way(val label: String, val id: String) {
    Free("Scale", "freeTransform"), Uniform("Uniform", "scale"), Rotate("Rotate", "rotate"), Skew("Skew", "skew"),
    Distort("Distort", "distort"), Perspective("Perspective", "perspective")
}

/** Moves, scales, turns and bends the layer in a frame. The layer follows the finger. */
class TransformTask(private val e: Editor, how: String, private val start: Corners) : Task("Transform") {
    override val buttons get() = false
    private var way by mutableStateOf(Way.entries.firstOrNull { it.id == how } ?: Way.Free)
    private var frame by mutableStateOf(start)
    private var sampling by mutableStateOf("bicubicAutomatic")
    private var snap by mutableStateOf(true)
    private var keep by mutableStateOf(false)
    private var magnetic by mutableStateOf(true)
    private var snapped by mutableStateOf(false to false)
    private var grabbed = NOTHING
    private var last = Offset.Zero
    private var before = start

    private fun show(last: Boolean) {
        e.live("edit.transform", buildJsonObject {
            putJsonArray("rect") { add(start.a.x); add(start.a.y); add(start.c.x); add(start.c.y) }
            putJsonArray("quad") { for (p in frame.all) addJsonArray { add(p.x); add(p.y) } }
            put("interpolation", sampling)
        }, last)
    }

    private fun change(f: Corners) {
        frame = f
        show(false)
    }

    override fun finish() = e.keepLive().let {}
    override fun leave() = finish()
    override fun cancel() = e.dropLive().let {}

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        last = e.view.toPicture(at)
        before = frame
        val s = frame.map(e.view::toScreen)
        val stem = stemOf(s, 37f * reach / 26f)
        grabbed = when {
            (stem - at).getDistance() < reach -> STEM
            else -> frame.grab(e, at, reach) ?: if (last in frame) INSIDE else if (way == Way.Rotate) STEM else NOTHING
        }
        return grabbed != NOTHING
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        val g = grabbed
        val by = p - last
        when {
            g == INSIDE -> {
                var next = before.moved(by)
                var x = false
                var y = false
                if (snap) {
                    val near = 7 / e.view.scale * (e.margin / 25)
                    val off = Offset(e.view.picture.width / 2, e.view.picture.height / 2) - next.middle
                    x = abs(off.x) < near
                    y = abs(off.y) < near
                    next = next.moved(Offset(if (x) off.x else 0f, if (y) off.y else 0f))
                }
                snapped = x to y
                change(next)
            }
            g == STEM || (way == Way.Rotate && g >= 0) -> {
                val m = before.middle
                val turn = ((atan2(p.y - m.y, p.x - m.x) - atan2(last.y - m.y, last.x - m.x)) * 180 / PI).toFloat()
                change(before.turned(turn + catch(before.angle + turn)))
            }
            g < 0 -> Unit
            way == Way.Distort && g % 2 == 0 -> change(before.with(g / 2, p))
            way == Way.Perspective && g % 2 == 0 -> change(before.leaned(g / 2, by))
            way == Way.Skew && g % 2 == 1 -> change(before.skewed(g, by))
            else -> change(before.pulled(g, p, keep || way == Way.Uniform))
        }
    }

    /** What is missing to the next 15° when it is close. */
    private fun catch(angle: Float): Float {
        if (!magnetic) return 0f
        val near = (angle / 15).roundToInt() * 15f
        return if (abs(near - angle) < 2.5f) near - angle else 0f
    }

    override fun up(e: Editor) {
        grabbed = NOTHING
        snapped = false to false
    }

    override fun DrawScope.over(e: Editor) {
        val v = e.view
        val dash = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 5.dp.toPx()))
        val (w, h) = v.picture.width to v.picture.height
        if (snapped.first) drawLine(Color(0xFF45B3B6), v.toScreen(Offset(w / 2, 0f)), v.toScreen(Offset(w / 2, h)), 1.5.dp.toPx(), pathEffect = dash)
        if (snapped.second) drawLine(Color(0xFF45B3B6), v.toScreen(Offset(0f, h / 2)), v.toScreen(Offset(w, h / 2)), 1.5.dp.toPx(), pathEffect = dash)
        frame(e, frame, Color(0xFFFFC53D), stem = true)
    }

    private fun turnTo(a: Float) = change(frame.turned(a - frame.angle))

    @Composable
    override fun RowScope.Bar(e: Editor) {
        for ((name, w) in listOf("Free" to Way.Free, "Uniform" to Way.Uniform, "Distort" to Way.Distort)) Choice(name, on = way == w, side = 13.dp) { way = w }
        Choice("Warp", side = 13.dp) { e.finishTask(); e.warp() }
        ValueSlider("Angle", frame.angle, -180f..180f, Modifier.weight(1f), text = { "${it.roundToInt()}°".replace('-', '−') }) { turnTo(it.roundToInt() + catch(it.roundToInt().toFloat())) }
        Choice("Reset", side = 13.dp) { change(start) }
        Choice("Done", side = 13.dp) { e.finishTask() }
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val m = frame.middle
        val picks: List<@Composable (Modifier) -> Unit> = listOf(
            { NumberField("X", m.x, it, "px") { x -> change(frame.moved(Offset(x - frame.middle.x, 0f))) } },
            { NumberField("Y", m.y, it, "px") { y -> change(frame.moved(Offset(0f, y - frame.middle.y))) } },
            { NumberField("Width", frame.width / start.width * 100, it, "%") { w -> if (w > 0) (w / 100 * start.width / frame.width).let { k -> scale(k, if (keep) k else 1f) } } },
            { NumberField("Height", frame.height / start.height * 100, it, "%") { h -> if (h > 0) (h / 100 * start.height / frame.height).let { k -> scale(if (keep) k else 1f, k) } } },
            { NumberField("Angle", frame.angle, it, "°", onChange = ::turnTo) },
            { ChoicePicker("Sampling", sampling, listOf("bicubicAutomatic", "bicubic", "bicubicSmoother", "bicubicSharper", "bilinear", "nearest"), it, { n -> if (n == "bicubicAutomatic") "Automatic" else words(n) }) { n -> sampling = n; show(false) } },
        )
        if (LocalUpright.current) {
            Pairs(*picks.take(4).toTypedArray())
            Turns(listOf("Rotate 90°", "Flip Horizontal", "Flip Vertical", "Fit to canvas"))
            return
        }
        Pairs(*picks.toTypedArray())
        Heading("Transform")
        Grid(listOf(Way.Free, Way.Rotate, Way.Skew, Way.Distort, Way.Perspective, null), 3) { w, mod ->
            if (w == null) Choice("Warp", mod, side = 2.dp) { e.finishTask(); e.warp() } else Choice(w.label, mod, on = way == w, side = 2.dp) { way = w }
        }
        Bends()
    }

    @Composable
    private fun ColumnScope.Bends() {
        fun go(act: () -> Unit) = { e.finishTask(); act() }
        Grid(listOf("Again" to { e.leaveTask(); e.menu("edit.transform.again") }, "Puppet Warp" to go { e.puppet() }, "Perspective Warp" to go { e.perspectiveWarp() }), 3) { (n, act), m -> Choice(n, m, side = 2.dp, onTap = act) }
        Heading("Split the warp")
        Grid(listOf(Cut.Across, Cut.Down, Cut.Both, Cut.Remove), 2) { c, m -> Choice(c.label, m, side = 4.dp) { e.finishTask(); e.warp(c) } }
    }

    @Composable
    private fun Turns(names: List<String>) = Grid(names, 2) { n, mod ->
        Choice(n, mod, side = 4.dp) {
            val m = frame.middle
            when (n) {
                "Rotate 180°" -> change(frame.turned(180f))
                "Rotate 90°", "90° Clockwise" -> change(frame.turned(90f))
                "90° Counter Clockwise" -> change(frame.turned(-90f))
                "Flip Horizontal" -> change(frame.map { Offset(2 * m.x - it.x, it.y) })
                "Flip Vertical" -> change(frame.map { Offset(it.x, 2 * m.y - it.y) })
                else -> fill()
            }
        }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        ValueSlider("Angle", frame.angle, -180f..180f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}°".replace('-', '−') }) { turnTo(it.roundToInt() + catch(it.roundToInt().toFloat())) }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            Choice("Reset", Modifier.weight(1f)) { change(start) }
            Choice("Cancel", Modifier.weight(1f)) { e.cancelTask() }
            Choice("Done", Modifier.weight(1f), on = true) { e.finishTask() }
        }
    }

    private fun scale(x: Float, y: Float) {
        val m = frame.middle
        val u = (frame.b - frame.a) / 2f
        val v = (frame.d - frame.a) / 2f
        change(Corners(m - u * x - v * y, m + u * x - v * y, m + u * x + v * y, m - u * x + v * y))
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        if (LocalUpright.current) {
            Grid(listOf(Way.Free, Way.Uniform, Way.Distort, Way.Rotate, Way.Skew, Way.Perspective), 3) { w, mod -> Choice(if (w == Way.Free) "Free" else w.label, mod, on = way == w, side = 2.dp) { way = w } }
            Toggle("Snap", snap) { snap = it }
            Toggle("Keep proportions", keep) { keep = it }
            Toggle("Magnetic angles, every 15°", magnetic) { magnetic = it }
            Bends()
            return
        }
        Heading("Turn and flip")
        Turns(listOf("Rotate 180°", "90° Clockwise", "90° Counter Clockwise", "Flip Horizontal", "Flip Vertical", "Fit to canvas"))
        Heading("Smart scaling")
        Commands(e, "Content-Aware Scale" to "edit.contentAwareScale", "Auto-Align Layers" to "edit.autoAlignLayers", "Auto-Blend Layers" to "edit.autoBlendLayers")
        Heading("While you move")
        Toggle("Snap", snap) { snap = it }
        Toggle("Keep proportions", keep) { keep = it }
        Toggle("Magnetic angles, every 15°", magnetic) { magnetic = it }
    }

    private fun fill() {
        val p = e.view.picture
        val k = minOf(p.width / start.width, p.height / start.height)
        change(Corners.box((p.width - start.width * k) / 2, (p.height - start.height * k) / 2, start.width * k, start.height * k))
    }

    private companion object {
        const val NOTHING = -1
        const val INSIDE = -2
        const val STEM = -3
    }
}

/** The frame around the layer in hand, or around what is selected of it. Says why when there is none. */
internal fun Editor.box(): Corners? {
    fun no(why: String) = say(why).let { null }
    val p = picture ?: return null
    val l = p.active ?: return no("Pick a layer first")
    val s = p.selectionBounds?.map { it.toFloat() }
    val b = l.bounds.map { it.toFloat() }
    if (b.size < 4 || b[2] <= 0 || b[3] <= 0) return no("This layer is empty")
    val x0 = maxOf(b[0], s?.get(0) ?: b[0])
    val y0 = maxOf(b[1], s?.get(1) ?: b[1])
    val x1 = minOf(b[0] + b[2], s?.let { it[0] + it[2] } ?: (b[0] + b[2]))
    val y1 = minOf(b[1] + b[3], s?.let { it[1] + it[3] } ?: (b[1] + b[3]))
    if (x1 <= x0 || y1 <= y0) return no("The selection holds nothing of this layer")
    return Corners.box(x0, y0, x1 - x0, y1 - y0)
}

/** Starts moving and shaping the layer in hand, or what is selected of it. */
fun Editor.transform(how: String) {
    val b = box() ?: return
    if (tool != Tool.Move) pick(Tool.Move)
    start(TransformTask(this, how, b))
}
