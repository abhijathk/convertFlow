package app.brushflow.editor

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import app.brushflow.engine.Picture
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.add
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.pow
import kotlin.math.round
import kotlin.math.roundToInt

/** What the rulers count in. */
enum class RulerUnit(val label: String) { Px("px"), Mm("mm"), Cm("cm"), In("in"), Pt("pt"), Percent("%") }

/** What the user chose for the rulers of one picture. Everything is off until they turn it on. */
@Serializable
data class RulerChoice(
    val rulers: Boolean = false,
    val lines: Boolean = false,
    val snap: Boolean = false,
    val distances: Boolean = false,
    val shade: Boolean = true,
    val unit: RulerUnit = RulerUnit.Px,
    val lockAll: Boolean = false,
    /** Guides locked one by one, as `v:120.0` or `h:80.0`. */
    val locked: Set<String> = emptySet(),
    val guide: DrawGuide = DrawGuide(),
)

/** A guide line: [vertical] ones stand at an x, the others lie at a y, in picture pixels. */
data class GuideAt(val vertical: Boolean, val at: Double, val index: Int = -1, val colour: String? = null) {
    val key get() = (if (vertical) "v:" else "h:") + at
}

/** Something a guide catches on. */
class Catch(val at: Double, val label: String)

/** A guide on its way with the finger. [from] is the guide it was, null for a new one. */
data class GuideDrag(val vertical: Boolean, val at: Double, val from: GuideAt?, val caught: Catch?, val finger: Offset, val gone: Boolean)

/** The rulers along the top and left of the picture, and the guide lines. */
class Rulers(private val e: Editor) {
    var choice by mutableStateOf(RulerChoice())
        private set

    /** Called with every choice, so the app can keep it with the picture. */
    var keep: (RulerChoice) -> Unit = {}
    var buzz: () -> Unit = {}

    var drag by mutableStateOf<GuideDrag?>(null)

    /** The guide whose window is open. */
    var open by mutableStateOf<GuideAt?>(null)
    var cornerOpen by mutableStateOf(false)

    /** Guides of a layout that is only being tried. */
    var preview by mutableStateOf<List<GuideAt>>(emptyList())
    var tint by mutableStateOf<List<Rect>>(emptyList())

    /** The zero point under the finger, in the picture. */
    var zeroDrag by mutableStateOf<Offset?>(null)

    /** The next touch on the picture sets where counting starts. */
    var zeroAsked by mutableStateOf(false)

    val shown get() = !e.focus && (choice.rulers || e.habits.rulersOnZoom && e.view.scale > e.view.fitted(e.margin).scale * 1.05f)

    fun set(change: RulerChoice.() -> RulerChoice) {
        choice = choice.change()
        keep(choice)
    }

    fun load(c: RulerChoice) {
        choice = c
        drag = null
        open = null
        cornerOpen = false
        preview = emptyList()
        zeroAsked = false
        e.guide.mirror()
    }

    /** Rulers come with everything that makes them useful; guide lines may stay when they go. */
    fun toggle(on: Boolean = !choice.rulers) = set {
        if (on) copy(rulers = true, lines = true, snap = true, distances = true) else copy(rulers = false)
    }

    // --- the guides ---

    val guides: List<GuideAt>
        get() {
            val p = e.picture ?: return emptyList()
            return p.guides.vertical.mapIndexed { i, g -> GuideAt(true, g.at, i, g.colour) } + p.guides.horizontal.mapIndexed { i, g -> GuideAt(false, g.at, i, g.colour) }
        }

    fun locked(g: GuideAt) = choice.lockAll || g.key in choice.locked

    fun lock(g: GuideAt) = set { copy(locked = if (g.key in locked) locked - g.key else locked + g.key) }

    private fun kind(vertical: Boolean) = if (vertical) "vertical" else "horizontal"

    fun add(vertical: Boolean, at: Double) = e.command("view.newGuide") {
        put("orientation", kind(vertical))
        put("position", at)
    }

    /** Several guides as one step. */
    fun add(label: String, list: List<GuideAt>, colour: String? = null) = e.command("brushflow.addGuides") {
        put("label", label)
        putJsonArray("vertical") { list.filter { it.vertical }.forEach { add(it.at) } }
        putJsonArray("horizontal") { list.filter { !it.vertical }.forEach { add(it.at) } }
        colour?.let { put("color", it) }
    }

    fun move(g: GuideAt, to: Double) {
        if (g.at == to) return
        e.command("view.moveGuide") {
            put("orientation", kind(g.vertical))
            put("index", g.index)
            put("position", to)
        }
        if (g.key in choice.locked) set { copy(locked = locked - g.key + g.copy(at = to).key) }
        if (open?.key == g.key) open = g.copy(at = to)
    }

    fun recolour(g: GuideAt, hex: String) {
        e.command("view.editGuide") {
            put("orientation", kind(g.vertical))
            put("index", g.index)
            put("color", hex)
        }
        open = open?.copy(colour = hex)
    }

    fun delete(g: GuideAt) {
        e.command("view.deleteGuide") {
            put("orientation", kind(g.vertical))
            put("index", g.index)
        }
        if (g.key in choice.locked) set { copy(locked = locked - g.key) }
        if (open?.key == g.key) open = null
    }

    fun mirror(g: GuideAt) = add("Mirror Guide", listOf(g.copy(at = length(g.vertical) - g.at)), g.colour)

    fun copy(g: GuideAt, by: Double) = add("Copy Guide", listOf(g.copy(at = g.at + by)).filter { it.at in 0.0..length(g.vertical) }, g.colour)

    /** More guides, each [by] after the last, up to the edge. */
    fun repeat(g: GuideAt, by: Double) {
        val end = length(g.vertical)
        val all = generateSequence(g.at + by) { it + by }.takeWhile { abs(by) >= 1 && it in 0.0..end }.take(200).map { g.copy(at = it) }.toList()
        if (all.isEmpty()) e.say("There is no room for another guide at that distance.") else add("Repeat Guide", all, g.colour)
    }

    /** The guide or edge before and after a place. */
    fun around(vertical: Boolean, at: Double, except: GuideAt? = null): Pair<Double, Double> {
        val all = guides.filter { it.vertical == vertical && it.key != except?.key }.map { it.at } + listOf(0.0, length(vertical))
        return (all.filter { it < at - .01 }.maxOrNull() ?: at) to (all.filter { it > at + .01 }.minOrNull() ?: at)
    }

    fun selectBetween(g: GuideAt) {
        val (before, after) = around(g.vertical, g.at, g)
        val (a, b) = if (after > g.at) g.at to after else before to g.at
        val across = length(!g.vertical).roundToInt()
        e.command(Tool.RectangularMarquee.command) {
            put("x", if (g.vertical) a.roundToInt() else 0)
            put("y", if (g.vertical) 0 else a.roundToInt())
            put("width", if (g.vertical) (b - a).roundToInt().coerceAtLeast(1) else across)
            put("height", if (g.vertical) across else (b - a).roundToInt().coerceAtLeast(1))
            put("ellipse", false)
            put("mode", "replace")
        }
        open = null
    }

    fun zero(x: Double, y: Double) = if (x == 0.0 && y == 0.0) e.command("view.resetRulerOrigin") else e.command("view.setRulerOrigin") { put("x", x); put("y", y) }

    // --- lengths and texts ---

    fun length(vertical: Boolean): Double = e.picture?.let { if (vertical) it.width else it.height }?.toDouble() ?: 1.0

    /** Where counting starts, along x for [vertical] guides. */
    fun zeroOf(vertical: Boolean): Double = e.picture?.zero?.getOrNull(if (vertical) 0 else 1) ?: 0.0

    /** A place on a ruler as the ruler counts it. */
    fun placeText(vertical: Boolean, at: Double) =
        lengthText(at - zeroOf(vertical), choice.unit, e.picture?.resolution ?: 72.0, length(vertical))

    fun distanceText(vertical: Boolean, px: Double) = lengthText(px, choice.unit, e.picture?.resolution ?: 72.0, length(vertical))

    /** What the user typed as a place in picture pixels, or null when it can't be read. */
    fun place(vertical: Boolean, typed: String): Double? {
        val v = lengthOf(typed, choice.unit, e.picture?.resolution ?: 72.0, length(vertical)) ?: return null
        // A part of the picture counts from its edge. Everything else counts from the zero point, as the ruler shows it.
        return if (isPart(typed)) v else v + zeroOf(vertical)
    }

    fun distance(vertical: Boolean, typed: String): Double? = lengthOf(typed, choice.unit, e.picture?.resolution ?: 72.0, length(vertical))

    // --- on the screen ---

    /** Whether the top ruler shows x: always, but for a view turned on its side. */
    val upright get() = abs(e.view.turn).let { it < 45f || it > 135f }

    /** The ruler a guide has its tab on. */
    fun onTop(vertical: Boolean) = vertical == upright

    /** The place in the picture that a ruler shows at [s] screen pixels along it. */
    private fun read(top: Boolean, s: Float, strip: Float): Double {
        val p = e.view.toPicture(if (top) Offset(s, strip) else Offset(strip, s))
        return (if (top == upright) p.x else p.y).toDouble()
    }

    /** Along a ruler: picture place = first + second × screen pixels. Exact at every zoom and turn. */
    fun scaleOf(top: Boolean, strip: Float): Pair<Double, Double> {
        val a = read(top, 0f, strip)
        return a to (read(top, 1000f, strip) - a) / 1000
    }

    fun tabOf(g: GuideAt, strip: Float): Offset {
        val top = onTop(g.vertical)
        val (a, k) = scaleOf(top, strip)
        val s = ((g.at - a) / k).toFloat()
        return if (top) Offset(s, strip / 2) else Offset(strip / 2, s)
    }

    /** How far a screen place is from a guide's line. */
    fun distanceTo(g: GuideAt, p: Offset): Float {
        val at = e.view.toPicture(p)
        return (abs((if (g.vertical) at.x else at.y) - g.at) * e.view.scale).toFloat()
    }

    /** What a guide at some place may catch on, the most wanted first. */
    fun catches(vertical: Boolean, except: GuideAt?, strip: Float, dp: Float): List<Catch> {
        val p = e.picture ?: return emptyList()
        val end = length(vertical)
        fun span(b: List<Double>): Pair<Double, Double>? = if (b.size < 4 || b[2] <= 0 || b[3] <= 0) null else if (vertical) b[0] to b[0] + b[2] else b[1] to b[1] + b[3]
        return buildList {
            for (g in guides) if (g.vertical == vertical && g.key != except?.key) add(Catch(g.at, "Guide"))
            add(Catch(end / 2, "Centre"))
            add(Catch(0.0, "Edge"))
            add(Catch(end, "Edge"))
            fun layer(name: String, b: List<Double>) = span(b)?.let { (a, z) ->
                if (z - a >= end && a <= 0) return@let
                add(Catch(a, "$name edge"))
                add(Catch(z, "$name edge"))
                add(Catch((a + z) / 2, "$name centre"))
            }
            p.active?.let { layer("Layer", it.bounds) }
            for (l in p.layers) if (l.id != p.activeLayer && l.visible && l.kind != "Group") layer(l.name, l.bounds)
            add(Catch(end / 3, "Third"))
            add(Catch(end * 2 / 3, "Third"))
        }
    }

    /** The nearest mark of the ruler, the last thing a guide catches on. */
    fun markNear(vertical: Boolean, at: Double, strip: Float, dp: Float): Catch {
        val unit = perUnit(choice.unit, e.picture?.resolution ?: 72.0, length(vertical))
        val (_, k) = scaleOf(onTop(vertical), strip)
        val (step, parts) = steps(choice.unit, unit / abs(k) / dp)
        val small = step / parts * unit
        val zero = zeroOf(vertical)
        return Catch(zero + round((at - zero) / small) * small, "")
    }

    /** Where a guide at [at] goes: to what it has caught until it is 12 away, or to the first thing within 8. */
    fun caught(vertical: Boolean, at: Double, now: Catch?, except: GuideAt?, strip: Float, dp: Float): Catch? {
        if (!choice.snap) return null
        fun far(c: Catch) = abs(c.at - at) * e.view.scale / dp
        // Marks lie close together, so they never hold a guide that comes near something better.
        val best = catches(vertical, except, strip, dp).withIndex().filter { far(it.value) <= 8 }.minByOrNull { (i, c) -> rank(c) * 1000 + i * 1e-3 + far(c) * 1e-1 }?.value
        if (now != null && now.label.isNotEmpty() && far(now) <= 12 && (best == null || rank(best) >= rank(now))) return now
        if (best != null) return best
        val mark = markNear(vertical, at, strip, dp)
        return if (far(mark) <= 3) mark else null
    }

    private fun rank(c: Catch) = when {
        c.label == "Guide" -> 0
        c.label == "Centre" -> 1
        c.label == "Edge" -> 2
        c.label.startsWith("Layer ") -> 3
        c.label == "Third" -> 5
        else -> 4
    }

    /** Places a guide where the finger left it. */
    fun drop() {
        val d = drag ?: return
        drag = null
        val from = d.from
        when {
            from == null -> if (!d.gone) add(d.vertical, d.at)
            d.gone -> delete(from)
            else -> move(from, d.at)
        }
    }

    /** What the rulers shade: the selection, or the layer in hand unless it fills the picture. */
    fun marked(p: Picture): Rect? {
        val b = p.selectionBounds?.takeIf { p.hasSelection } ?: p.active?.bounds ?: return null
        if (b.size < 4 || b[2] <= 0 || b[3] <= 0) return null
        val r = Rect(b[0].toFloat(), b[1].toFloat(), (b[0] + b[2]).toFloat(), (b[1] + b[3]).toFloat())
        return r.takeIf { it.left > 0 || it.top > 0 || it.right < p.width || it.bottom < p.height }
    }
}

// --- units ---

/** Picture pixels in one unit. A percentage is of [whole]. */
fun perUnit(u: RulerUnit, resolution: Double, whole: Double): Double = when (u) {
    RulerUnit.Px -> 1.0
    RulerUnit.Mm -> resolution / 25.4
    RulerUnit.Cm -> resolution / 2.54
    RulerUnit.In -> resolution
    RulerUnit.Pt -> resolution / 72
    RulerUnit.Percent -> whole / 100
}.coerceAtLeast(1e-6)

/** A number with at most [digits] decimals and no empty ones. */
fun short(v: Double, digits: Int): String {
    val f = 10.0.pow(digits)
    val r = round(v * f) / f
    return if (r == floor(r)) r.toLong().toString() else r.toString().trimEnd('0')
}

fun lengthText(px: Double, u: RulerUnit, resolution: Double, whole: Double): String {
    val n = short(px / perUnit(u, resolution, whole), if (u == RulerUnit.Px || u == RulerUnit.Pt) 1 else 2)
    return if (u == RulerUnit.Percent) "$n%" else "$n ${u.label}"
}

/** The step between two numbers of a ruler and the parts it is cut in, with [dp] screen dp to a unit: 40 dp or more. */
fun steps(u: RulerUnit, dp: Double): Pair<Double, Int> {
    val least = 40 / dp
    if (u == RulerUnit.Pt && dp <= 320) {
        val ladder = listOf(1, 2, 3, 6, 12, 24, 36, 72).map { it.toDouble() } + (0..8).flatMap { n -> listOf(144.0, 288.0, 720.0).map { it * 10.0.pow(n) } }
        val s = ladder.firstOrNull { it >= least } ?: 1.0
        return s to if (s >= 6) 6 else if (s == 1.0) 1 else s.toInt()
    }
    // Pixels are never cut. Other units are once one of them is wide enough.
    if (least <= 1 && (u == RulerUnit.Px || dp <= 320)) return 1.0 to if (u == RulerUnit.Px) 1 else 10
    val n = floor(log10(least)).toInt()
    for (e in n..n + 1) for (m in listOf(1.0, 2.0, 5.0)) {
        val s = m * 10.0.pow(e)
        if (s >= least * (1 - 1e-9)) return s to if (u == RulerUnit.Px && s < 10) s.toInt().coerceAtLeast(1) else 10
    }
    return 1.0 to 10
}

/** A plain fraction such as 1/3, which means that part of the picture. */
private fun isPart(typed: String): Boolean {
    val t = typed.trim()
    if (t.endsWith("%")) return true
    val m = Regex("""^(\d+(?:[.,]\d+)?)\s*/\s*(\d+(?:[.,]\d+)?)$""").find(t) ?: return false
    val (a, b) = m.destructured.toList().map { it.replace(',', '.').toDouble() }
    return b > 0 && a < b
}

/**
 * Reads "3000", "20 mm", "50%", "1/3", "6000/4" or "100% - 5 mm" as picture pixels. A number without a unit is in
 * [unit], or in the unit it is added to. Null when it can't be read.
 */
fun lengthOf(typed: String, unit: RulerUnit, resolution: Double, whole: Double): Double? {
    class Value(val v: Double, val unit: Double?)

    if (isPart(typed) && '/' in typed) {
        val (a, b) = typed.split('/').map { it.trim().replace(',', '.').toDouble() }
        return whole * a / b
    }
    val tokens = Regex("""\d+(?:[.,]\d+)?|[.,]\d+|[a-zA-Z]+|%|"|[-+*/()×÷−]""").findAll(typed).map { it.value }.toList()
    if (tokens.isEmpty() || tokens.sumOf { it.length } != typed.count { !it.isWhitespace() }) return null
    var i = 0
    fun unitOf(t: String): Double? = when (t.lowercase()) {
        "px", "pixel", "pixels" -> 1.0
        "mm" -> perUnit(RulerUnit.Mm, resolution, whole)
        "cm" -> perUnit(RulerUnit.Cm, resolution, whole)
        "in", "inch", "inches", "\"" -> perUnit(RulerUnit.In, resolution, whole)
        "pt" -> perUnit(RulerUnit.Pt, resolution, whole)
        "pc" -> perUnit(RulerUnit.Pt, resolution, whole) * 12
        "%" -> perUnit(RulerUnit.Percent, resolution, whole)
        else -> null
    }
    fun sum(depth: Int): Value? {
        fun one(): Value? {
            val t = tokens.getOrNull(i++) ?: return null
            if (t == "-" || t == "−") return one()?.let { Value(-it.v, it.unit) }
            if (t == "(") return if (depth > 8) null else sum(depth + 1)?.takeIf { tokens.getOrNull(i++) == ")" }
            val n = t.replace(',', '.').toDoubleOrNull() ?: return null
            val u = tokens.getOrNull(i)?.let(::unitOf)
            if (u != null) i++
            return Value(n, u)
        }
        fun product(): Value? {
            var a = one() ?: return null
            while (tokens.getOrNull(i) in listOf("*", "/", "×", "÷")) {
                val times = tokens[i++] in listOf("*", "×")
                val b = one() ?: return null
                if (b.unit != null && (a.unit != null || !times) || !times && b.v == 0.0) return null
                a = Value(if (times) a.v * b.v else a.v / b.v, a.unit ?: b.unit)
            }
            return a
        }
        var a = product() ?: return null
        while (tokens.getOrNull(i) in listOf("+", "-", "−")) {
            val plus = tokens[i++] == "+"
            val b = product() ?: return null
            val u = a.unit ?: b.unit
            val add = if (u != null && b.unit != null) b.v * b.unit / u else b.v
            a = Value(if (plus) a.v + add else a.v - add, u)
        }
        return a
    }
    val r = sum(0)?.takeIf { i == tokens.size } ?: return null
    return (r.v * (r.unit ?: perUnit(unit, resolution, whole))).takeIf { it.isFinite() }
}
