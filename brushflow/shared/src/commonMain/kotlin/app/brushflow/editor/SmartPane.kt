package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.brushflow.engine.Layer
import app.brushflow.engine.paramsOf
import app.brushflow.icons.Lines
import app.brushflow.menu.MenuPages
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.ValueSlider
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

private val StackModes = listOf("none", "mean", "median", "maximum", "minimum", "range", "summation", "standardDeviation", "variance", "skewness", "kurtosis", "entropy")

/** The name the design has for a filter of the engine. */
internal fun filterName(id: String) = MenuPages.filter { it.menu == "Filter" }.flatMap { it.sections }.flatMap { it.items }.firstOrNull { it.id == id }?.name ?: app.brushflow.engine.words(id.substringAfterLast('.'))

@Composable
private fun commands(e: Editor, vararg all: Pair<String, String>) {
    val able = e.can()
    Acts(2, *all.map { (name, id) -> Act(name, able(id)) { e.menu(id) } }.toTypedArray())
}

@Composable
internal fun SmartSource(e: Editor) {
    val l = e.picture?.active
    val from = l?.smartSource
    Label(
        if (from == null) "Pick a layer and turn it into a smart object. Edits then never change the original."
        else listOf(from["fileName"]?.jsonPrimitive?.contentOrNull.orEmpty(), l.bounds.takeIf { it.size == 4 }?.let { "${it[2].roundToInt()} × ${it[3].roundToInt()}" }, if (from["kind"]?.jsonPrimitive?.contentOrNull == "linked") "linked" else null).filterNot { it.isNullOrEmpty() }.joinToString(" · ") + ". Edits here never change the original.",
        colour = LocalPalette.current.secondary, lines = 4,
    )
    Heading("Create")
    commands(
        e, "Convert to Smart Object" to "layer.smartObjects.convertToSmartObject", "New Smart Object via Copy" to "layer.smartObjects.newSmartObjectViaCopy",
        "Convert to Live Filters" to "filter.convertForSmartFilters", "Convert to Layers" to "layer.smartObjects.convertToLayers",
    )
    Heading("Contents")
    commands(
        e, "Edit Contents" to "layer.smartObjects.editContents", "Replace Contents" to "layer.smartObjects.replaceContents", "Export Contents" to "layer.smartObjects.exportContents", "Reset Transform" to "layer.smartObjects.resetTransform",
        "Relink to File" to "layer.smartObjects.relinkToFile", "Update Modified Content" to "layer.smartObjects.updateModifiedContent", "Update All Modified Content" to "layer.smartObjects.updateAllModifiedContent",
    )
}

@Composable
internal fun SmartWork(e: Editor) {
    Heading("Links")
    commands(
        e, "Embed Linked" to "layer.smartObjects.convertToEmbedded", "Embed All Linked" to "layer.smartObjects.embedAllLinked", "Convert to Linked" to "layer.smartObjects.convertToLinked",
        "Rasterise" to "layer.smartObjects.rasterize", "Package" to "file.package",
    )
    val l = e.picture?.active?.takeIf { it.smart } ?: return
    ChoicePicker("Stack Mode", l.stackMode ?: "none", StackModes, Modifier.fillMaxWidth()) { m -> e.command("layer.smartObjects.stackMode.$m") }
    LiveFilters(e, l)
}

/** The filters that a smart object carries, the last one on top. */
@Composable
private fun LiveFilters(e: Editor, l: Layer) {
    Heading("Live filters")
    if (l.smartFilters.isEmpty()) return Hollow("Any filter on this layer stays here and can be changed later.")
    var at by remember(l.id) { mutableStateOf(l.smartFilters.lastIndex) }
    if (at > l.smartFilters.lastIndex) at = l.smartFilters.lastIndex
    fun give(id: String, more: Pair<String, JsonPrimitive>? = null) = e.command("layer.smartFilter.$id", JsonObject(mapOf("layer" to JsonPrimitive(l.id), "index" to JsonPrimitive(at)) + listOfNotNull(more)))
    Close {
        for (i in l.smartFilters.indices.reversed()) {
            val f = l.smartFilters[i]
            PaneRow(filterName(f.command), "${f.blend} · ${(f.opacity * 100).roundToInt()}%", on = i == at, icon = Lines.SlidersHorizontal, end = {
                IconButton(if (f.visible) Lines.Eye else Lines.EyeOff, if (f.visible) "Hide filter" else "Show filter") { e.command("layer.smartFilter.setVisible") { put("layer", l.id); put("index", i); put("visible", !f.visible) } }
            }) { at = i }
        }
    }
    val f = l.smartFilters[at]
    Pairs(
        { m -> ChoicePicker("Blend mode", f.blend, BlendModes.flatten(), m, { it }) { give("blendingOptions", "blend" to JsonPrimitive(it)) } },
        { m -> NumberField("Opacity", f.opacity * 100, m, "%") { give("blendingOptions", "opacity" to JsonPrimitive(it.coerceIn(0f, 100f) / 100)) } },
    )
    Acts(
        2, Act("Change the filter", FilterTask.takes(f.command) && f.params != null) { e.start(LiveFilterTask(e, l, at)) }, Act("Remove the filter") { give("delete") },
        Act("Move up", at < l.smartFilters.lastIndex) { give("move", "to" to JsonPrimitive(at + 1)); at++ }, Act("Move down", at > 0) { give("move", "to" to JsonPrimitive(at - 1)); at-- },
    )
    Acts(2, Act(if (l.smartFiltersEnabled == false) "Enable Smart Filters" else "Disable Smart Filters") { e.command("layer.smartFilter.disableSmartFilters") }, Act("Clear Smart Filters") { e.menu("layer.smartFilter.clearSmartFilters") })
    commands(e, "Delete Filter Mask" to "layer.smartFilter.deleteFilterMask", "Disable Filter Mask" to "layer.smartFilter.disableFilterMask")
}

@Composable
internal fun RowScope.SmartBar(e: Editor) {
    val l = e.picture?.active
    Choice("Edit Contents", enabled = l?.smart == true, side = 13.dp) { e.menu("layer.smartObjects.editContents") }
    if (l != null) {
        var held by remember(l.id, l.opacity) { mutableStateOf(l.opacity * 100) }
        ValueSlider("Opacity", held, 0f..100f, Modifier.weight(1f), onDone = { e.props(l.id) { put("opacity", held / 100) } }) { held = it }
    }
    Choice("Replace Contents", enabled = l?.smart == true, side = 13.dp) { e.menu("layer.smartObjects.replaceContents") }
    Choice("Export Contents", enabled = l?.smart == true, side = 13.dp) { e.menu("layer.smartObjects.exportContents") }
}

/** Changes a filter that lies on a smart object. */
class LiveFilterTask(private val e: Editor, private val l: Layer, private val at: Int) : Task(filterName(l.smartFilters[at].command)) {
    private val all = paramsOf(e.describe(l.smartFilters[at].command)).filter { it.name != "seed" }
    private val form = FormState(l.smartFilters[at].params ?: JsonObject(emptyMap()))

    private fun put(last: Boolean) = e.live("layer.smartFilter.setParams", buildJsonObject { put("layer", l.id); put("index", at); put("params", JsonObject(form.values)) }, last)

    override fun finish() { if (form.values.isNotEmpty()) put(true) }
    override fun cancel() { e.dropLive() }

    @Composable
    override fun ColumnScope.Side(e: Editor) = ParamForm(all, form) { _, _ -> put(false) }

    @Composable
    override fun RowScope.Bar(e: Editor) = Row(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) { ParamForm(all.filterIsInstance<app.brushflow.engine.Param.Number>().take(3), form, Modifier.weight(1f)) { _, _ -> put(false) } }

    @Composable
    override fun ColumnScope.Under(e: Editor) = TaskButtons(e, this@LiveFilterTask)
}
