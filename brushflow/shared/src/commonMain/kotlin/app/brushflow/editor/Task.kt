package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.dp
import app.brushflow.engine.Param
import app.brushflow.engine.paramsOf
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Strong
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Work with its own panel and bottom bar that ends with Cancel or Apply: a filter, an export, a crop. It may draw over
 * the picture and take the finger.
 */
abstract class Task(private val name: String) {
    open val title get() = name
    open val done get() = "Apply"
    open val no get() = "Cancel"
    abstract fun finish()

    /** False when the bottom bar has its own button to end with, so the panel shows none. */
    open val buttons get() = true

    /** True when [Left] takes the place of the tool bar on a tablet lying down. */
    open val hasLeft get() = false

    @Composable
    open fun ColumnScope.Left(e: Editor) {}

    /** Another tool was picked. */
    open fun leave() = cancel()
    open fun cancel() {}

    @Composable
    abstract fun ColumnScope.Side(e: Editor)

    @Composable
    abstract fun RowScope.Bar(e: Editor)

    /** The second column of the panel on an upright tablet. */
    @Composable
    open fun ColumnScope.More(e: Editor) {}

    /** What stands below both columns on an upright tablet, its buttons included. */
    @Composable
    abstract fun ColumnScope.Under(e: Editor)

    /** Takes back a step the picture doesn't know of yet. False leaves undo to the picture. */
    open fun undo() = false
    open val canUndo get() = false

    open fun DrawScope.over(e: Editor) {}

    /** A finger on the picture, in screen pixels. False leaves it to the view. */
    open fun down(e: Editor, at: Offset, reach: Float) = false
    open fun move(e: Editor, to: Offset) {}
    open fun up(e: Editor) {}
}

@Composable
fun ColumnScope.TaskPanel(e: Editor, t: Task) {
    if (t.title.isNotEmpty()) Box(Modifier.height(36.dp).padding(start = 4.dp), Alignment.CenterStart) { Label(t.title, size = 18, weight = Strong) }
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(13.dp)) {
        with(t) { Side(e); More(e) }
    }
    if (t.buttons) TaskButtons(e, t)
}

@Composable
fun WideTaskPanel(e: Editor, t: Task) = Column(verticalArrangement = Arrangement.spacedBy(13.dp)) {
    Row(Modifier.weight(1f, false), Arrangement.spacedBy(18.dp)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(if (t.hasLeft) 2.dp else 11.dp)) { with(t) { if (hasLeft) Left(e) else Side(e) } }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(11.dp)) {
            with(t) {
                if (hasLeft) Side(e)
                More(e)
            }
        }
    }
}

@Composable
fun TaskButtons(e: Editor, t: Task) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
    Choice(t.no, Modifier.weight(1f)) { e.cancelTask() }
    Choice(t.done, Modifier.weight(1f), on = true) { e.finishTask() }
}

/** The settings of any engine command, shown live on the picture. */
class CommandTask(private val e: Editor, title: String, private val id: String, private val all: List<Param>, private val filter: Boolean) : Task(title) {
    private val state = FormState()
    private var shown = false
    private var paint by mutableStateOf(false)

    private fun params(values: Map<String, JsonElement> = state.values) = JsonObject(values)

    init {
        // Something to see at once, with the engine's own settings.
        if (filter) show(false)
    }

    private fun show(last: Boolean) {
        shown = true
        e.live(id, params(), last)
    }

    private fun changed() {
        if (filter) show(false)
    }

    override fun finish() {
        if (!paint) {
            if (shown) e.keepLive() else e.command(id, params())
            return
        }
        e.dropLive()
        e.command("layer.duplicate")
        e.command(id, params())
        e.command("layer.layerMask.hideAll")
        e.pick(Tool.Brush)
        e.say("Paint where you want it")
    }

    override fun cancel() {
        if (shown) e.dropLive()
    }

    private val quick = all.filterIsInstance<Param.Number>().take(3)

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        if (all.isEmpty()) Label("Nothing to set here.", colour = LocalPalette.current.secondary)
        ParamForm(all, state) { _, _ -> changed() }
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        ParamForm(quick, state, Modifier.weight(1f)) { _, _ -> changed() }
        if (filter) Choice("Paint it on", on = paint, side = 13.dp) { paint = !paint }
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        if (filter) Choice("Paint it on", Modifier.weight(1f), on = paint) { paint = !paint }
        Choice("Cancel", Modifier.weight(1f)) { e.cancelTask() }
        Choice("Apply", Modifier.weight(1f), on = true) { e.finishTask() }
    }

    companion object {
        /** Commands whose result shows on the picture, so their settings can be tried out on it. */
        private val live = listOf("filter.", "image.adjustments.", "layer.layerStyle.", "layer.newFilterLayer.", "select.modify.")

        fun of(e: Editor, title: String, id: String): CommandTask? {
            val all = paramsOf(e.describe(id)).filter { it.name !in hidden }
            return if (all.isEmpty()) null else CommandTask(e, title, id, all, live.any(id::startsWith))
        }

        private val hidden = setOf("layer", "document", "name", "path", "dir")
    }
}

/** Commands of the menu as buttons in a panel. */
@Composable
fun Commands(e: Editor, vararg all: Pair<String, String>) = Grid(all.toList(), 2) { (name, id), m -> Choice(name, m) { e.leaveTask(); e.menu(id) } }

/** One setting of a command that takes nothing else. */
fun one(name: String, value: String) = buildJsonObject { put(name, value) }
