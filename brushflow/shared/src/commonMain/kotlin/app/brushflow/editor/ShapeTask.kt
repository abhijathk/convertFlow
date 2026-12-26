package app.brushflow.editor

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import app.brushflow.engine.EngineError
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** What the shape and pen tools make. */
enum class Makes(val label: String) { Shape("Shape"), Path("Path"), Pixels("Pixels") }

/** What a brush stroke becomes when the finger rests at its end. */
enum class KeepAs { Paint, Shape, Selection }

/** How a new shape joins the one in hand. */
enum class Joins(val label: String, val id: String) {
    Own("On a new layer", ""), Add("Joined", "combine"), Subtract("Cut out", "subtract"), Intersect("Overlap", "intersect"), Exclude("All but overlap", "exclude")
}

/** The look and habits of the shape tools, kept while other tools are used. */
@Stable
class ShapeChoice {
    var makes by mutableStateOf(Makes.Shape)
    var keepAs by mutableStateOf(KeepAs.Paint)
    var joins by mutableStateOf(Joins.Own)

    /** What the engine takes for a fill. Null follows the colour in hand. */
    var fill by mutableStateOf<JsonElement?>(null)
    var stroke by mutableStateOf<JsonObject?>(null)
    var width by mutableStateOf(3f)
    var corner by mutableStateOf(0f)
    var sides by mutableStateOf(6)
    var points by mutableStateOf(5)
    var ratio by mutableStateOf(.5f)
    var arrowStart by mutableStateOf(false)
    var arrowEnd by mutableStateOf(false)
    var even by mutableStateOf(false)
    var centred by mutableStateOf(false)
    var preset by mutableStateOf("Heart")

    /** The path picked in the Paths panel: "work", or a saved one with [saved]. Null takes the layer's own. */
    var path by mutableStateOf<String?>(null)
    var saved by mutableStateOf(false)
    var taper by mutableStateOf(true)

    /** The path in hand isn't drawn over the picture. */
    var hidden by mutableStateOf(false)
}

/** The path that is being edited and where it belongs. */
class PathInHand(val name: String, val saved: Boolean, val layer: Long?, val outline: Outline, val live: JsonObject?, val look: JsonObject?) {
    fun JsonObjectBuilder.where() {
        put("name", name)
        if (saved) put("saved", true)
        if (layer != null) put("layer", layer)
    }
}

/** Shapes, the pens and the tools that change paths, all under one finger. */
@Stable
class ShapeTask(internal val e: Editor) : Task("Shape") {
    override val buttons get() = false
    internal val c = e.shape
    private val tool get() = e.tool

    var hand by mutableStateOf<PathInHand?>(null)
        private set

    /** The path as the finger has it, before the engine has answered. */
    private var shown by mutableStateOf<Outline?>(null)
    var picked by mutableStateOf<Set<KnotAt>>(emptySet())
        private set

    /** The pen's line until it is closed or ended. */
    var draft by mutableStateOf<List<Knot>>(emptyList())
        private set
    private var closing by mutableStateOf(false)

    /** The box or line under the finger. */
    private var box by mutableStateOf<Pair<Offset, Offset>?>(null)
    private var trace by mutableStateOf<List<Offset>>(emptyList())

    private var read = -1L
    private var readPath: String? = null
    private var held: Touch? = null
    private var grip = -1
    private var draftAt = -1
    private var from = Offset.Zero
    private var moved = false
    private var before: Outline = emptyList()

    // --- the path in hand ---

    /** Reads the path of the layer or the one picked, after each change. */
    fun follow() {
        val p = e.picture ?: return
        if ((p.revision == read && readPath == c.path + c.saved) || held != null || grip >= 0) return
        read = p.revision
        readPath = c.path + c.saved
        e.run {
            val list = e.engine.command("path.list").jsonObject
            val name = c.path?.takeIf { n -> if (n == "work" && !c.saved) list["workPath"] != JsonNull else list["paths"]!!.jsonArray.any { it.jsonObject.word("name") == n } }
            val own = (list["layerPath"] as? JsonObject)?.get("layer")?.jsonPrimitive?.longOrNull
            val next = when {
                name != null -> read(name, c.saved, null)
                own != null -> read("layer", false, own)
                list["workPath"] != JsonNull -> read("work", false, null)
                else -> null
            }
            withContext(Dispatchers.Main) {
                if (held != null || grip >= 0) return@withContext
                hand = next
                shown = null
                picked = picked.filter { s -> next != null && s.knot < (next.outline.getOrNull(s.line)?.knots?.size ?: 0) }.toSet()
                next?.look?.let { look ->
                    // The panel shows what the shape in hand looks like.
                    c.fill = look["fill"]
                    c.stroke = (look["stroke"] as? JsonObject)?.let { s -> JsonObject(s - "fill" + ("color" to s.getValue("fill"))) }
                    c.stroke?.let { c.width = it.number("width") }
                    next.live?.let { live ->
                        c.corner = (live["radii"] as? JsonArray)?.let { (it[0] as JsonPrimitive).contentOrNull?.toFloat() } ?: live.number("cornerRadius")
                    }
                }
            }
        }
    }

    private fun read(name: String, saved: Boolean, layer: Long?): PathInHand {
        val info = if (layer != null) try { e.engine.command("shape.info", buildJsonObject { put("layer", layer) }).jsonObject } catch (_: EngineError) { null } else null
        val path = e.engine.command("path.info", buildJsonObject { put("name", name); if (saved) put("saved", true) }).jsonObject["path"]
        return PathInHand(name, saved, layer, outlineOf(path), info?.get("live") as? JsonObject, info)
    }

    // --- making ---

    private val fill: JsonElement get() = c.fill ?: JsonPrimitive(e.colour.hex)

    private fun JsonObjectBuilder.look() {
        put("fill", fill)
        put("stroke", c.stroke ?: JsonNull)
    }

    private fun JsonObjectBuilder.joined() {
        val on = hand?.layer?.takeIf { hand?.look != null }
        if (c.joins != Joins.Own && on != null) {
            put("addTo", on)
            put("op", c.joins.id)
        }
    }

    /** Makes what the tools are set to make of a shape the engine knows by [params], or of a finished [line]. */
    private fun make(id: String, params: JsonObject, line: Contour? = null) = e.run {
        try {
            if (c.makes == Makes.Shape) {
                e.engine.command(id, JsonObject(params + buildJsonObject { look(); joined() }))
                withContext(Dispatchers.Main) { c.path = null }
                return@run
            }
            // The engine draws its own shapes only as layers, so their outline comes from one that is taken back at once.
            val outline = if (line != null) listOf(line) else {
                val made = e.engine.command(id, params).jsonObject
                e.engine.command("edit.undo")
                outlineOf(made["path"])
            }
            if (c.makes == Makes.Path) {
                val work = e.engine.command("path.list").jsonObject["workPath"] != JsonNull
                e.engine.command("path.set", buildJsonObject {
                    put("path", outline.json())
                    if (work) put("op", c.joins.id.ifEmpty { "combine" })
                })
                withContext(Dispatchers.Main) { c.path = "work"; c.saved = false }
            } else for (l in outline) e.engine.command("paint.outlineFill", buildJsonObject {
                put("points", JsonArray(l.points().map { it.pair() }))
                put("color", (fill as? JsonPrimitive)?.contentOrNull ?: e.colour.hex)
            })
        } finally {
            e.strokeDone()
        }
    }

    private fun Offset.to(o: Offset): Rect {
        var d = o - this
        if ((c.even || Key.Shift in e.keys) && tool != Tool.Line) max(abs(d.x), abs(d.y)).let { d = Offset(if (d.x < 0) -it else it, if (d.y < 0) -it else it) }
        return if (c.centred || Key.Alt in e.keys) boxOf(this - d, this + d) else boxOf(this, this + d)
    }

    private val count get() = if (tool == Tool.Star) c.points else c.sides

    private fun make(a: Offset, b: Offset) {
        val r = a.to(b)
        if (tool == Tool.CustomShape) return make("shape.presets.place", buildJsonObject {
            put("preset", c.preset)
            putRect(r)
            put("keepAspect", c.even)
        }).let {}
        make("shape.create", buildJsonObject {
            if (tool == Tool.Line) {
                put("kind", "line")
                put("from", a.pair())
                put("to", b.pair())
                put("weight", c.width.coerceAtLeast(1f))
                put("arrowStart", c.arrowStart)
                put("arrowEnd", c.arrowEnd)
                val head = max(12f, c.width * 4)
                put("arrowWidth", head)
                put("arrowLength", head)
            } else {
                put("kind", when (tool) {
                    Tool.Ellipse -> "ellipse"
                    Tool.Triangle -> "triangle"
                    Tool.Polygon -> "polygon"
                    Tool.Star -> "star"
                    else -> if (c.corner > 0) "roundedRect" else "rect"
                })
                putRect(r)
                corners(c.corner)
                if (tool == Tool.Polygon || tool == Tool.Star) put("sides", count)
                if (tool == Tool.Star) put("starRatio", c.ratio)
            }
        })
    }

    private fun JsonObjectBuilder.putRect(r: Rect) = putJsonArray("rect") { for (v in listOf(r.left, r.top, r.width, r.height)) add(JsonPrimitive(v)) }
    private fun JsonObjectBuilder.corners(v: Float, kind: Tool = tool) {
        if (kind == Tool.Rectangle) { if (v > 0) putJsonArray("radii") { repeat(4) { add(JsonPrimitive(v)) } } } else if (kind != Tool.Ellipse) put("cornerRadius", v)
    }

    // --- the look ---

    /** Changes the shape in hand, live. Without one the choice holds for the next shape. */
    private fun edit(last: Boolean, change: JsonObjectBuilder.() -> Unit) {
        val on = hand?.takeIf { it.look != null }?.layer ?: return
        e.live("shape.edit", buildJsonObject { put("layer", on); change() }, last)
    }

    fun fill(f: JsonElement, last: Boolean = false) {
        c.fill = f
        edit(last) { put("fill", f) }
    }

    fun stroke(last: Boolean = false, change: JsonObjectBuilder.() -> Unit) {
        val start = c.stroke ?: buildJsonObject {
            put("width", c.width.coerceAtLeast(1f))
            put("color", "#292d37")
        }
        val s = JsonObject(start + buildJsonObject(change))
        c.stroke = s
        edit(last) { put("stroke", s) }
    }

    fun noStroke() {
        c.stroke = null
        edit(true) { put("stroke", JsonNull) }
    }

    fun width(v: Float) {
        c.width = v
        if (hand?.live?.word("kind") == "line") edit(false) { put("weight", v.coerceAtLeast(1f)) }
        else if (c.stroke != null) stroke { put("width", v) }
    }

    fun corner(v: Float) {
        c.corner = v
        val live = hand?.live ?: return
        when (live.word("kind")) {
            "rect", "roundedRect" -> edit(false) { putJsonArray("radii") { repeat(4) { add(JsonPrimitive(v)) } } }
            "triangle", "polygon", "star" -> edit(false) { put("cornerRadius", v) }
        }
    }

    fun sides(n: Int) {
        if (tool == Tool.Star) c.points = n else c.sides = n
        if (hand?.live?.word("kind") == (if (tool == Tool.Star) "star" else "polygon")) edit(false) { put("sides", n) }
    }

    fun ratio(v: Float) {
        c.ratio = v
        if (hand?.live?.word("kind") == "star") edit(false) { put("starRatio", v) }
    }

    // --- the pen ---

    /** Ends the pen's line, closed or as it is. */
    fun end(closed: Boolean = false) {
        val line = Contour(draft, closed)
        draft = emptyList()
        closing = false
        if (line.knots.size < 2) return
        make("shape.create", buildJsonObject { put("kind", "path"); put("path", listOf(line).json()) }, line)
    }

    override fun undo(): Boolean {
        if (draft.isEmpty()) return false
        draft = draft.dropLast(1)
        if (tool == Tool.CurvaturePen) curve()
        return true
    }

    override val canUndo get() = draft.isNotEmpty()

    /** The curvature pen's points find their own handles. */
    private fun curve() {
        val now = draft
        if (now.isEmpty()) return
        e.run {
            val made = outlineOf(e.engine.command("brushflow.curvature", buildJsonObject {
                put("points", JsonArray(now.map { it.at.pair() }))
                put("corners", JsonArray(now.map { JsonPrimitive(!it.smooth) }))
                put("closed", closing)
            })).firstOrNull()?.knots ?: return@run
            withContext(Dispatchers.Main) {
                if (draft.size == made.size) draft = made.mapIndexed { i, k -> k.moved(draft[i].at - k.at).copy(smooth = draft[i].smooth) }
            }
        }
    }

    // --- the finger ---

    private fun Offset.view() = e.view.toScreen(this)

    /** The corners of a shape that still knows its kind. Pulling one makes it bigger or smaller. */
    private fun grips(): List<Offset> {
        val r = (hand?.live?.get("rect") as? JsonArray)?.map { it.jsonPrimitive.content.toFloat() } ?: return emptyList()
        if (tool.reach != Reach.Drag) return emptyList()
        return Rect(Offset(r[0], r[1]), Size(r[2], r[3])).let { listOf(it.topLeft, it.topRight, it.bottomRight, it.bottomLeft) }
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        val p = e.view.toPicture(at)
        from = p
        moved = false
        held = null
        grip = -1
        draftAt = -1
        fun near(o: Offset) = (o.view() - at).getDistance()
        when (tool) {
            Tool.Pen, Tool.CurvaturePen -> {
                if (draft.isEmpty()) hand?.outline?.touch(p, reach * .7f / e.view.scale, picked)?.let { t ->
                    // An existing point or handle is moved. Anywhere else a new line begins.
                    if (t is Touch.Handle || t is Touch.Point) return grab(t)
                }
                val i = draft.indices.minByOrNull { near(draft[it].at) }?.takeIf { near(draft[it].at) <= reach * .8f }
                when {
                    i == 0 && draft.size > 1 -> { closing = true; draftAt = 0 }
                    i != null -> draftAt = i
                    else -> {
                        draft = draft + Knot(p, smooth = tool == Tool.CurvaturePen)
                        draftAt = draft.lastIndex
                    }
                }
                if (tool == Tool.CurvaturePen) curve()
            }
            Tool.FreeformPen -> trace = listOf(p)
            Tool.AddAnchorPoint, Tool.DeleteAnchorPoint, Tool.ConvertPoint, Tool.DirectSelection -> {
                val t = hand?.outline?.touch(p, reach / e.view.scale, picked) ?: run { picked = emptySet(); return true }
                return grab(t)
            }
            Tool.PathSelection -> {
                val all = hand?.outline.orEmpty()
                val t = all.touch(p, reach / e.view.scale, emptySet())
                val line = when (t) {
                    is Touch.Point -> t.spot.line
                    is Touch.Segment -> t.spot.line
                    else -> all.indices.lastOrNull { all[it].closed && all[it].holds(p) }
                }
                picked = if (line == null) emptySet() else all[line].knots.indices.map { KnotAt(line, it) }.toSet()
                if (line != null) return grab(Touch.Segment(KnotAt(line, 0), 0f))
            }
            else -> {
                grip = grips().let { g -> g.indices.minByOrNull { near(g[it]) }?.takeIf { near(g[it]) <= reach } } ?: -1
                if (grip < 0) box = p to p
            }
        }
        return true
    }

    private fun grab(t: Touch): Boolean {
        held = t
        before = hand!!.outline
        if (t is Touch.Point && t.spot !in picked) picked = setOf(t.spot)
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        if (!moved && (p - from).getDistance() * e.view.scale < 8) return
        moved = true
        val d = p - from
        val t = held
        when {
            t != null -> pull(t, p, d, false)
            grip >= 0 -> resize(p, false)
            draftAt >= 0 -> draft = draft.mapIndexed { i, k ->
                if (i != draftAt) k
                else if (tool == Tool.CurvaturePen) k.moved(p - k.at)
                else k.copy(before = k.at * 2f - p, after = p, smooth = true)
            }.also { if (tool == Tool.CurvaturePen) curve() }
            tool == Tool.FreeformPen -> trace += p
            else -> box?.let { (a, _) -> box = a to p }
        }
    }

    private fun pull(t: Touch, p: Offset, d: Offset, last: Boolean) {
        val h = hand ?: return
        fun send(id: String, change: JsonObjectBuilder.() -> Unit) = e.live(id, buildJsonObject { with(h) { where() }; change() }, last)
        when (tool) {
            Tool.PathSelection -> {
                shown = before.moved(picked, d)
                if (h.look != null && picked.size == before.sumOf { it.knots.size }) e.live("shape.edit", buildJsonObject {
                    put("layer", h.layer)
                    put("move", d.pair())
                    put("stepName", "Drag Paths")
                }, last) else send("path.moveAnchors") {
                    put("anchors", JsonArray(picked.map(KnotAt::json)))
                    put("move", d.pair())
                    put("stepName", "Drag Paths")
                }
            }
            Tool.ConvertPoint -> when (t) {
                is Touch.Handle -> {
                    shown = before.handled(t.spot, t.out, p, true)
                    send("path.moveHandle") { handle(t, p); put("independent", true); put("stepName", "Corner Drag") }
                }
                is Touch.Point -> {
                    val at = before[t.spot.line].knots[t.spot.knot].at
                    shown = before.mapIndexed { i, l -> if (i != t.spot.line) l else l.copy(knots = l.knots.mapIndexed { n, k -> if (n == t.spot.knot) Knot(at, at * 2f - p, p, true) else k }) }
                    send("path.convertPoint") { spot(t.spot); put("out", p.pair()) }
                }
                is Touch.Segment -> Unit
            }
            Tool.AddAnchorPoint, Tool.DeleteAnchorPoint -> Unit
            else -> when (t) {
                is Touch.Handle -> {
                    shown = before.handled(t.spot, t.out, p, false)
                    send("path.moveHandle") { handle(t, p) }
                }
                is Touch.Point -> {
                    shown = before.moved(picked, d)
                    send("path.moveAnchors") {
                        put("anchors", JsonArray(picked.map(KnotAt::json)))
                        put("move", d.pair())
                        if (tool == Tool.CurvaturePen) put("curvature", true)
                    }
                }
                is Touch.Segment -> send("path.bendSegment") { spot(t.spot); put("t", t.t); put("move", d.pair()) }
            }
        }
    }

    private fun JsonObjectBuilder.spot(s: KnotAt) { put("subpath", s.line); put("knot", s.knot) }
    private fun JsonObjectBuilder.handle(t: Touch.Handle, p: Offset) { spot(t.spot); put("handle", if (t.out) "out" else "in"); put("to", p.pair()) }

    private var pulledBox: Rect? by mutableStateOf(null)

    private fun resize(p: Offset, last: Boolean) {
        val across = grips()[(grip + 2) % 4]
        val r = across.let { a ->
            var d = p - a
            if (c.even) max(abs(d.x), abs(d.y)).let { d = Offset(if (d.x < 0) -it else it, if (d.y < 0) -it else it) }
            boxOf(a, a + d)
        }
        pulledBox = r
        if (r.width >= 1 && r.height >= 1) edit(last) { putRect(r) }
    }

    override fun up(e: Editor) {
        val t = held
        val h = hand
        when {
            t != null && h != null -> if (moved) e.keepLive().let { read = -1 } else tapped(t, h)
            grip >= 0 -> { if (moved) e.keepLive(); read = -1 }
            draftAt >= 0 -> {
                if (closing) end(true)
                else if (!moved && draftAt == draft.lastIndex && draft.size > 1 && from != draft.last().at) {
                    // A tap on the last point takes its handle away, so the next segment starts straight.
                    draft = draft.mapIndexed { i, k -> if (i == draftAt) if (tool == Tool.CurvaturePen) k.copy(smooth = !k.smooth) else k.copy(after = k.at, smooth = false) else k }
                    if (tool == Tool.CurvaturePen) curve()
                } else if (!moved && tool == Tool.CurvaturePen && draftAt < draft.lastIndex) {
                    draft = draft.mapIndexed { i, k -> if (i == draftAt) k.copy(smooth = !k.smooth) else k }
                    curve()
                }
            }
            tool == Tool.FreeformPen -> free()
            else -> box?.let { (a, b) ->
                box = null
                if (moved) make(a, b) else if (tool == Tool.PathSelection) {
                    c.path = null
                    e.command("layer.pickAt") { put("x", a.x); put("y", a.y) }
                }
            } ?: if (tool == Tool.PathSelection && !moved) {
                c.path = null
                e.command("layer.pickAt") { put("x", from.x); put("y", from.y) }
            } else Unit
        }
        held = null
        grip = -1
        draftAt = -1
        pulledBox = null
        follow()
    }

    private fun tapped(t: Touch, h: PathInHand) {
        fun send(id: String, change: JsonObjectBuilder.() -> Unit) = e.command(id) { with(h) { where() }; change() }
        when (tool) {
            Tool.AddAnchorPoint -> if (t is Touch.Segment) send("path.addAnchor") { spot(t.spot); put("t", t.t) }
            Tool.DeleteAnchorPoint -> if (t is Touch.Point) { picked = emptySet(); send("path.deleteAnchor") { spot(t.spot) } }
            Tool.ConvertPoint -> if (t is Touch.Point) {
                val l = h.outline[t.spot.line]
                val k = l.knots[t.spot.knot]
                if (k.before != k.at || k.after != k.at) send("path.convertPoint") { spot(t.spot) }
                else {
                    // A corner turns round along the way from the point before it to the one after.
                    val n = l.knots.size
                    val a = l.knots[(t.spot.knot + n - 1) % n].at
                    val b = l.knots[(t.spot.knot + 1) % n].at
                    send("path.convertPoint") { spot(t.spot); put("out", (k.at + (b - a) / 6f).pair()) }
                }
            }
            else -> Unit
        }
    }

    private fun free() {
        val line = trace
        trace = emptyList()
        if (line.size < 3) return
        val closed = (line.first() - line.last()).getDistance() * e.view.scale < 60
        e.run {
            val made = outlineOf(e.engine.command("brushflow.fitPath", buildJsonObject {
                put("points", JsonArray(line.map { it.pair() }))
                put("tolerance", (2 / e.view.scale).coerceAtLeast(.5f))
                put("closed", closed)
            })).firstOrNull() ?: return@run
            withContext(Dispatchers.Main) {
                draft = made.knots
                end(made.closed)
            }
        }
    }

    // --- what can be done with a path ---

    /** A command for the path in hand. */
    fun path(id: String, change: JsonObjectBuilder.() -> Unit = {}) {
        end()
        val h = hand ?: return e.say("Draw or pick a path first")
        e.command(id) { with(h) { where() }; change() }
    }

    fun select() = path("path.toSelection") { put("mode", e.join.id) }
    fun fillPath() = path("path.fill") { put("color", e.colour.hex) }

    /** Paints along the path with the brush the Brush tool holds. */
    fun strokePath() {
        end()
        val h = hand ?: return e.say("Draw or pick a path first")
        val b = e.of(Tool.Brush)
        e.command("brushflow.strokePath") {
            putJsonObject("with") {
                put("brush", b.patch())
                b.brush?.let { put("preset", it) }
            }
            putJsonObject("path") {
                with(h) { where() }
                put("simulatePressure", c.taper)
                put("size", b.size)
                put("opacity", b.opacity)
                put("color", e.colour.hex)
            }
        }
    }

    /** Keeps the path in hand as a custom shape. */
    fun define(name: String) {
        end()
        val h = hand
        e.command("edit.defineCustomShape", {
            e.readShapes()
            withContext(Dispatchers.Main) { e.say("$name is in Custom Shapes"); c.preset = name }
        }) {
            put("name", name)
            put("path", h?.name ?: "work")
        }
    }

    // --- ending ---

    override fun leave() {
        e.keepLive()
        end()
    }

    override fun finish() = leave()
    override fun cancel() { draft = emptyList(); e.keepLive() }

    /** The button at the end of the bar: ends the pen's line first, then the tool. */
    fun ready() {
        if (draft.isNotEmpty()) end() else e.pick(e.toolBeforeShapes)
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) = ShapeSide(this@ShapeTask)

    @Composable
    override fun ColumnScope.More(e: Editor) = ShapeMore(this@ShapeTask)

    @Composable
    override fun RowScope.Bar(e: Editor) = ShapeBar(this@ShapeTask)

    @Composable
    override fun ColumnScope.Under(e: Editor) = ShapeUnder(this@ShapeTask)

    override fun DrawScope.over(e: Editor) {
        val ink = Color(0xFFFFC53D)
        val dark = Color(0x66292D37)
        fun both(o: Outline) {
            val path = o.drawn(e.view::toScreen)
            drawPath(path, dark, style = Stroke(4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            drawPath(path, ink, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
        fun knob(at: Offset, on: Boolean) {
            val o = at.view()
            if (on) {
                val r = 6.5.dp.toPx()
                drawRect(ink, o - Offset(r, r), Size(r * 2, r * 2))
                drawRect(Color(0xFF292D37), o - Offset(r, r), Size(r * 2, r * 2), style = Stroke(1.5.dp.toPx()))
            } else {
                drawCircle(Color.White, 7.dp.toPx(), o)
                drawCircle(Color(0xFF9C7414), 7.dp.toPx(), o, style = Stroke(2.dp.toPx()))
            }
        }
        fun handles(k: Knot) {
            for (end in listOf(k.before, k.after)) if (end != k.at) drawLine(ink, k.at.view(), end.view(), 2.dp.toPx())
            for (end in listOf(k.before, k.after)) if (end != k.at) knob(end, false)
        }
        val pens = tool.reach == Reach.Own
        val now = shown ?: hand?.outline
        if (now != null && pens && !c.hidden) {
            both(now)
            if (tool != Tool.PathSelection) for (s in picked) now.getOrNull(s.line)?.knots?.getOrNull(s.knot)?.let { handles(it) }
            now.forEachIndexed { i, l -> l.knots.forEachIndexed { n, k -> knob(k.at, KnotAt(i, n) in picked) } }
        }
        if (draft.isNotEmpty()) {
            both(listOf(Contour(draft, closing)))
            handles(draft.last())
            draft.forEachIndexed { i, k -> knob(k.at, i == draft.lastIndex) }
        }
        if (trace.size > 1) both(listOf(Contour(trace.map { Knot(it) }, false)))
        box?.let { (a, b) ->
            if (tool == Tool.Line) both(listOf(Contour(listOf(Knot(a), Knot(b)), false)))
            else if (moved) both(if (tool == Tool.CustomShape) e.presetOutline(c.preset, a.to(b), c.even) else shapeIn(tool, a.to(b), c.corner, count, c.ratio))
        }
        val g = pulledBox?.let { listOf(it.topLeft, it.topRight, it.bottomRight, it.bottomLeft) } ?: grips()
        if (box == null) for (o in g) knob(o, false)
    }
}

/** A shape of the library as it will lie in [r]. */
fun Editor.presetOutline(name: String, r: Rect, keep: Boolean): Outline {
    val shape = shapes.firstNotNullOfOrNull { (_, all) -> all.firstOrNull { it.first == name }?.second } ?: return emptyList()
    val b = shape.box ?: return emptyList()
    val sx = r.width / b.width
    val sy = r.height / b.height
    val (x, y) = if (keep) min(sx, sy).let { it to it } else sx to sy
    val at = r.center - Offset(b.width * x, b.height * y) / 2f
    fun put(o: Offset) = at + Offset((o.x - b.left) * x, (o.y - b.top) * y)
    return shape.map { l -> l.copy(knots = l.knots.map { Knot(put(it.at), put(it.before), put(it.after), it.smooth) }) }
}
