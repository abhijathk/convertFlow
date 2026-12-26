package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.engine.EngineJson
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import app.brushflow.icons.Lines
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlin.math.abs
import kotlin.math.roundToInt

/** Straight lines over the picture to compare with. */
private fun DrawScope.squares(e: Editor) {
    val s = e.view.picture
    val cell = maxOf(s.width, s.height) / 12
    fun line(a: Offset, b: Offset) = drawLine(Color(0x99FFFFFF), e.view.toScreen(a), e.view.toScreen(b), 1.dp.toPx())
    var x = cell
    while (x < s.width) { line(Offset(x, 0f), Offset(x, s.height)); x += cell }
    var y = cell
    while (y < s.height) { line(Offset(0f, y), Offset(s.width, y)); y += cell }
}

/** Takes out what a lens does to a photo: bent lines, dark corners, colour edges, a tilted view. */
class LensTask(e: Editor) : LiveTask(e, "Lens Fix", "filter.lensCorrection") {
    private var profile by mutableStateOf("none")
    private var file by mutableStateOf<String?>(null)
    private var grid by mutableStateOf(true)
    private val knobs: Knobs = Knobs("lens", JsonObject(listOf("correctDistortion", "correctVignette", "correctCA").associateWith { JsonPrimitive(true) })) { _, _ -> show() }

    /** The line that is being drawn along something that should be level or upright. */
    private var line by mutableStateOf<Pair<Offset, Offset>?>(null)

    override fun params() = JsonObject(knobs.own + if (file != null) mapOf("profileXml" to JsonPrimitive(file)) else mapOf("profile" to JsonPrimitive(profile)))
    override fun show() = if (knobs.own.isEmpty() && profile == "none" && file == null) e.dropLive().let {} else super.show()
    override fun finish() = if (knobs.own.isEmpty() && profile == "none" && file == null) Unit else super.finish()

    override fun down(e: Editor, at: Offset, reach: Float) = true.also { e.view.toPicture(at).let { p -> line = p to p } }
    override fun move(e: Editor, to: Offset) { line = line?.copy(second = e.view.toPicture(to)) }
    override fun up(e: Editor) {
        val (a, b) = line ?: return
        line = null
        if ((b - a).getDistance() * e.view.scale < 40) return
        // Level or upright, whichever is nearer.
        val turn = angleOf(a, b).let { v -> v - (v / 90).roundToInt() * 90 }
        knobs.set("angle" to JsonPrimitive(((knobs.now.number("angle") + turn) * 10).roundToInt() / 10f))
    }

    override fun DrawScope.over(e: Editor) {
        if (grid) squares(e)
        line?.let { (a, b) ->
            drawLine(HandleYellow, e.view.toScreen(a), e.view.toScreen(b), 2.dp.toPx())
            knob(e.view.toScreen(a), size = 5.5f)
            knob(e.view.toScreen(b), size = 5.5f)
        }
    }

    @Composable
    private fun Side(name: String, key: String) = knobs.Number(name, key, 100f)

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Pairs(
            { m -> ChoicePicker("Profile", if (file != null) "own" else profile, listOf("none", "auto", "generic", "own"), m, { if (it == "own") "From a file" else words(it) }) { p ->
                if (p == "own") e.readText { file = it; show() } else { file = null; profile = p; show() }
            } },
            { m -> NumberField("Focal length", knobs.now.number("focalLength"), m, "mm") { knobs.set("focalLength" to JsonPrimitive(it.coerceIn(0f, 2000f))) } },
        )
        for ((n, k) in listOf("Distortion" to "distortion", "Red / cyan" to "redCyan", "Blue / yellow" to "blueYellow", "Vignette" to "vignetteAmount", "Vertical" to "vertical", "Horizontal" to "horizontal")) Side(n, k)
        knobs.Number("Scale", "scale", 150f, 50f, text = { "${it.roundToInt()}%" }, start = 100f)
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Heading("Correct")
        fun flag(k: String): (Boolean) -> Unit = { knobs.set(k to JsonPrimitive(it)) }
        Toggle("Distortion", knobs.now.on("correctDistortion"), onChange = flag("correctDistortion"))
        Toggle("Vignette", knobs.now.on("correctVignette"), onChange = flag("correctVignette"))
        Toggle("Colour fringe", knobs.now.on("correctCA"), onChange = flag("correctCA"))
        Toggle("Auto Scale", knobs.now.on("autoScale"), onChange = flag("autoScale"))
        knobs.Number("Vignette middle", "vignetteMidpoint", 100f, 0f, start = 50f)
        ChoicePicker("Empty edges", knobs.now.word("edge").ifEmpty { "transparency" }, listOf("transparency", "edgeExtension", "black", "white"), Modifier.fillMaxWidth()) { knobs.set("edge" to JsonPrimitive(it)) }
        Toggle("Show grid", grid) { grid = it }
        Toggle("Preview", preview) { preview = it; show() }
        Hollow("Draw a line on the picture along something that should be level or upright.")
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Lens Fix", on = true, side = 13.dp) {}
        Choice("Wide Angle", side = 13.dp) { e.start(WideTask(e)) }
        Choice("Grid", on = grid, side = 13.dp) { grid = !grid }
        ValueSlider("Angle", knobs.now.number("angle"), -45f..45f, Modifier.weight(1f), text = { "${fixed(it, 1).removeSuffix(".0")}°" }, onDone = knobs::done) { knobs.set("angle" to JsonPrimitive((it * 10).roundToInt() / 10f), last = false) }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { Bar(e) }
        TaskButtons(e, this@LensTask)
    }
}

/** Makes lines straight that a wide lens has bent: draw along each of them. */
class WideTask(e: Editor) : LiveTask(e, "Wide Angle Fix", "filter.adaptiveWideAngle") {
    private enum class Work { Line, Polygon, Move }

    /** A bent line, by its ends in the photo. */
    data class Bent(val a: Offset, val b: Offset, val way: String, val visible: Boolean = true)

    private var lines by mutableStateOf<List<Bent>>(emptyList())
    private var picked by mutableStateOf(-1)
    private var work by mutableStateOf(Work.Line)
    private var model by mutableStateOf("auto")
    private var scale by mutableStateOf(100f)
    private var focal by mutableStateOf(0f)
    private var crop by mutableStateOf(1f)
    private var grid by mutableStateOf(false)
    private var shown by mutableStateOf(true)
    private var draft by mutableStateOf<List<Offset>>(emptyList())
    private var end = -1

    override fun params() = buildJsonObject {
        put("model", model)
        put("focalLength", focal)
        put("cropFactor", crop)
        put("scale", scale)
        put("constraints", JsonArray(lines.filter { it.visible }.map { l -> buildJsonObject { put("a", l.a.json()); put("b", l.b.json()); put("orientation", l.way) } }))
    }

    private val idle get() = lines.none { it.visible } && model == "auto" && scale == 100f && focal == 0f
    override fun show() = if (idle) e.dropLive().let {} else super.show()
    override fun finish() = if (idle) Unit else super.finish()

    /** Nearly level lines become level, nearly upright ones upright. */
    private fun wayOf(a: Offset, b: Offset): String {
        val v = abs(angleOf(a, b)) % 180
        return if (v < 12 || v > 168) "horizontal" else if (abs(v - 90) < 12) "vertical" else "free"
    }

    private fun add(a: Offset, b: Offset) {
        lines = lines + Bent(a, b, wayOf(a, b))
        picked = lines.lastIndex
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        val p = e.view.toPicture(at)
        // An end within reach is moved whatever the finger was going to do.
        val near = lines.flatMapIndexed { i, l -> listOf(Triple(i, 0, l.a), Triple(i, 1, l.b)) }.minByOrNull { (e.view.toScreen(it.third) - at).getDistance() }
            ?.takeIf { shown && (e.view.toScreen(it.third) - at).getDistance() < reach }
        end = -1
        if (near != null && work != Work.Polygon) { picked = near.first; end = near.second } else if (work != Work.Move) draft = if (work == Work.Polygon) draft + p else listOf(p, p)
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        if (end >= 0) lines = lines.mapIndexed { i, l -> if (i == picked) (if (end == 0) l.copy(a = p) else l.copy(b = p)) else l } else if (draft.isNotEmpty()) draft = draft.dropLast(1) + p
    }

    override fun up(e: Editor) {
        if (end >= 0) show() else if (work == Work.Line && draft.size == 2) {
            if ((draft[1] - draft[0]).getDistance() * e.view.scale > 30) { add(draft[0], draft[1]); show() }
            draft = emptyList()
        } else if (work == Work.Polygon && draft.size > 3 && (e.view.toScreen(draft[0]) - e.view.toScreen(draft.last())).getDistance() < 60) {
            val all = draft.dropLast(1)
            all.indices.forEach { add(all[it], all[(it + 1) % all.size]) }
            draft = emptyList()
            show()
        }
        end = -1
    }

    override fun DrawScope.over(e: Editor) {
        if (grid) squares(e)
        fun line(a: Offset, b: Offset, c: Color) = drawLine(c, e.view.toScreen(a), e.view.toScreen(b), 3.dp.toPx())
        if (shown) lines.forEachIndexed { i, l ->
            if (!l.visible) return@forEachIndexed
            line(l.a, l.b, when (l.way) { "horizontal" -> Color(0xFF2DB5A3); "vertical" -> HandleYellow; else -> Color(0xFF4DA3E8) })
            for (p in listOf(l.a, l.b)) knob(e.view.toScreen(p), i == picked)
        }
        draft.zipWithNext { a, b -> line(a, b, Color.White) }
        if (work == Work.Polygon) for (p in draft) knob(e.view.toScreen(p))
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        Pairs(
            { m -> ChoicePicker("Correction", model, listOf("auto", "fisheye", "perspective", "fullSpherical"), m) { model = it; show() } },
            { m -> NumberField("Scale", scale, m, "%") { scale = it.coerceIn(50f, 150f); show() } },
            { m -> NumberField("Focal length", focal, m, "mm") { focal = it.coerceIn(0f, 200f); show() } },
            { m -> NumberField("Crop factor", crop, m) { crop = it.coerceIn(.1f, 10f); show() } },
        )
        Toggle("As shot", focal == 0f && crop == 1f) { if (it) { focal = 0f; crop = 1f } else focal = 16f; show() }
        val p = LocalPalette.current
        Label(if (work == Work.Polygon) "Tap the corners of a frame, then its first corner again." else "Draw along a line that should be straight.", colour = p.secondary, lines = 3)
        if (lines.isEmpty()) return
        Heading("Lines")
        Close {
            lines.forEachIndexed { i, l ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (i == picked) p.selectedRow else p.panel).tap("Line ${i + 1}") { picked = i }.padding(start = 10.dp, top = 5.dp, bottom = 5.dp),
                    Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(44.dp, 38.dp).clip(RoundedCornerShape(10.dp)).background(p.control), Alignment.Center) { Label(when (l.way) { "horizontal" -> "—"; "vertical" -> "|"; else -> "/" }) }
                    Column(Modifier.weight(1f)) {
                        Label("Line ${i + 1}", weight = FontWeight.SemiBold)
                        Label(if (l.way == "free") "Any angle" else words(l.way), size = 13, colour = p.secondary)
                    }
                    IconButton(if (l.visible) Lines.Eye else Lines.EyeOff, if (l.visible) "Leave out line ${i + 1}" else "Use line ${i + 1}") { lines = lines.mapIndexed { n, x -> if (n == i) x.copy(visible = !x.visible) else x }; show() }
                }
            }
        }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        val l = lines.getOrNull(picked)
        fun way(w: String) { lines = lines.mapIndexed { n, x -> if (n == picked) x.copy(way = w) else x }; show() }
        if (l != null) Acts(2, Act("Level", on = l.way == "horizontal") { way("horizontal") }, Act("Upright", on = l.way == "vertical") { way("vertical") })
        Acts(
            2, Act("Fix at any angle", l != null, l?.way == "free") { way("free") }, Act("Delete line", l != null) { lines = lines.filterIndexed { n, _ -> n != picked }; picked = lines.lastIndex; show() },
            Act("Load constraints") {
                e.readText { t ->
                    val all = runCatching { EngineJson.parseToJsonElement(t).jsonArray.map { it.jsonObject }.map { Bent(it.getValue("a").offset(), it.getValue("b").offset(), it.word("orientation")) } }.getOrNull()
                    if (all == null) e.say("This file holds no lines") else { lines = all; picked = 0; show() }
                }
            },
            Act("Save constraints", lines.isNotEmpty()) { e.writeText("Lines.json", params().getValue("constraints").toString()) },
        )
        Toggle("Preview", preview) { preview = it; show() }
        Toggle("Show lines", shown) { shown = it }
        Toggle("Show mesh", grid) { grid = it }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Choice("Lens Fix", side = 13.dp) { e.start(LensTask(e)) }
        Choice("Wide Angle", on = true, side = 13.dp) {}
        Choice("Grid", on = grid, side = 13.dp) { grid = !grid }
        for (w in Work.entries) Choice(w.name, on = work == w, side = 13.dp) { work = w; draft = emptyList() }
        Choice("Hand", side = 13.dp) { e.say("Move the picture with two fingers") }
        Choice("Zoom", side = 13.dp) { e.fit() }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) { Bar(e) }
        TaskButtons(e, this@WideTask)
    }
}
