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
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.dp
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** A pin: where it took hold of the layer, where it is now, a turn when it has its own, and what lies over what. */
data class Pin(val rest: Offset, val at: Offset, val turn: Float? = null, val depth: Int = 0)

data class Pins(val all: List<Pin> = emptyList(), val picked: Int? = null, val mode: String = "normal", val density: String = "normal", val expansion: Float = 2f) {
    val pin get() = picked?.let(all::getOrNull)
    fun with(p: Pin) = copy(all = all.mapIndexed { i, old -> if (i == picked) p else old })
}

/** Pins hold the layer. Moving one bends everything between them. */
class PuppetTask(e: Editor) : SteppedTask<Pins>(e, "Puppet Warp") {
    override var now by mutableStateOf(Pins())
    private var mesh by mutableStateOf(FloatArray(0) to IntArray(0))
    private var lines by mutableStateOf(true)
    private var holding = false
    private var moved = false
    private var off = Offset.Zero

    init {
        e.run {
            e.engine.command("brushflow.puppet.begin")
        }
        solve()
    }

    private fun params() = buildJsonObject {
        put("pins", JsonArray(now.all.map { p ->
            buildJsonObject {
                put("src", p.rest.json())
                put("dst", p.at.json())
                p.turn?.let { put("rotate", it) }
                put("depth", p.depth)
            }
        }))
        put("mode", now.mode)
        put("density", now.density)
        put("expansion", now.expansion)
    }

    private fun solve() = ask("brushflow.puppet.solve", params()) { r ->
        val o = r.jsonObject
        mesh = o["points"]!!.jsonArray.map { it.jsonPrimitive.float }.toFloatArray() to o["edges"]!!.jsonArray.map { it.jsonPrimitive.int }.toIntArray()
    }

    override fun show() {
        solve()
        if (now.all.any { it.rest != it.at || it.turn != null }) e.live("edit.puppetWarp", params()) else e.dropLive()
    }

    private fun set(p: Pins, newStep: Boolean = true) {
        if (newStep) step()
        now = p
        show()
    }

    private fun end() = e.run { e.engine.command("brushflow.puppet.end") }

    override fun finish() {
        super.finish()
        end()
    }

    override fun cancel() {
        super.cancel()
        end()
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        val p = e.view.toPicture(at)
        moved = false
        val i = now.all.indices.minByOrNull { (e.view.toScreen(now.all[it].at) - at).getDistance() }?.takeIf { (e.view.toScreen(now.all[it].at) - at).getDistance() < reach }
        if (i != null) {
            now = now.copy(picked = i)
            off = now.all[i].at - p
            holding = true
            return true
        }
        holding = false
        ask("brushflow.puppet.rest", buildJsonObject { put("at", p.json()) }) { r ->
            if (r !is JsonArray) return@ask
            step()
            now = now.copy(all = now.all + Pin(r.offset(), p), picked = now.all.size)
            off = Offset.Zero
            holding = true
            moved = true
            show()
        }
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val pin = now.pin ?: return
        if (!holding) return
        if (!moved) step()
        moved = true
        now = now.with(pin.copy(at = e.view.toPicture(to) + off))
        show()
    }

    override fun up(e: Editor) {
        holding = false
    }

    override fun DrawScope.over(e: Editor) {
        val (p, edges) = mesh
        if (lines) drawPoints(edges.map { e.view.toScreen(Offset(p[it * 2], p[it * 2 + 1])) }, PointMode.Lines, Color.White.copy(alpha = .6f), 1.dp.toPx())
        now.all.forEachIndexed { i, pin -> knob(e.view.toScreen(pin.at), i == now.picked) }
    }

    private fun remove() {
        val i = now.picked ?: return
        set(now.copy(all = now.all.filterIndexed { n, _ -> n != i }, picked = null))
    }

    @Composable
    private fun Turn(m: Modifier) {
        val pin = now.pin
        ValueSlider("Turn at the pin", pin?.turn ?: 0f, -180f..180f, m, text = { if (pin?.turn == null) "Automatic" else "${it.roundToInt()}°".replace('-', '−') }) { v -> pin?.let { set(now.with(it.copy(turn = v)), false) } }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        for ((id, name) in Modes) Choice(name, on = now.mode == id, side = 13.dp) { set(now.copy(mode = id)) }
        Turn(Modifier.weight(1f))
        Choice("Remove pin", side = 13.dp, enabled = now.pin != null) { remove() }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Turn(Modifier.fillMaxWidth())
        TaskButtons(e, this@PuppetTask)
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Hollow("Tap the layer to pin it. Pin what should stay, then pull a pin and the layer bends between them.")
        if (LocalUpright.current) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            for ((id, name) in Modes) Choice(name, Modifier.weight(1f), on = now.mode == id, side = 2.dp) { set(now.copy(mode = id)) }
        }
        ChoicePicker("Points in the net", now.density, listOf("fewer", "normal", "more"), Modifier.fillMaxWidth()) { set(now.copy(density = it)) }
        ValueSlider("Reach past the edge", now.expansion, -20f..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()} px".replace('-', '−') }) { set(now.copy(expansion = it.roundToInt().toFloat()), false) }
        Toggle("Show the net", lines) { lines = it }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        val pin = now.pin
        Heading("The pin in hand")
        Toggle("Turn by itself", pin?.turn == null, enabled = pin != null) { on -> pin?.let { set(now.with(it.copy(turn = if (on) null else 0f))) } }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            Choice("Bring Forward", Modifier.weight(1f), enabled = pin != null, side = 4.dp) { pin?.let { set(now.with(it.copy(depth = it.depth + 1))) } }
            Choice("Send Backward", Modifier.weight(1f), enabled = pin != null, side = 4.dp) { pin?.let { set(now.with(it.copy(depth = it.depth - 1))) } }
        }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            Choice("Remove pin", Modifier.weight(1f), enabled = pin != null, side = 4.dp) { remove() }
            Choice("Remove all pins", Modifier.weight(1f), enabled = now.all.isNotEmpty(), side = 4.dp) { set(now.copy(all = emptyList(), picked = null)) }
        }
    }

    private companion object {
        val Modes = listOf("rigid" to "Rigid", "normal" to "Normal", "distort" to "Stretchy")
    }
}

/** A flat part of what the picture shows: where it is and where it goes. */
data class Plane(val from: Corners, val to: Corners)

/** Lays planes over the walls and floors of a photo, then moves their corners to change the view of them. */
class PlaneTask(e: Editor, box: Corners) : SteppedTask<List<Plane>>(e, "Perspective Warp") {
    private val first = box.middle.let { m -> box.map { m + (it - m) * .6f } }.let { Plane(it, it) }
    override var now by mutableStateOf(listOf(first))

    /** Laying the planes out, before anything bends. */
    private var laying by mutableStateOf(true)
    private var lines by mutableStateOf(true)
    private var picked by mutableStateOf(0)
    private var held: List<Pair<Int, Int>> = emptyList()
    private var from = now
    private var last = Offset.Zero
    private var moved = false

    private fun Plane.shown() = if (laying) from else to

    private fun params(how: String? = null) = buildJsonObject {
        put("planes", JsonArray(now.map { p ->
            buildJsonObject {
                put("src", JsonArray(p.from.all.map { it.json() }))
                put("dst", JsonArray(p.to.all.map { it.json() }))
            }
        }))
        how?.let { put("straighten", it) }
    }

    override fun show() {
        if (now.any { it.from != it.to }) e.live("edit.perspectiveWarp", params()) else e.dropLive()
    }

    private fun read(r: JsonObject) = r["planes"]!!.jsonArray.map { p ->
        fun four(k: String) = p.jsonObject[k]!!.jsonArray.map { it.offset() }.let { (a, b, c, d) -> Corners(a, b, c, d) }
        Plane(four("src"), four("dst"))
    }

    private fun straight(how: String) {
        laying = false
        step()
        ask("brushflow.planes", params(how)) { now = read(it.jsonObject); show() }
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        last = e.view.toPicture(at)
        from = now
        moved = false
        val near = now.flatMapIndexed { i, p -> p.shown().all.mapIndexed { n, c -> (i to n) to (e.view.toScreen(c) - at).getDistance() } }.filter { it.second < reach }.minByOrNull { it.second }?.first
        held = when {
            // Corners that lie on each other belong together, so all of them move.
            near != null -> near.let { (i, n) -> now[i].from.all[n] }.let { c -> now.flatMapIndexed { i, p -> p.from.all.indices.filter { (p.from.all[it] - c).getDistance() < .5f }.map { i to it } } }
            else -> now.indexOfLast { last in it.shown() }.takeIf { it >= 0 }?.let { i -> (0..3).map { i to it } } ?: emptyList()
        }
        held.firstOrNull()?.let { picked = near?.first ?: it.first }
        return held.isNotEmpty()
    }

    override fun move(e: Editor, to: Offset) {
        if (held.isEmpty()) return
        if (!moved) step()
        moved = true
        var by = e.view.toPicture(to) - last
        if (laying && held.map { it.first }.toSet().size < now.size) {
            // A corner that comes near one of another plane joins it.
            val others = from.flatMapIndexed { i, p -> p.from.all.filterIndexed { n, _ -> (i to n) !in held } }
            val pull = held.flatMap { (i, n) -> others.map { it - (from[i].from.all[n] + by) } }.minByOrNull { it.getDistance() }
            if (pull != null && pull.getDistance() * e.view.scale < e.margin * .5f) by += pull
        }
        val next = from.mapIndexed { i, p ->
            val mine = held.filter { it.first == i }.map { it.second }
            fun Corners.pulled() = mine.fold(this) { c, n -> c.with(n, c.all[n] + by) }
            if (laying) p.from.pulled().let { Plane(it, it) } else p.copy(to = p.to.pulled())
        }
        if (next.any { !it.shown().open() }) return
        now = next
        show()
    }

    /** Not folded over itself. */
    private fun Corners.open() = all.indices.all { i ->
        val a = all[(i + 1) % 4] - all[i]
        val b = all[(i + 2) % 4] - all[(i + 1) % 4]
        a.x * b.y - a.y * b.x > 1
    }

    override fun up(e: Editor) {
        held = emptyList()
    }

    override fun DrawScope.over(e: Editor) {
        now.forEachIndexed { i, p ->
            val s = p.shown().map(e.view::toScreen)
            if (lines) for (t in 1..5) {
                val f = t / 6f
                val thin = HandleYellow.copy(alpha = .5f)
                drawLine(thin, s.a + (s.b - s.a) * f, s.d + (s.c - s.d) * f, 1.dp.toPx())
                drawLine(thin, s.a + (s.d - s.a) * f, s.b + (s.c - s.b) * f, 1.dp.toPx())
            }
            for (n in 0..3) drawLine(HandleYellow, s.all[n], s.all[(n + 1) % 4], (if (i == picked) 3 else 2).dp.toPx())
        }
        for (p in now) for (c in p.shown().all) knob(e.view.toScreen(c))
    }

    /** One more plane beside the one in hand, sharing its right edge. */
    private fun add() {
        step()
        val p = now.getOrNull(picked)?.from
        val q = if (p == null) first.from else Corners(p.b, p.b + (p.b - p.a) * .6f, p.c + (p.c - p.d) * .6f, p.c)
        now = now.map { Plane(it.from, it.from) } + Plane(q, q)
        picked = now.lastIndex
        show()
    }

    fun warping() = lay(false)

    private fun lay(on: Boolean) {
        laying = on
        // Laying out starts from the picture as it was.
        if (on && now.any { it.from != it.to }) {
            step()
            now = now.map { Plane(it.from, it.from) }
            show()
        }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Ways(Modifier)
        Choice("Level", side = 13.dp) { straight("horizontal") }
        Choice("Upright", side = 13.dp) { straight("vertical") }
        Choice("Both", side = 13.dp) { straight("auto") }
        Choice("New plane", side = 13.dp, enabled = laying) { add() }
    }

    @Composable
    private fun RowScope.Ways(m: Modifier) {
        Choice("Lay out", m, on = laying, side = 13.dp) { lay(true) }
        Choice("Warp", m, on = !laying, side = 13.dp) { lay(false) }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) = TaskButtons(e, this@PlaneTask)

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Hollow(if (laying) "Lay a plane over each wall or floor. Corners that touch join. Then choose Warp." else "Pull the corners. The picture follows each plane.")
        if (LocalUpright.current) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { Ways(Modifier.weight(1f)) }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            Choice("New plane", Modifier.weight(1f), enabled = laying) { add() }
            Choice("Remove plane", Modifier.weight(1f), enabled = laying && now.size > 1) {
                step()
                now = now.filterIndexed { i, _ -> i != picked }
                picked = 0
            }
        }
        Toggle("Show the grid", lines) { lines = it }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Set straight")
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            for ((name, how) in listOf("Level" to "horizontal", "Upright" to "vertical", "Both" to "auto")) Choice(name, Modifier.weight(1f), side = 4.dp) { straight(how) }
        }
    }
}

fun Editor.puppet() {
    box() ?: return
    if (tool != Tool.Move) pick(Tool.Move)
    start(PuppetTask(this))
}

fun Editor.perspectiveWarp() {
    val b = box() ?: return
    if (tool != Tool.Move) pick(Tool.Move)
    start(PlaneTask(this, b))
}
