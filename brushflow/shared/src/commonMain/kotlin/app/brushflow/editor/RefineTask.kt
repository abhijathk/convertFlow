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
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.Swatch
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** Everything that shapes the edge of a selection. */
data class Refining(
    val radius: Float = 0f, val smart: Boolean = false, val smooth: Float = 0f, val feather: Float = 0f, val contrast: Float = 0f, val shift: Float = 0f,
    val clean: Boolean = false, val amount: Float = 100f, val output: String = "selection",
)

/** One stroke over the picture that changes what is selected, or where the edge is looked for. */
data class Touchup(val tool: Refiner, val line: List<Offset>, val size: Float, val hard: Boolean, val add: Boolean)

enum class Refiner(val label: String) { Quick("Quick Selection"), Edge("Refine Edge"), Brush("Brush"), Lasso("Lasso") }

/** Select and Mask: shows what is selected over the picture and makes its edge better. */
class RefineTask(e: Editor) : SteppedTask<Pair<Refining, List<Touchup>>>(e, "Select and Mask") {
    override val done get() = "Done"
    override var now by mutableStateOf((e.refining ?: Refining()) to emptyList<Touchup>())
    private var tool by mutableStateOf(Refiner.Quick)
    private var size by mutableStateOf(40f)
    private var hard by mutableStateOf(false)
    private var adds by mutableStateOf(true)
    private var view by mutableStateOf("red")
    private var strength by mutableStateOf(50f)
    private var edge by mutableStateOf(false)
    private var original by mutableStateOf(false)
    private var remember by mutableStateOf(e.refining != null)
    private val trace = mutableStateListOf<Offset>()

    init {
        e.run { e.engine.command("brushflow.sheer.begin") }
        look()
        if (now.first != Refining()) show()
    }

    private fun look() = e.command("brushflow.sheer") {
        if (view != "ants") put("how", if (view == "layers") "alone" else view)
        put("strength", if (view == "layers") 1f else strength / 100)
        if (edge) put("edge", now.first.radius.coerceAtLeast(1f))
        put("original", original)
    }

    private fun params(output: String): JsonObject = buildJsonObject {
        val (r, strokes) = now
        put("radius", r.radius)
        put("smartRadius", r.smart)
        put("smooth", r.smooth)
        put("feather", r.feather)
        put("contrast", r.contrast)
        put("shiftEdge", r.shift)
        put("output", output)
        if (output.startsWith("new")) {
            put("decontaminate", r.clean)
            put("amount", r.amount)
        }
        fun one(t: Touchup) = buildJsonObject {
            if (t.tool != Refiner.Edge) put("tool", t.tool.name.lowercase())
            put("points", JsonArray(t.line.map { it.json() }))
            put("mode", if (t.add) "add" else "subtract")
            if (t.tool != Refiner.Lasso) put("size", t.size)
            if (t.tool == Refiner.Brush) put("hardness", if (t.hard) 100 else 0)
        }
        put("refineStrokes", JsonArray(strokes.filter { it.tool == Refiner.Edge }.map(::one)))
        put("edits", JsonArray(strokes.filter { it.tool != Refiner.Edge }.map(::one)))
    }

    override fun show() = e.live("select.refineEdge", params("selection"))

    fun set(newStep: Boolean = false, change: Refining.() -> Refining) {
        if (newStep) step()
        now = now.first.change() to now.second
        show()
        if (edge) look()
    }

    private fun end() = e.command("brushflow.sheer.end")

    override fun finish() {
        e.refining = if (remember) now.first else null
        val how = now.first.output
        if (how == "selection") super.finish() else {
            super.cancel()
            e.command("select.refineEdge", params(how))
        }
        end()
    }

    override fun leave() = cancel()

    override fun cancel() {
        super.cancel()
        end()
    }

    // --- the finger ---

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        trace.clear()
        trace += e.view.toPicture(at)
        return true
    }

    override fun move(e: Editor, to: Offset) {
        val p = e.view.toPicture(to)
        if ((p - trace.last()).getDistance() * e.view.scale > 2) trace += p
    }

    override fun up(e: Editor) {
        val line = trace.toList()
        trace.clear()
        if (tool == Refiner.Lasso && line.size < 3) return
        step()
        now = now.first to now.second + Touchup(tool, line, size, hard, adds)
        show()
    }

    override fun DrawScope.over(e: Editor) {
        if (trace.isEmpty()) return
        val path = Path().apply { trace.forEachIndexed { i, p -> e.view.toScreen(p).let { if (i == 0) moveTo(it.x, it.y) else lineTo(it.x, it.y) } } }
        if (trace.size == 1) e.view.toScreen(trace[0]).let { path.lineTo(it.x + .1f, it.y) }
        val wide = if (tool == Refiner.Lasso) 2.dp.toPx() else this@RefineTask.size * e.view.scale
        drawPath(path, HandleYellow.copy(alpha = if (tool == Refiner.Lasso) 1f else .45f), style = Stroke(wide, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }

    // --- panel and bar ---

    @Composable
    private fun SizeSlider(m: Modifier) = ValueSlider("Size", size, Sizes, m, SIZE_CURVE, ::px) { size = it.roundToInt().coerceAtLeast(1).toFloat() }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        for (t in Refiner.entries) Choice(t.label, on = tool == t, side = 12.dp) { tool = t }
        if (tool != Refiner.Lasso) SizeSlider(Modifier.weight(1f))
        Choice(if (adds) "Add" else "Take away", side = 12.dp) { adds = !adds }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
            for (t in Refiner.entries) Choice(t.label, Modifier.weight(1f), on = tool == t, side = 4.dp) { tool = t }
            Choice(if (adds) "Add" else "Take away", Modifier.weight(1f), side = 4.dp) { adds = !adds }
        }
        if (tool != Refiner.Lasso) SizeSlider(Modifier.fillMaxWidth())
        TaskButtons(e, this@RefineTask)
    }

    @Composable
    private fun Percent(name: String, v: Float, from: Float = 0f, unit: String = "%", change: Refining.(Float) -> Refining) =
        ValueSlider(name, v, from..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}$unit".replace('-', '−') }) { x -> set { change(x.roundToInt().toFloat()) } }

    @Composable
    private fun Pixels(name: String, v: Float, most: Float, change: Refining.(Float) -> Refining) =
        ValueSlider(name, v, 0f..most, Modifier.fillMaxWidth(), 2f, { "${number(it).toString().removeSuffix(".0")} px" }) { x -> set { change(number(x)) } }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        val r = now.first
        Pairs(
            { ChoicePicker("View", view, Views.keys.toList(), it, { n -> Views.getValue(n) }) { n -> view = n; look() } },
            { ChoicePicker("Edge brush", if (hard) "hard" else "soft", listOf("soft", "hard"), it, { n -> if (n == "soft") "Soft airbrush" else "Hard round" }) { n -> hard = n == "hard" } },
        )
        if (view == "red" || view == "black" || view == "white") ValueSlider("Overlay strength", strength, 5f..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}%" }) { strength = it; look() }
        Toggle("Show Edge", edge) { edge = it; look() }
        Toggle("Show Original", original) { original = it; look() }
        Heading("Edge detection")
        Pixels("Radius", r.radius, 250f) { copy(radius = it) }
        Toggle("Smart Radius", r.smart) { on -> set(true) { copy(smart = on) } }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        val r = now.first
        Heading("Global refinements")
        Percent("Smooth", r.smooth, unit = "") { copy(smooth = it) }
        Pixels("Feather", r.feather, 250f) { copy(feather = it) }
        Percent("Contrast", r.contrast) { copy(contrast = it) }
        Percent("Shift Edge", r.shift, -100f) { copy(shift = it) }
        Heading("Output")
        val layers = r.output.startsWith("new")
        Toggle("Decontaminate Colours", r.clean && layers) { on -> set(true) { copy(clean = on, output = if (on && !layers) "newLayerWithMask" else output) } }
        if (r.clean && layers) Percent("Amount", r.amount) { copy(amount = it) }
        Pairs(
            { ChoicePicker("Output to", r.output, SelectionOutputs.keys.toList(), it, SelectionOutputs::getValue) { n -> set(true) { copy(output = n) } } },
            { ChoicePicker("Preset", Presets.entries.firstOrNull { p -> p.value == r.copy(clean = false, amount = 100f, output = "selection") }?.key ?: "Own", Presets.keys.toList(), it, { n -> n }) { n ->
                val p = Presets.getValue(n)
                set(true) { p.copy(clean = clean, amount = amount, output = output) }
            } },
        )
        Toggle("Remember settings", remember) { remember = it }
        Choice("Reset", Modifier.fillMaxWidth()) {
            step()
            now = Refining() to emptyList()
            show()
        }
    }

    private companion object {
        val Views = linkedMapOf("red" to "Red overlay", "ants" to "Outline only", "black" to "On black", "white" to "On white", "mask" to "Black and white", "layers" to "On the layers below")
        val Presets = linkedMapOf(
            "None" to Refining(), "Hair and fur" to Refining(radius = 12f, smart = true), "Soft edge" to Refining(radius = 1f, feather = 3f),
            "Clean cut" to Refining(smooth = 20f, contrast = 40f), "No fringe" to Refining(radius = 2f, contrast = 20f, shift = -20f),
        )
    }
}

/** What a finished selection can become. */
internal val SelectionOutputs = linkedMapOf(
    "selection" to "Selection", "layerMask" to "Layer mask", "newLayer" to "New layer", "newLayerWithMask" to "New layer with mask",
    "newDocument" to "New picture", "newDocumentWithMask" to "New picture with mask",
)

/** The panel while the quick mask is painted. */
@Composable
fun ColumnScope.QuickMaskPanel(e: Editor, links: EditorLinks) {
    Hollow("The coloured part is left out. Paint with any brush from the library, then tap Done to get a selection.")
    Heading("Brush")
    BrushList(e)
}

@Composable
fun ColumnScope.QuickMaskLook(e: Editor) {
    val m = e.told("channel.list")?.get("quickMask") as? JsonObject
    val colour = colourOf(m?.get("color"))
    fun options(change: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit) = e.command("channel.options") { put("channel", "quickMask"); change() }
    Heading("Mask colour")
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
        for (c in listOf(0xFFFF0000, 0xFFEE5F3B, 0xFF2C8A8C, 0xFF5B5BB5, 0xFFFFC53D).map(::Color)) Swatch(c, colour?.hex == c.hex, "Mask in ${c.hex}") { options { put("color", c.hex) } }
    }
    val now = (m?.number("opacity") ?: .5f) * 100
    var strength by androidx.compose.runtime.remember(now) { mutableStateOf(now) }
    ValueSlider("Overlay strength", strength, 0f..100f, Modifier.fillMaxWidth(), text = { "${it.roundToInt()}%" }, onDone = { options { put("opacity", strength.roundToInt()) } }) { strength = it }
    Acts(
        2, Act("Fill") { e.command("edit.fill") { put("color", "#000000") } }, Act("Clear") { e.command("edit.fill") { put("color", "#ffffff") } },
        Act("Inverse") { e.command("image.adjustments.invert") }, Act("Feather") { e.menu("filter.blur.gaussianBlur") },
    )
}
