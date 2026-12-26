package app.brushflow.editor

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import app.brushflow.engine.EngineError
import app.brushflow.engine.StrokePoint
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sin
import kotlin.math.sqrt

enum class GuideKind(val label: String) { Grid("2D grid"), Isometric("Isometric"), Perspective("Perspective"), Symmetry("Symmetry") }

/** How painting is repeated. [id] is the engine's name for it, empty for the wave. */
enum class Mirror(val label: String, val id: String, val parts: IntRange? = null) {
    Vertical("Vertical", "vertical"), Horizontal("Horizontal", "horizontal"), Quadrant("Quadrant", "dual"),
    Radial("Radial", "radial", 2..12), Wave("Wave", ""), Mandala("Mandala", "mandala", 3..10), Diagonal("Diagonal", "diagonal")
}

/** What a guide can steer. */
enum class Steered(val label: String) { Brush("Brush"), Erase("Erase"), Select("Select"), Shape("Shape"), Mask("Mask") }

/** A place as a part of the picture's width and height. */
@Serializable
data class Spot(val x: Float, val y: Float)

@Serializable
data class GuideLook(val opacity: Float, val thickness: Float)

/** The drawing guide of a picture: its lines and whether strokes follow them. */
@Serializable
data class DrawGuide(
    val kind: GuideKind? = null,
    val size: Float = 120f,
    val centre: Spot = Spot(.5f, .5f),
    val turn: Float = 0f,
    val points: List<Spot> = Two,
    val mirror: Mirror = Mirror.Vertical,
    val parts: Int = 8,
    val looks: Map<GuideKind, GuideLook> = emptyMap(),
    val colour: String = "#b06f00",
    /** Strokes follow the lines, or are repeated for a symmetry. */
    val assist: Boolean = true,
    val snap: Boolean = false,
    val steers: Set<Steered> = setOf(Steered.Brush, Steered.Erase, Steered.Shape, Steered.Mask),
    /** Strokes that begin at a guide line dragged from a ruler run along it. */
    val alongLines: Boolean = false,
) {
    val look get() = kind?.let { looks[it] ?: if (it == GuideKind.Grid || it == GuideKind.Isometric) GuideLook(45f, 1f) else GuideLook(75f, 2f) } ?: GuideLook(75f, 2f)

    companion object {
        val One = listOf(Spot(.5f, .52f))
        val Two = listOf(Spot(-.2f, .52f), Spot(1.2f, .52f))
        val Three = Two + Spot(.5f, 2.4f)
    }
}

/** The lines of a guide on a picture of [size], and where strokes go along them. Everything is in picture pixels. */
class GuideShape(val g: DrawGuide, val size: Size) {
    val centre = Offset(g.centre.x * size.width, g.centre.y * size.height)
    val points = g.points.map { Offset(it.x * size.width, it.y * size.height) }

    private val corners = listOf(Offset.Zero, Offset(size.width, 0f), Offset(size.width, size.height), Offset(0f, size.height))

    /** The directions of a grid's lines in degrees, the way the screen counts: clockwise from the right. */
    private val angles get() = (if (g.kind == GuideKind.Isometric) listOf(90f, 30f, 150f) else listOf(0f, 90f)).map { it + g.turn }

    /** From one line of a grid to the next. A triangle's sides are [DrawGuide.size] long. */
    private val gap get() = if (g.kind == GuideKind.Isometric) g.size * SIN60 else g.size

    /** Every line, cut off at the picture's edge. Only each [every]th line of a grid. */
    fun lines(every: Int = 1): List<Pair<Offset, Offset>> = when (g.kind) {
        GuideKind.Grid, GuideKind.Isometric -> angles.flatMap { a ->
            val d = way(a)
            val n = Offset(-d.y, d.x)
            val far = corners.map { (it - centre).dot(n) }
            val step = gap * every
            (ceil(far.min() / step).toInt()..floor(far.max() / step).toInt()).mapNotNull { i -> cut(centre + n * (i * step), d) }
        }
        GuideKind.Perspective -> points.flatMap { p -> rays(p).mapNotNull { cut(p, way(it), 0f) } } + listOfNotNull(horizon())
        GuideKind.Symmetry -> if (g.mirror == Mirror.Wave) wave().zipWithNext() else symmetry()
        null -> emptyList()
    }

    /** Eye level, through the first two points or level through the only one. */
    fun horizon(): Pair<Offset, Offset>? {
        if (g.kind != GuideKind.Perspective || points.isEmpty()) return null
        val d = if (points.size > 1) (points[1] - points[0]).unit() ?: Offset(1f, 0f) else Offset(1f, 0f)
        return cut(points[0], d)
    }

    private fun symmetry(): List<Pair<Offset, Offset>> = when (g.mirror) {
        Mirror.Vertical -> listOfNotNull(cut(centre, way(90 + g.turn)))
        Mirror.Horizontal -> listOfNotNull(cut(centre, way(g.turn)))
        Mirror.Quadrant -> listOfNotNull(cut(centre, way(90 + g.turn)), cut(centre, way(g.turn)))
        Mirror.Diagonal -> listOfNotNull(cut(centre, way(diagonal + g.turn)))
        // The lines stand between the parts, so a stroke straight up is in the middle of one.
        Mirror.Radial -> List(count) { cut(centre, way(270 + g.turn + (it + .5f) * 360 / count), 0f) }.filterNotNull()
        Mirror.Mandala -> List(count) { cut(centre, way(90 + g.turn + it * 180f / count)) }.filterNotNull()
        Mirror.Wave -> emptyList()
    }

    val count get() = g.mirror.parts?.let { g.parts.coerceIn(it) } ?: 1

    /** The picture's own diagonal. */
    private val diagonal get() = (atan2(size.height, size.width) * 180 / PI).toFloat()

    /** The degrees the engine turns its symmetry by. */
    val engineTurn get() = if (g.mirror == Mirror.Diagonal) diagonal - 45 + g.turn else g.turn

    /** The curved mirror: two waves from top to bottom. */
    fun wave(): List<Offset> {
        val long = sqrt(size.width * size.width + size.height * size.height)
        val along = way(90 + g.turn)
        val aside = Offset(-along.y, along.x)
        val high = size.width * .06f
        return List(97) { i ->
            val t = (i / 96f - .5f) * long
            centre + along * t + aside * (high * sin(t / size.height * 4 * PI).toFloat())
        }
    }

    /** The angles of the lines that leave a vanishing point: all around inside the picture, else those that meet it. */
    private fun rays(p: Offset): List<Float> {
        if (p.x > 0 && p.y > 0 && p.x < size.width && p.y < size.height) return List(24) { it * 15f }
        val middle = angle(Offset(size.width / 2, size.height / 2) - p)
        val off = corners.map { turned(angle(it - p) - middle) }
        val from = off.min()
        val step = (off.max() - from) / RAYS
        return List(RAYS - 1) { middle + from + (it + 1) * step }
    }

    /** The ways a stroke from [p] may go. */
    fun ways(p: Offset): List<Offset> = when (g.kind) {
        GuideKind.Grid, GuideKind.Isometric -> angles.map(::way)
        GuideKind.Perspective -> points.mapNotNull { (it - p).unit() } + when (points.size) {
            1 -> listOf(Offset(1f, 0f), Offset(0f, 1f))
            2 -> listOf(Offset(0f, 1f))
            else -> emptyList()
        }
        else -> emptyList()
    }

    /** The nearest place where lines cross. */
    fun crossing(p: Offset): Offset = when (g.kind) {
        GuideKind.Grid, GuideKind.Isometric -> {
            // Both grids are made of two directions and equal steps along them.
            val a = way(angles[0]) * g.size
            val b = way(angles[1]) * g.size
            val d = p - centre
            val det = a.x * b.y - a.y * b.x
            val u = floor((d.x * b.y - d.y * b.x) / det)
            val v = floor((a.x * d.y - a.y * d.x) / det)
            listOf(0f to 0f, 1f to 0f, 0f to 1f, 1f to 1f).map { (i, j) -> centre + a * (u + i) + b * (v + j) }.minBy { (it - p).getDistanceSquared() }
        }
        GuideKind.Perspective -> {
            val near = points.map { v -> v to way(rays(v).minBy { abs(turned(it - angle(p - v))) }) }
            val all = near.flatMapIndexed { i, (v, d) -> near.drop(i + 1).mapNotNull { (w, f) -> meet(v, d, w, f) } }
            all.minByOrNull { (it - p).getDistanceSquared() } ?: near.firstOrNull()?.let { (v, d) -> v + d * (p - v).dot(d) } ?: p
        }
        else -> p
    }

    /** The part of a line through [p] that lies on the picture. [from] 0 starts it at [p]. */
    private fun cut(p: Offset, d: Offset, from: Float = Float.NEGATIVE_INFINITY): Pair<Offset, Offset>? {
        var lo = from
        var hi = Float.POSITIVE_INFINITY
        for ((at, by, end) in listOf(Triple(p.x, d.x, size.width), Triple(p.y, d.y, size.height))) {
            if (abs(by) < 1e-6f) {
                if (at < 0 || at > end) return null
                continue
            }
            val a = -at / by
            val b = (end - at) / by
            lo = max(lo, min(a, b))
            hi = min(hi, max(a, b))
        }
        return if (hi > lo) p + d * lo to p + d * hi else null
    }

    companion object {
        private const val RAYS = 14
        private val SIN60 = sqrt(3f) / 2

        fun way(degrees: Float) = Offset(cos(degrees * PI / 180).toFloat(), sin(degrees * PI / 180).toFloat())
        fun angle(d: Offset) = (atan2(d.y, d.x) * 180 / PI).toFloat()
        private fun turned(a: Float) = a - round(a / 360) * 360
        private fun meet(p: Offset, d: Offset, q: Offset, f: Offset): Offset? {
            val det = d.x * f.y - d.y * f.x
            if (abs(det) < 1e-5f) return null
            val by = q - p
            return p + d * ((by.x * f.y - by.y * f.x) / det)
        }
    }
}

internal fun Offset.dot(o: Offset) = x * o.x + y * o.y
internal fun Offset.unit(): Offset? = getDistance().let { if (it < 1e-3f) null else this / it }

/** Keeps one stroke on a line of the guide. It waits until the finger shows which way it goes. */
class Steer(private val shape: GuideShape?, along: Offset?, start: Offset, private val least: Float, private val follow: Boolean, snap: Boolean) {
    private val crossings = shape?.takeIf { snap }
    val start = crossings?.crossing(start) ?: start
    private var way = along
    private val waiting = ArrayList<StrokePoint>()
    private var last: Offset? = null
    private var time = 0.0

    fun move(points: List<StrokePoint>): List<StrokePoint> {
        if (!follow && way == null) return points
        val d = way ?: run {
            waiting += points
            val gone = points.last().let { Offset(it.x.toFloat(), it.y.toFloat()) } - start
            if (gone.getDistance() < least) return emptyList()
            shape!!.ways(start).maxByOrNull { abs(it.dot(gone)) }?.also { way = it } ?: return emptyList()
        }
        val all = if (waiting.isEmpty()) points else waiting.toList().also { waiting.clear() }
        return all.map { p -> onto(p, d) }
    }

    private fun onto(p: StrokePoint, d: Offset): StrokePoint {
        val far = (Offset(p.x.toFloat(), p.y.toFloat()) - start).dot(d)
        last = start + d * far
        // Paint can't be taken back, so a stroke that snaps waits at a crossing until the next one is nearer.
        val stop = crossings?.let { (it.crossing(start + d * far) - start).dot(d) }
        val at = start + d * if (stop != null && abs(far) > abs(stop)) stop else far
        time = p.time
        return StrokePoint(at.x.toDouble(), at.y.toDouble(), p.time, p.pressure, p.tiltX, p.tiltY, p.rotation)
    }

    /** Where a stroke that snaps has to end, if it isn't there yet. */
    fun end(): StrokePoint? {
        val d = way ?: return null
        val to = (crossings ?: return null).crossing(last ?: return null)
        val at = start + d * (to - start).dot(d)
        return StrokePoint(at.x.toDouble(), at.y.toDouble(), time + 8)
    }
}

/** What the guide of the open picture does. */
class DrawGuides(private val e: Editor) {
    val now get() = e.rulers.choice.guide
    val shape get() = e.picture?.let { GuideShape(now, Size(it.width.toFloat(), it.height.toFloat())) }

    fun set(change: DrawGuide.() -> DrawGuide) {
        val before = now
        e.rulers.set { copy(guide = guide.change()) }
        val g = now
        if (g.kind != before.kind || g.assist != before.assist || g.kind == GuideKind.Symmetry && (g.mirror != before.mirror || g.parts != before.parts || g.centre != before.centre || g.turn != before.turn)) mirror()
    }

    /** Shows [kind], or nothing when it is shown already. */
    fun toggle(kind: GuideKind) = set { copy(kind = if (this.kind == kind) null else kind) }

    fun look(change: GuideLook.() -> GuideLook) = now.kind?.let { k -> set { copy(looks = looks + (k to look.change())) } }

    /** The engine was told to repeat strokes. Only its own line of work reads and writes this. */
    private var mirrored = false

    /** Tells the engine how painting is repeated. It forgets that when a step is undone. */
    fun mirror() {
        val g = now
        val s = shape ?: return
        e.run {
            if (g.kind == GuideKind.Symmetry && g.assist) mirrored = true
            when {
                g.kind != GuideKind.Symmetry || !g.assist -> if (mirrored) {
                    mirrored = false
                    // Undo may have taken it away already.
                    try { e.engine.command("paint.symmetryDisable") } catch (_: EngineError) {}
                }
                g.mirror == Mirror.Wave -> e.engine.command("brushflow.symmetryLine", buildJsonObject {
                    putJsonArray("points") { for (p in s.wave()) add(buildJsonArray { add(p.x); add(p.y) }) }
                })
                else -> e.engine.command("paint.setSymmetry", buildJsonObject {
                    put("mode", g.mirror.id)
                    putJsonArray("center") { add(s.centre.x); add(s.centre.y) }
                    put("rotation", s.engineTurn)
                    g.mirror.parts?.let { put("axes", s.count) }
                })
            }
        }
    }

    /** The end of a straight line from [from] that is pulled to [at]: along the guide, or on a crossing of it. */
    fun straight(tool: Tool, from: Offset, at: Offset, dp: Float): Offset {
        val s = shape ?: return at
        if (steer(tool, from, dp) == null) return at
        val to = if (now.snap) s.crossing(at) else at
        val way = if (now.assist) s.ways(from).maxByOrNull { abs(it.dot(at - from)) } else null
        return if (way == null) to else from + way * (to - from).dot(way)
    }

    /** For a stroke of [tool] from [start], or null when nothing steers it. */
    fun steer(tool: Tool, start: Offset, dp: Float): Steer? {
        val g = now
        val part = when {
            e.picture?.quickMask == true -> Steered.Mask
            tool == Tool.Eraser || tool == Tool.BackgroundEraser -> Steered.Erase
            tool.group == Group.Select -> Steered.Select
            tool.group == Group.Shape || tool == Tool.Gradient -> Steered.Shape
            else -> Steered.Brush
        }
        if (part !in g.steers) return null
        if (g.alongLines && e.rulers.choice.lines) {
            e.rulers.guides.map { it to e.rulers.distanceTo(it, e.view.toScreen(start)) }.filter { it.second < 16 * dp }.minByOrNull { it.second }?.first?.let { l ->
                val at = l.at.toFloat()
                return Steer(null, if (l.vertical) Offset(0f, 1f) else Offset(1f, 0f), if (l.vertical) Offset(at, start.y) else Offset(start.x, at), 0f, true, false)
            }
        }
        val shape = shape?.takeIf { g.kind != null && g.kind != GuideKind.Symmetry && (g.assist || g.snap) } ?: return null
        return Steer(shape, null, start, 8 * dp / e.view.scale, g.assist, g.snap)
    }
}
