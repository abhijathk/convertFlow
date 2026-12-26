package app.brushflow.editor

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.ui.geometry.Offset
import app.brushflow.engine.EngineError
import app.brushflow.engine.StrokePoint
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.putJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.concurrent.Volatile
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

/** A finger on the picture, turned into what the tool in use does. Positions are in picture pixels. */
class Hand(private val e: Editor) {
    private var tool = Tool.Brush

    /** Screen pixels in one dp. */
    var dp = 1f

    /** The stroke under the finger. The one before it may still be on its way into the picture. */
    private var stroke: Live? = null

    private class Live(val command: String, val params: JsonObject, val taper: Tapering?) {
        val points = mutableListOf<StrokePoint>()

        /** The engine refused it. */
        @Volatile var failed = false
    }

    private var from = Offset.Zero
    private var steer: Steer? = null

    /** Where Clone Stamp and Healing Brush copy from, and how far the source lies from the finger once a stroke began. */
    var source: Offset? = null
        private set
    private var sourceShift: Offset? = null

    /** The sources of the Clone Source panel. */
    private val sources = arrayOfNulls<Offset>(5)
    private var slot = 0

    fun slot(i: Int) {
        sources[slot] = source
        slot = i
        source = sources[i]
        sourceShift = null
    }

    /** Copies from here on. */
    fun from(at: Offset) {
        source = at
        sourceShift = null
    }

    /** Where the last stroke ended, for a straight line from there. */
    private var ended: Offset? = null

    /** How a new selection joins the one there is, with the keys that are held. */
    private val join get() = when {
        Key.Shift in e.keys && Key.Alt in e.keys -> Join.Intersect
        Key.Shift in e.keys && e.picture?.hasSelection == true -> Join.Add
        Key.Alt in e.keys -> Join.Subtract
        else -> e.join
    }

    fun down(p: StrokePoint) {
        tool = e.inHand
        if (Key.Ctrl in e.keys) tool = Tool.Move
        if (Key.Alt in e.keys && tool.reach == Reach.Stroke) {
            if (tool == Tool.CloneStamp || tool == Tool.HealingBrush) newSource() else if (tool.usesColour) tool = Tool.Eyedropper
        }
        val at = Offset(p.x.toFloat(), p.y.toFloat())
        e.touched = at
        if (e.habits.minimiseOnDraw && tool.reach == Reach.Stroke && !e.habits.locked) { e.panelShown = false; e.barShown = false }
        steer = if (tool.reach == Reach.Stroke || tool.reach == Reach.Drag || tool == Tool.Lasso || tool == Tool.OutlineFill) e.guide.steer(tool, at, dp) else null
        from = steer?.start ?: at
        when (tool.reach) {
            Reach.Stroke -> beginStroke(if (from == at) p else StrokePoint(from.x.toDouble(), from.y.toDouble(), p.time, p.pressure, p.tiltX, p.tiltY, p.rotation))
            Reach.Drag -> e.trace = listOf(from, from)
            Reach.Outline -> if (carries(at)) carried = true else e.trace = listOf(from)
            Reach.Move -> e.move.down()
            Reach.Tap -> wand = null
             Reach.View, Reach.Own -> Unit
        }
    }

    fun move(points: List<StrokePoint>) {
        val at = points.last().let { Offset(it.x.toFloat(), it.y.toFloat()) }
        e.touched = at
        when (tool.reach) {
            Reach.Stroke -> stroke?.let { s ->
                val line = (steer?.move(points) ?: points).also { s.points += it }.let { s.taper?.next(it) ?: it }
                if (line.isNotEmpty()) e.run { if (!s.failed) e.strokeChanged(e.engine.strokePush(line)) }
            }
            Reach.Drag -> e.trace = listOf(from, guided(at))
            Reach.Move -> e.move.move(at - from, dp)
            Reach.Outline -> if (carried) e.carry = at - from else if (!snapped) e.trace += (steer?.move(points) ?: points).map { Offset(it.x.toFloat(), it.y.toFloat()) }
            Reach.Tap -> if (tool == Tool.MagicWand && e.wandSlides) slideWand(at)
             Reach.View, Reach.Own -> Unit
        }
    }

    fun up(at: Offset) {
        finish(at)
        e.keys.used()
    }

    private fun finish(at: Offset) {
        when (tool.reach) {
            Reach.Stroke -> stroke?.let { s ->
                stroke = null
                ended = at
                val end = steer?.end()?.let { s.taper?.next(listOf(it)) ?: listOf(it) }
                val whole = s.taper?.whole()
                e.run {
                    try {
                        if (!s.failed && end != null) e.strokeChanged(e.engine.strokePush(end))
                        if (!s.failed && whole != null) {
                            // Only now it is known where the stroke ends, so it is drawn again with that end thinned.
                            e.engine.strokeCancel()
                            e.engine.strokeBegin(s.command, s.params, whole.take(1))
                            e.engine.strokePush(whole.drop(1))
                        }
                        if (!s.failed) e.engine.strokeEnd()
                    } finally {
                        e.strokeDone()
                    }
                }
            }
            Reach.Tap -> if (wand != null) slideWand(at, true) else tap(at)
            Reach.Move -> if (!e.move.up()) e.command("layer.pickAt") { put("x", from.x); put("y", from.y) }
            Reach.Drag -> {
                e.trace = emptyList()
                drag(from, guided(at))
            }
            Reach.Outline -> if (carried) letGo(at - from) else {
                val line = e.trace + listOfNotNull(steer?.end()?.takeIf { !snapped }?.let { Offset(it.x.toFloat(), it.y.toFloat()) })
                snapped = false
                e.trace = emptyList()
                outline(line)
            }
            Reach.View, Reach.Own -> Unit
        }
    }

    /** The other end of a line or box with the guide's help: along it for a line, on a crossing for both. */
    private fun guided(at: Offset): Offset {
        val s = e.guide.shape ?: return at
        val g = e.guide.now
        if (steer == null) return at
        val straight = tool == Tool.Line
        val to = if (g.snap) s.crossing(at) else at
        val way = if (straight && g.assist) s.ways(from).maxByOrNull { kotlin.math.abs(it.dot(at - from)) } else null
        return if (way == null) to else from + way * (to - from).dot(way)
    }

    /** The selection goes along with the finger. */
    private var carried = false

    /** The outline was made clean, so the finger no longer draws it. */
    private var snapped = false

    /** The threshold the wand began with, once the finger slides. */
    private var wand: Float? = null

    private fun carries(at: Offset): Boolean {
        carried = false
        val b = e.picture?.selectionBounds
        return (tool == Tool.Patch || tool == Tool.ContentAwareMove) && b != null && at.x in b[0]..b[0] + b[2] && at.y in b[1]..b[1] + b[3]
    }

    private fun letGo(by: Offset) {
        carried = false
        if (by.getDistance() * e.view.scale < 8 * dp) {
            e.carry = Offset.Zero
            return
        }
        val command = tool.command
        val params = JsonObject(e.now.more + ("offset" to JsonArray(listOf(JsonPrimitive(by.x.roundToInt()), JsonPrimitive(by.y.roundToInt())))))
        e.run {
            try {
                e.engine.command(command, params)
            } finally {
                e.strokeDone()
                withContext(Dispatchers.Main) { e.carry = Offset.Zero }
            }
        }
    }

    /** To the right the wand takes more, to the left less. */
    private fun slideWand(at: Offset, last: Boolean = false) {
        val by = (at.x - from.x) * e.view.scale / dp
        val start = wand ?: if (abs(by) < 14) return else e.now.tolerance.also { wand = it }
        val v = (start + by / 4).coerceIn(0f, 100f)
        e.set { copy(tolerance = v) }
        e.live(tool.command, wandAt(from), last)
        if (last) wand = null
    }

    private fun wandAt(p: Offset) = buildJsonObject {
        put("x", p.x)
        put("y", p.y)
        put("tolerance", e.now.tolerance * 2.55f)
        put("sampleAllLayers", e.now.allLayers)
        put("antiAlias", e.softEdge)
        put("mode", join.id)
    }

    /** The finger rests at the end of an outline: when a clean shape was meant, the outline becomes it. */
    fun snapOutline(): Boolean {
        val found = recognise(e.trace) ?: return false
        if (!found.outline.closed) return false
        e.trace = found.outline.points()
        snapped = true
        return true
    }

    fun cancel() {
        e.trace = emptyList()
        carried = false
        snapped = false
        e.carry = Offset.Zero
        if (wand != null) {
            wand = null
            e.dropLive()
        }
        if (tool.reach == Reach.Move) e.move.cancel()
        if (stroke != null) {
            stroke = null
            e.run {
                e.engine.strokeCancel()
                e.strokeDone()
            }
        }
    }

    /** The finger rests at the end of a stroke: when a clean shape was meant, it takes the stroke's place. */
    fun snap(): Snapped? {
        val s = stroke ?: return null
        if (tool != Tool.Brush && tool != Tool.Pencil || e.picture?.quickMask == true) return null
        if (e.of(tool).edits.on("buildUp")) return null
        val found = recognise(s.points.map { Offset(it.x.toFloat(), it.y.toFloat()) }) ?: return null
        val snapped = Snapped(e, found, s.points.toList(), s.command, s.params, e.of(tool).size, e.colour)
        cancel()
        return snapped
    }

    // --- strokes ---

    private fun beginStroke(p: StrokePoint) {
        val at = Offset(p.x.toFloat(), p.y.toFloat())
        if ((tool == Tool.CloneStamp || tool == Tool.HealingBrush) && source == null) {
            source = at
            e.command("cloneSource.set") { putJsonArray("source") { add(at.x); add(at.y) } }
            e.say("Copying from here. Now paint where you want it.")
            return
        }
        val wet = tool == Tool.Smudge && e.of(tool).brush != null
        val params = if (wet) mixing(e.of(tool)) else strokeParams(at)
        val now = e.of(tool)
        val s = Live(if (wet) Tool.MixerBrush.command else tool.command, params, if (e.whole(tool) && now.taper.on) Tapering(now.taper, now.size) else null)
        val line = ended?.takeIf { Key.Shift in e.keys }
        if (line != null) s.points += StrokePoint(line.x.toDouble(), line.y.toDouble(), p.time - 100, p.pressure)
        s.points += p
        val first = s.points.toList().let { s.taper?.next(it) ?: it }
        stroke = s
        e.run {
            try {
                e.strokeChanged(e.engine.strokeBegin(s.command, params, first))
            } catch (x: EngineError) {
                s.failed = true
                throw x
            }
        }
    }

    /** Take the next touch as the place to copy from. */
    fun newSource() {
        source = null
        sourceShift = null
    }

    private fun strokeParams(at: Offset): JsonObject = buildJsonObject {
        val s = e.of(tool)
        put("size", s.size)
        // A mask holds no paint for the brush to lie on, and healing on a new layer starts from an empty one.
        val borrowed = s.brush.takeIf { tool in Borrowing && e.picture?.masking != true && e.picture?.quickMask != true && s.more["newLayer"].toString() != "true" }
        if (borrowed != null) putJsonObject("library") {
            put("size", s.size)
            put("preset", borrowed)
            put("brush", s.patch())
            put("zoom", e.view.scale)
        }
        when (tool) {
            Tool.Brush, Tool.Pencil, Tool.Eraser -> {
                put("opacity", s.opacity / 100)
                if (tool != Tool.Pencil) put("smoothing", s.smoothing / 100)
                put("brush", s.patch())
                s.brush?.let { put("preset", it) }
                put("zoom", e.view.scale)
                if (tool == Tool.Eraser) put("erase", true) else put("color", e.ink)
                if (tool == Tool.Eraser && s.brush == null) put("hardness", s.hardness / 100)
            }
            Tool.MixerBrush -> {
                put("color", e.ink)
                put("flow", s.opacity)
                put("brush", s.patch())
                s.brush?.let { put("preset", it) }
            }
            Tool.ColourReplacement -> {
                put("color", e.ink)
                put("tolerance", max(1f, s.tolerance))
            }
            Tool.BackgroundEraser -> {
                put("hardness", s.hardness / 100)
                put("tolerance", max(1f, s.tolerance))
            }
            else -> {
                put("hardness", s.hardness)
                // The live picture and the finished stroke match only without the engine's own smoothing here.
                put("smoothing", false)
                s.edits["spacing"]?.let { put("spacing", s.edits.number("spacing") * 100) }
                if (tool != Tool.Sponge) s.edits["flow"]?.let { put("flow", max(1f, s.edits.number("flow") * 100)) }
                when (tool) {
                    Tool.Smudge, Tool.Blur, Tool.Sharpen -> put("strength", s.strength)
                    Tool.Dodge, Tool.Burn -> put("exposure", s.strength)
                    Tool.Sponge -> put("flow", s.strength)
                    else -> put("opacity", s.opacity)
                }
                if (tool == Tool.CloneStamp || tool == Tool.HealingBrush) {
                    val aligned = (s.more["aligned"] as? JsonPrimitive)?.content != "false"
                    val shift = sourceShift?.takeIf { aligned } ?: ((source ?: at) - at).also { sourceShift = it }
                    putJsonArray("offset") { add(shift.x); add(shift.y) }
                }
                if (tool == Tool.SpotHealing || tool == Tool.Smudge || tool == Tool.Blur || tool == Tool.Sharpen) put("sampleAllLayers", s.allLayers)
                if (tool == Tool.Remove) put("sampleAllLayers", s.allLayers)
                for ((name, v) in s.more) if (name != "aligned" || tool == Tool.PatternStamp) put(name, v)
            }
        }
    }

    /** A smudge with a tip from the library: the engine's wet brush, which takes along what it touches. */
    private fun mixing(s: ToolSettings) = buildJsonObject {
        put("size", s.size)
        put("preset", s.brush)
        put("brush", s.patch())
        val ink = buildJsonArray { e.ink.drop(1).chunked(2).forEach { add(it.toInt(16) / 255f) }; add(1f) }
        put("color", ink)
        // Each stroke starts afresh. The engine fills the brush when its colour is new to it, so an empty brush knows it.
        putJsonObject("mixerState") { if (s.load == 0f) put("color", ink) }
        put("load", s.load)
        put("wet", max(1f, s.wet))
        put("mix", 100 - s.load)
        put("flow", s.strength)
        put("sampleAllLayers", s.allLayers)
    }

    // --- one touch ---

    private fun tap(p: Offset) {
        val s = e.now
        fun JsonObjectBuilder.at() {
            put("x", p.x)
            put("y", p.y)
        }
        when (tool) {
            Tool.PaintBucket -> e.bucket(p, e.ink)
            Tool.MagicEraser -> e.command(tool.command) {
                at()
                put("tolerance", s.tolerance * 2.55f)
                put("opacity", max(1f, s.opacity))
                put("sampleAllLayers", s.allLayers)
            }
            Tool.Eyedropper -> e.pickAt(p)
            Tool.MagicWand -> e.command(tool.command, wandAt(p))
            Tool.PolygonalLasso -> corner(p)
            Tool.SingleRowMarquee, Tool.SingleColumnMarquee -> e.command(tool.command) {
                put("x", p.x.toInt())
                put("y", p.y.toInt())
                put("width", 1)
                put("height", 1)
                put("line", if (tool == Tool.SingleRowMarquee) "row" else "column")
                put("mode", join.id)
            }
            Tool.HorizontalType, Tool.VerticalType -> e.writeAt(p, tool == Tool.VerticalType)
            Tool.RedEye -> e.command(tool.command) { at(); for ((name, v) in s.more) put(name, v) }
            Tool.ColourSampler, Tool.Count, Tool.Note -> e.command(tool.command) { at() }
            else -> Unit
        }
    }

    /** One more corner. On the first one, or twice on the same place, the outline closes. */
    private fun corner(p: Offset) {
        val all = e.corners
        val near = 24 * dp / e.view.scale
        if (all.size >= 3 && (p - all.first()).getDistance() < near || all.isNotEmpty() && (p - all.last()).getDistance() < near / 2) closeCorners()
        else e.corners = all + p
    }

    fun closeCorners() {
        val all = e.corners
        e.corners = emptyList()
        if (all.size >= 3) lasso(all, true)
    }

    private fun lasso(line: List<Offset>, straight: Boolean) = e.command("select.lasso") {
        put("points", JsonArray(line.map { p -> buildJsonArray { add(p.x); add(p.y) } }))
        put("polygonal", straight)
        put("feather", e.feather)
        put("antiAlias", e.softEdge)
        put("mode", join.id)
    }

    // --- from one place to another ---

    private fun drag(a: Offset, b: Offset) {
        val even = Key.Shift in e.keys && e.picture?.hasSelection != true
        val r = boxOf(a, if (even) max(abs(b.x - a.x), abs(b.y - a.y)).let { n -> a + Offset(if (b.x < a.x) -n else n, if (b.y < a.y) -n else n) } else b)
        val small = r.width * e.view.scale < 4 && r.height * e.view.scale < 4
        fun JsonObjectBuilder.box() = putJsonArray("rect") { add(r.left); add(r.top); add(r.width); add(r.height) }
        when (tool) {
            Tool.RectangularMarquee, Tool.EllipticalMarquee ->
                if (small) e.command("select.deselect")
                else e.command(tool.command) {
                    put("x", r.left.roundToInt())
                    put("y", r.top.roundToInt())
                    put("width", max(1, r.width.roundToInt()))
                    put("height", max(1, r.height.roundToInt()))
                    put("ellipse", tool == Tool.EllipticalMarquee)
                    put("feather", e.feather)
                    put("antiAlias", e.softEdge)
                    put("mode", join.id)
                }
            Tool.ObjectSelection -> e.command(tool.command) {
                if (small) putJsonArray("point") { add(a.x); add(a.y) } else box()
                put("mode", join.id)
                put("sampleAllLayers", e.now.allLayers)
            }
            Tool.Rectangle, Tool.Ellipse, Tool.Triangle, Tool.Polygon, Tool.Star -> if (!small) e.command(tool.command) {
                box()
                put("kind", when (tool) {
                    Tool.Rectangle -> "rect"
                    Tool.Ellipse -> "ellipse"
                    Tool.Triangle -> "triangle"
                    Tool.Polygon -> "polygon"
                    else -> "star"
                })
                put("fill", e.colour.hex)
            }
            Tool.Line -> if (!small) e.command(tool.command) {
                put("kind", "line")
                putJsonArray("from") { add(a.x); add(a.y) }
                putJsonArray("to") { add(b.x); add(b.y) }
                put("weight", e.now.size)
                put("fill", e.colour.hex)
            }
            Tool.Ruler -> if (small) e.clearMeasure() else e.measured(a, b)
            Tool.Artboard, Tool.Slice -> if (!small) e.command(tool.command) { box() }
            Tool.Frame -> if (!small) e.command(tool.command) {
                put("x", r.left.roundToInt())
                put("y", r.top.roundToInt())
                put("width", max(1, r.width.roundToInt()))
                put("height", max(1, r.height.roundToInt()))
            }
            else -> Unit
        }
    }

    // --- outlines ---

    private fun outline(line: List<Offset>) {
        val long = line.zipWithNext { a, b -> abs(a.x - b.x) + abs(a.y - b.y) }.sum() * e.view.scale > 12
        val points = JsonArray(line.map { p -> buildJsonArray { add(p.x); add(p.y) } })
        when (tool) {
            Tool.Lasso, Tool.Patch, Tool.ContentAwareMove -> if (!long) e.command("select.deselect") else lasso(line, false)
            Tool.MagneticLasso -> if (long) e.command(tool.command) {
                put("points", JsonArray(points.filterIndexed { i, _ -> i % max(1, points.size / 24) == 0 }))
                put("feather", e.feather)
                put("antiAlias", e.softEdge)
                put("mode", join.id)
            }
            Tool.OutlineFill -> if (long) e.command(tool.command) {
                put("points", points)
                put("color", e.ink)
                put("opacity", max(1f, e.now.opacity))
            }
            Tool.QuickSelection -> e.command(tool.command) {
                put("points", points)
                put("size", e.now.size)
                put("mode", if (e.join == Join.Intersect || e.join == Join.New) "add" else join.id)
                put("sampleAllLayers", e.now.allLayers)
            }
            Tool.SelectionBrush -> e.command(tool.command) {
                put("points", points)
                put("size", e.now.size)
                put("hardness", e.now.hardness)
                put("opacity", max(1f, e.now.opacity))
                put("mode", if (e.join == Join.Subtract) "subtract" else "add")
            }
            else -> Unit
        }
    }
}

internal fun JsonObjectBuilder.flag(name: String, on: Boolean) = put(name, JsonPrimitive(on))
