package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.LocalFont
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.style
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.max
import kotlin.math.roundToInt

/** A wall or floor in the picture. One that was torn off another is worked out from it. */
data class Wall(val corners: Corners, val from: Int? = null, val edge: Int = 0, val angle: Float = 90f, val depth: Float = 1f, val sides: Offset = Offset.Zero) {
    val good get() = sides.x > 0 && sides.y > 0
}

/** Copying with the stamp from [source], along [line]. */
data class Stamped(val source: Offset, val line: List<Offset>, val size: Float, val hardness: Float, val opacity: Float)

/** The clipboard laid on a wall: its place and width in parts of the wall. */
data class Laid(val wall: Int, val at: Offset = Offset(.25f, .25f), val width: Float = .5f)

data class Room(val walls: List<Wall> = emptyList(), val stamps: List<Stamped> = emptyList(), val laid: Laid? = null)

/** Finds the walls and floors of a photo, then copies, paints and pastes along them. */
class GridTask(e: Editor) : SteppedTask<Room>(e, "Perspective Grid") {
    private enum class Work(val label: String) {
        Create("Create plane"), Edit("Edit plane"), Select("Select"), Stamp("Stamp"), Brush("Brush"), Transform("Transform"), Measure("Measure")
    }

    override var now by mutableStateOf(Room())
    private var work by mutableStateOf(Work.Create)
    private var cell by mutableStateOf(100f)
    private var angle by mutableStateOf(90f)
    private var edges by mutableStateOf(true)
    private var picked by mutableStateOf(0)

    /** The corners tapped so far for the first plane. */
    private val taps = mutableStateListOf<Offset>()
    private var source by mutableStateOf<Offset?>(null)
    private var trace by mutableStateOf<List<Offset>>(emptyList())
    private var from = now
    private var last = Offset.Zero
    private var grabbed: Int? = null
    private var tearing = false
    private var measurer: TextMeasurer? = null
    private var look = TextStyle.Default

    // --- the engine ---

    private fun planes(walls: List<Wall>) = JsonArray(walls.map { w ->
        buildJsonObject {
            if (w.from == null) put("corners", JsonArray(w.corners.all.map { it.json() })) else {
                put("from", w.from)
                put("edge", listOf("top", "right", "bottom", "left")[w.edge])
                put("angle", w.angle)
                put("depth", w.depth)
            }
        }
    })

    private fun place(walls: List<Wall>, shown: Boolean = false) = ask("brushflow.scene", buildJsonObject { put("planes", planes(walls)) }) { r ->
        now = now.copy(walls = r.jsonObject["planes"]!!.jsonArray.mapIndexed { i, p ->
            val c = p.jsonObject["corners"]!!.jsonArray.map { it.offset() }
            walls[i].copy(corners = Corners(c[0], c[1], c[2], c[3]), sides = p.jsonObject["sides"]!!.offset())
        })
        if (shown) show()
    }

    override fun show() {
        val r = now
        if (r.stamps.isEmpty() && r.laid == null) return e.dropLive().let {}
        e.live("filter.vanishingPoint", buildJsonObject {
            put("planes", planes(r.walls))
            put("clone", JsonArray(r.stamps.map { s ->
                buildJsonObject {
                    put("source", s.source.json())
                    put("points", JsonArray(s.line.map { it.json() }))
                    put("size", s.size)
                    put("hardness", s.hardness)
                    put("opacity", s.opacity)
                }
            }))
            r.laid?.let { l ->
                put("paste", buildJsonArray {
                    add(buildJsonObject { put("plane", l.wall); put("at", l.at.json()); put("width", l.width) })
                })
            }
        })
    }

    // --- the finger ---

    private fun wallAt(p: Offset) = now.walls.indexOfLast { it.good && p in it.corners }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        val p = e.view.toPicture(at)
        last = p
        from = now
        grabbed = null
        tearing = false
        trace = emptyList()
        when (work) {
            Work.Create -> {
                val w = now.walls.withIndex().firstNotNullOfOrNull { (i, w) -> (1..7 step 2).firstOrNull { (e.view.toScreen(w.corners.handles[it]) - at).getDistance() < reach }?.let { i to it / 2 } }
                if (w != null) {
                    step()
                    tearing = true
                    picked = now.walls.size
                    place(now.walls + Wall(now.walls[w.first].corners, w.first, w.second, angle, .05f))
                } else trace = listOf(p)
            }
            Work.Edit -> {
                val near = now.walls.flatMapIndexed { i, w -> w.corners.all.mapIndexed { n, c -> Triple(i, n, (e.view.toScreen(c) - at).getDistance()) } }.filter { it.third < reach }.minByOrNull { it.third }
                if (near != null) { picked = near.first; grabbed = near.second } else wallAt(p).takeIf { it >= 0 }?.let { picked = it; grabbed = 4 }
                if (grabbed != null) step()
            }
            Work.Stamp, Work.Brush -> if (wallAt(p) < 0) e.say("Start inside a plane") else if (work == Work.Stamp && source == null) {
                source = p
                e.say("Now paint where the copy goes")
            } else trace = listOf(p)
            Work.Select, Work.Measure -> trace = if (wallAt(p) < 0) emptyList<Offset>().also { e.say("Start inside a plane") } else listOf(p, p)
            Work.Transform -> if (now.laid == null) lay(wallAt(p).coerceAtLeast(0)) else step()
        }
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        when (work) {
            Work.Create -> if (tearing) {
                val w = now.walls.lastOrNull()?.takeIf { it.from != null } ?: return
                val c = now.walls[w.from!!].corners
                val across = (c.all[(w.edge + 1) % 4] + c.all[w.edge]) / 2f
                val inner = (c.all[(w.edge + 2) % 4] + c.all[(w.edge + 3) % 4]) / 2f
                val far = (p - across).getDistance() / (across - inner).getDistance().coerceAtLeast(1f)
                place(now.walls.dropLast(1) + w.copy(depth = far.coerceIn(.05f, 8f)))
            } else if (trace.isNotEmpty() && taps.isEmpty() && now.walls.isEmpty()) trace = listOf(trace[0], p)
            Work.Edit -> {
                val g = grabbed ?: return
                val w = from.walls[picked]
                val c = if (g == 4) w.corners.moved(p - last) else w.corners.with(g, p)
                // A plane that is pulled by hand no longer hangs on the one it came from.
                place(from.walls.mapIndexed { i, old -> if (i == picked) Wall(c) else old }, from.stamps.isNotEmpty() || from.laid != null)
            }
            Work.Stamp, Work.Brush -> if (trace.isNotEmpty() && (p - trace.last()).getDistance() * e.view.scale > 2) trace = trace + p
            Work.Select, Work.Measure -> if (trace.isNotEmpty()) trace = listOf(trace[0], p)
            Work.Transform -> {
                val l = from.laid ?: return
                val plate = Plate(now.walls[l.wall].corners)
                now = now.copy(laid = l.copy(at = l.at + plate.back(p) - plate.back(last)))
                show()
            }
        }
    }

    override fun up(e: Editor) {
        val line = trace
        when (work) {
            Work.Create -> if (!tearing && line.isNotEmpty()) {
                val box = line.getOrNull(1)?.takeIf { (it - line[0]).getDistance() * e.view.scale > 20 }
                if (box != null) make(Corners.box(minOf(line[0].x, box.x), minOf(line[0].y, box.y), kotlin.math.abs(box.x - line[0].x), kotlin.math.abs(box.y - line[0].y)))
                else {
                    taps += line[0]
                    if (taps.size == 4) taps.toList().let { t -> taps.clear(); make(ordered(t)) }
                }
            }
            Work.Stamp -> if (line.isNotEmpty()) {
                step()
                val s = e.of(Tool.CloneStamp)
                now = now.copy(stamps = now.stamps + Stamped(source!!, line, s.size, s.hardness, s.opacity))
                show()
            }
            Work.Brush -> if (line.isNotEmpty()) paint(line)
            Work.Select -> if (line.size == 2) wallAt(line[0]).let { w ->
                if (w >= 0) e.command("select.lasso") {
                    put("points", JsonArray(quad(w, line[0], line[1]).all.map { it.json() }))
                    put("mode", e.join.id)
                }
            }
            Work.Measure -> return
            else -> Unit
        }
        trace = emptyList()
    }

    /** The corners in the order the engine wants, however they were tapped. */
    private fun ordered(t: List<Offset>): Corners {
        val m = t.reduce(Offset::plus) / 4f
        val round = t.sortedBy { kotlin.math.atan2(it.y - m.y, it.x - m.x) }
        val first = round.indices.minBy { round[it].x + round[it].y }
        return Corners(round[first], round[(first + 1) % 4], round[(first + 2) % 4], round[(first + 3) % 4])
    }

    private fun make(c: Corners) {
        step()
        picked = now.walls.size
        place(now.walls + Wall(c))
        work = Work.Edit
    }

    /** The box between two places on a wall, as it stands in the picture. */
    private fun quad(w: Int, a: Offset, b: Offset): Corners {
        val plate = Plate(now.walls[w].corners)
        val p = plate.back(a)
        val q = plate.back(b)
        return Corners(plate.at(p.x, p.y), plate.at(q.x, p.y), plate.at(q.x, q.y), plate.at(p.x, q.y))
    }

    /** How large a thing on a wall looks at [p], against the largest place of the wall. */
    private fun nearness(w: Wall, p: Offset): Float {
        val plate = Plate(w.corners)
        fun at(q: Offset): Float {
            val d = .002f
            val s = w.sides / max(w.sides.x, w.sides.y)
            return ((plate.at(q.x + d / s.x, q.y) - plate.at(q.x, q.y)).getDistance() + (plate.at(q.x, q.y + d / s.y) - plate.at(q.x, q.y)).getDistance()) / d
        }
        val most = listOf(Offset(0f, 0f), Offset(1f, 0f), Offset(1f, 1f), Offset(0f, 1f)).maxOf(::at)
        return (at(plate.back(p)) / most).coerceIn(.02f, 1f)
    }

    /** A stroke of the brush in hand that gets thinner where the wall goes away. It is a step of its own. */
    private fun paint(line: List<Offset>) {
        val w = now.walls[wallAt(line[0])]
        if (now.stamps.isNotEmpty() || now.laid != null) {
            e.keepLive()
            now = now.copy(stamps = emptyList(), laid = null)
        }
        forget()
        val s = e.of(Tool.Brush)
        e.command("paint.stroke") {
            put("points", JsonArray(line.map { p -> buildJsonArray { add(p.x); add(p.y); add(nearness(w, p)) } }))
            put("size", s.size)
            put("opacity", s.opacity / 100)
            put("color", e.ink)
            s.brush?.let { put("preset", it) }
val near = s.patch().with("shapeDynamics.enabled", JsonPrimitive(true)).with("shapeDynamics.size.control", JsonPrimitive("penPressure"))
            put("brush", near.with("shapeDynamics.size.minimum", JsonPrimitive(0)))
        }
    }

    private fun lay(wall: Int) {
        if (now.walls.none { it.good }) return e.say("Make a plane first")
        step()
        now = now.copy(laid = Laid(wall))
        work = Work.Transform
        show()
    }

    // --- on the picture ---

    override fun DrawScope.over(e: Editor) {
        val v = e.view
        now.walls.forEachIndexed { i, w ->
            val s = w.corners.map(v::toScreen)
            val colour = if (w.good) GridBlue else Color(0xFFEE5F3B)
            if (edges && w.good) {
                val plate = Plate(s)
                val (across, down) = cells(w)
                for (n in 1 until across) drawLine(colour, plate.at(n / across.toFloat(), 0f), plate.at(n / across.toFloat(), 1f), 1.5.dp.toPx())
                for (n in 1 until down) drawLine(colour, plate.at(0f, n / down.toFloat()), plate.at(1f, n / down.toFloat()), 1.5.dp.toPx())
            }
            for (n in 0..3) drawLine(colour, s.all[n], s.all[(n + 1) % 4], (if (i == picked) 2.5f else 1.5f).dp.toPx())
            if (work == Work.Edit || work == Work.Create) for (c in s.all) knob(c)
            if (work == Work.Create) for (n in 1..7 step 2) knob(s.handles[n], size = 5.5f)
        }
        for (t in taps) knob(v.toScreen(t), true)
        source?.takeIf { work == Work.Stamp }?.let { p ->
            val o = v.toScreen(p)
            for (d in listOf(Offset(1f, 0f), Offset(0f, 1f))) drawLine(HandleYellow, o - d * 10.dp.toPx(), o + d * 10.dp.toPx(), 2.dp.toPx())
        }
        val line = trace
        if (line.size < 2) return
        when (work) {
            Work.Create -> frame(e, Corners.box(minOf(line[0].x, line[1].x), minOf(line[0].y, line[1].y), kotlin.math.abs(line[1].x - line[0].x), kotlin.math.abs(line[1].y - line[0].y)), GridBlue, handles = false)
            Work.Select -> wallAt(line[0]).takeIf { it >= 0 }?.let { w ->
                val q = quad(w, line[0], line[1]).map(v::toScreen)
                val dash = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 5.dp.toPx()))
                for (n in 0..3) drawLine(Color.White, q.all[n], q.all[(n + 1) % 4], 2.dp.toPx(), pathEffect = dash)
            }
            Work.Measure -> {
                drawLine(HandleYellow, v.toScreen(line[0]), v.toScreen(line[1]), 2.dp.toPx())
                line.forEach { knob(v.toScreen(it), size = 5.5f) }
                val w = wallAt(line[0]).takeIf { it >= 0 } ?: return
                measurer?.let { tag("${far(w, line[0], line[1]).roundToInt()} px", v.toScreen((line[0] + line[1]) / 2f) - Offset(0f, 18.dp.toPx()), it, look, middle = true) }
            }
            else -> drawPath(
                Path().apply { line.forEachIndexed { i, p -> v.toScreen(p).let { if (i == 0) moveTo(it.x, it.y) else lineTo(it.x, it.y) } } },
                (if (work == Work.Brush) e.colour else HandleYellow).copy(alpha = .6f), style = Stroke(3.dp.toPx()),
            )
        }
    }

    /** The size of a wall in pixels as at its longest side. */
    private fun size(w: Wall): Offset {
        val c = w.corners
        val wide = max((c.b - c.a).getDistance(), (c.c - c.d).getDistance())
        val high = max((c.d - c.a).getDistance(), (c.c - c.b).getDistance())
        return w.sides * if (w.sides.x > w.sides.y) wide / w.sides.x else high / w.sides.y
    }

    private fun cells(w: Wall) = size(w).let { (it.x / cell).roundToInt().coerceIn(1, 60) to (it.y / cell).roundToInt().coerceIn(1, 60) }

    private fun far(w: Int, a: Offset, b: Offset): Float {
        val plate = Plate(now.walls[w].corners)
        val s = size(now.walls[w])
        return (plate.back(b) - plate.back(a)).let { Offset(it.x * s.x, it.y * s.y).getDistance() }
    }

    // --- panel and bar ---

    fun works(name: String) {
        work = Work.entries.first { it.label == name }
        trace = emptyList()
        taps.clear()
        if (work != Work.Create && now.walls.isEmpty()) {
            work = Work.Create
            e.say("Make a plane first")
        } else if (work == Work.Transform && now.laid == null) lay(picked.coerceIn(now.walls.indices))
    }

    @Composable
    private fun RowScope.Works() {
        for (w in Work.entries) {
            val on = work == w
            Choice(w.label, Modifier.weight(1f), on = on, side = 4.dp) { works(w.label) }
        }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        measurer = rememberTextMeasurer()
        look = style(13, FontWeight.SemiBold).copy(color = TagInk, fontFamily = LocalFont.current)
        Works()
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(4.dp)) { Bar(e) }
        TaskButtons(e, this@GridTask)
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Heading("Plane")
        Pairs(
            { NumberField("Grid Size", cell, it, "px") { v -> cell = v.coerceIn(4f, 4000f) } },
            { NumberField("Angle", now.walls.getOrNull(picked)?.takeIf { w -> w.from != null }?.angle ?: angle, it, "°") { v ->
                angle = v.coerceIn(0f, 180f)
                if (now.walls.getOrNull(picked)?.from != null) {
                    step()
                    place(now.walls.mapIndexed { i, w -> if (i == picked) w.copy(angle = angle) else w }, true)
                }
            } },
        )
        Toggle("Show edges", edges) { edges = it }
        when (work) {
            Work.Stamp, Work.Brush -> {
                val t = if (work == Work.Stamp) Tool.CloneStamp else Tool.Brush
                val s = e.of(t)
                ValueSlider("Size", s.size, Sizes, Modifier.fillMaxWidth(), SIZE_CURVE, ::px) { v -> e.set(t) { copy(size = v.roundToInt().coerceAtLeast(1).toFloat()) } }
                ValueSlider("Opacity", s.opacity, 1f..100f, Modifier.fillMaxWidth()) { v -> e.set(t) { copy(opacity = v) } }
                if (t == Tool.CloneStamp) Choice("Pick source", Modifier.fillMaxWidth(), on = source == null) { source = null; e.say("Tap where to copy from") }
            }
            Work.Transform -> now.laid?.let { l -> ValueSlider("Width of the pasted picture", l.width * 100, 1f..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}%" }) { v -> now = now.copy(laid = l.copy(width = v / 100)); show() } }
            else -> Unit
        }
        Heading("Tools")
        Acts(3, Act("Eyedropper") { e.finishTask(); e.pick(Tool.Eyedropper) }, Act("Hand") { e.say("Move and zoom with two fingers") }, Act("Zoom") { e.fit() })
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Use the grid later")
        val any = now.walls.getOrNull(picked)?.good == true
        Acts(2, Act("Save as a drawing guide", any, new = true) { guide() }, Act("Render grid to layer", any) { render() })
        Acts(2, Act("Paste onto the plane", any) { now = now.copy(laid = null); lay(picked) }, Act("Remove plane", now.walls.isNotEmpty()) { remove() })
        Hollow(if (now.walls.isEmpty()) "Tap the four corners of a wall or floor, or drag a box and then pull its corners into place." else "Paint or paste inside the plane and it follows the perspective.")
    }

    private fun remove() {
        step()
        // Planes that hang on it stay where they are.
        place(now.walls.filterIndexed { i, _ -> i != picked }.map { w -> Wall(w.corners) }, true)
        now = now.copy(walls = now.walls.filterIndexed { i, _ -> i != picked }, laid = null)
        picked = 0
    }

    /** The two points the plane's sides run to become a perspective guide. */
    private fun guide() {
        val c = now.walls.getOrNull(picked)?.corners ?: return
        val size = e.view.picture
        fun meet(a: Offset, b: Offset, p: Offset, q: Offset): Offset? {
            val u = b - a
            val v = q - p
            val det = u.x * v.y - u.y * v.x
            if (kotlin.math.abs(det) < 1e-3f * u.getDistance() * v.getDistance()) return null
            return a + u * (((p.x - a.x) * v.y - (p.y - a.y) * v.x) / det)
        }
        val ends = listOfNotNull(meet(c.a, c.b, c.d, c.c), meet(c.a, c.d, c.b, c.c))
        if (ends.isEmpty()) return e.say("This plane is seen from the front. A 2D grid fits it better.")
        e.guide.set { copy(kind = GuideKind.Perspective, points = ends.map { Spot(it.x / size.width, it.y / size.height) }) }
        e.say("Saved as a perspective guide")
    }

    /** The lines as paint on a layer of their own. */
    private fun render() {
        val walls = now.walls.filter { it.good }
        val lines = walls.flatMap { w ->
            val plate = Plate(w.corners)
            val (across, down) = cells(w)
            (0..across).map { (it / across.toFloat()).let { t -> plate.at(t, 0f) to plate.at(t, 1f) } } + (0..down).map { (it / down.toFloat()).let { t -> plate.at(0f, t) to plate.at(1f, t) } }
        }
        e.keepLive()
        now = now.copy(stamps = emptyList(), laid = null)
        forget()
        val thick = max(1f, max(e.view.picture.width, e.view.picture.height) / 1500f)
        e.command("shape.create") {
            put("kind", "path")
            put("name", "Perspective grid")
            put("path", buildJsonObject {
                put("subpaths", JsonArray(lines.map { (a, b) ->
                    buildJsonObject {
                        put("closed", false)
                        put("knots", JsonArray(listOf(a, b).map { p -> buildJsonObject { for (k in listOf("anchor", "in", "out")) put(k, p.json()) } }))
                    }
                }))
            })
            put("fill", JsonNull)
            put("stroke", buildJsonObject { put("color", GridBlue.hex); put("width", thick); put("align", "center") })
        }
    }

    private companion object {
        val GridBlue = Color(0xFF4DA3E8)
    }
}
