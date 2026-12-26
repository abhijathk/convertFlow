package app.brushflow.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.brushflow.engine.words
import app.brushflow.icons.Icon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

// --- history ---

/** The engine's own names in this app's spelling. */
internal fun ours(s: String) = s.replace("Color", "Colour").replace("Gray", "Grey").replace("Center", "Centre")

/** A sign for a step, by the words the engine calls it with. */
private fun signOf(step: String): Icon = step.lowercase().let { s ->
    listOf(
        listOf("open", "new document") to Lines.FolderOpen, listOf("eraser", "delete", "clear") to Lines.Eraser, listOf("brush", "pencil", "smudge", "stroke") to Lines.Paintbrush,
        listOf("bucket", "fill", "gradient") to Lines.PaintBucket, listOf("type", "text") to Lines.Type, listOf("hide", "visibility") to Lines.EyeOff, listOf("show") to Lines.Eye,
        listOf("crop", "canvas", "image size") to Lines.Crop, listOf("shape", "path", "anchor") to Lines.Hexagon, listOf("select", "lasso", "marquee", "wand") to Lines.Lasso,
        listOf("move", "transform", "rotate", "warp") to Lines.RotateCw, listOf("new layer") to Lines.Plus, listOf("brightness", "curves", "levels", "hue", "adjust", "exposure", "vibrance", "invert") to Lines.Sun,
        listOf("duplicate", "copy", "paste") to Lines.Copy, listOf("merge", "flatten", "group", "layer") to Lines.Layers3,
    ).firstOrNull { (words, _) -> words.any { it in s } }?.second ?: if (s == "new") Lines.FolderOpen else Lines.WandSparkles
}

@Composable
internal fun HistoryRows(e: Editor) {
    val rows = e.picture?.historySelection?.rows.orEmpty()
    val now = rows.indexOfFirst { it.current }
    Close {
        rows.forEachIndexed { i, s -> PaneRow(ours(s.label), on = i == now, icon = signOf(s.label), faint = i > now) { e.command("history.selectState") { put("state", i) } } }
    }
}

@Composable
internal fun HistoryWork(e: Editor) {
    val p = e.picture ?: return
    Acts(3, Act("Undo", p.canUndo) { e.undo() }, Act("Redo", p.canRedo) { e.redo() }, Act("Fade", p.canUndo) { e.menu("edit.fade") })
    Acts(2,
        Act("New snapshot") { snapshot(e) }, Act("New from state") { fromState(e) },
        Act("Toggle Last State", p.canUndo || p.canRedo) { e.command("edit.toggleLastState") }, Act("Purge") { e.command("edit.purge.all", { withContext(Dispatchers.Main) { e.snapshots.clear(); e.say("Earlier steps are gone") } }) },
    )
    if (e.snapshots.isNotEmpty()) {
        Heading("Snapshots")
        var naming by remember { mutableStateOf<Long?>(null) }
        Close {
            for ((id, name) in e.snapshots.toList()) PaneRow(name, icon = Lines.Camera, onLong = { naming = id }, end = {
                IconButton(Lines.X, "Remove $name") { e.command("history.deleteSnapshot", { withContext(Dispatchers.Main) { e.snapshots.remove(id) } }) { put("snapshot", id) } }
            }) { e.command("history.selectSnapshot") { put("snapshot", id) } }
        }
        naming?.let { id ->
            NameWindow("Rename snapshot", "", e.snapshots[id].orEmpty(), { naming = null }) { name -> e.command("history.renameSnapshot", { withContext(Dispatchers.Main) { e.snapshots[id] = name } }) { put("snapshot", id); put("name", name) } }
        }
    }
    val options = e.told("history.options")
    Heading("Time-lapse")
    Toggle("Record time-lapse", e.links?.records?.invoke() == true) { e.links?.record?.invoke(it) }
    Acts(2, Act("Replay", new = true) { e.links?.replay?.invoke() }, Act("Save video", new = true) { e.links?.saveReplay?.invoke() })
    Toggle("Keep steps after going back", options?.on("allowNonLinearHistory") == true) { on -> e.command("history.options") { put("allowNonLinearHistory", on) } }
}

private fun snapshot(e: Editor) = e.command("history.newSnapshot", { r -> withContext(Dispatchers.Main) { r.jsonObject.let { e.snapshots[it.word("snapshot").toLong()] = it.word("name"); e.say("${it.word("name")} is in History") } } })

/** The picture at this step goes to the gallery as a picture of its own. */
private fun fromState(e: Editor) = e.branch()

@Composable
internal fun RowScope.HistoryBar(e: Editor) {
    Choice("New snapshot", side = 12.dp) { snapshot(e) }
    Choice("New from state", side = 12.dp) { fromState(e) }
    val rows = e.picture?.historySelection?.rows.orEmpty()
    val now = rows.indexOfFirst { it.current }.coerceAtLeast(0)
    var at by remember(now, rows.size) { mutableStateOf(now.toFloat()) }
    ValueSlider("Step back through the work", at, 0f..(rows.size - 1).coerceAtLeast(1).toFloat(), Modifier.weight(1f), text = { "${it.roundToInt() + 1} of ${rows.size}" },
        onDone = { if (at.roundToInt() != now) e.command("history.selectState") { put("state", at.roundToInt()) } }) { at = it.roundToInt().toFloat() }
}

// --- actions ---

private var action by mutableStateOf<String?>(null)
private var speed by mutableStateOf(2f)
private val Speeds = listOf("Slow", "Step by step", "Fast")

/** Plays an action so that each step can be seen. */
private fun Editor.playSlowly(name: String, wait: Long) = run {
    val a = engine.command("actions.get", buildJsonObject { put("action", name) }).jsonObject
    val off = (a["disabled"] as? JsonArray)?.map { it.jsonPrimitive.content.toInt() }.orEmpty()
    a.getValue("steps").jsonArray.forEachIndexed { i, s ->
        if (i in off) return@forEachIndexed
        try {
            engine.command(s.jsonArray[0].jsonPrimitive.content, s.jsonArray.getOrNull(1) as? JsonObject ?: JsonObject(emptyMap()))
        } catch (x: app.brushflow.engine.EngineError) {
            throw app.brushflow.engine.EngineError("Stopped at step ${i + 1}: ${x.message}")
        } finally {
            strokeDone()
        }
        kotlinx.coroutines.delay(wait)
    }
    withContext(Dispatchers.Main) { say("$name is done") }
}

private fun JsonObject?.now() = action?.takeIf { a -> rows("actions").any { it.word("name") == a } } ?: rows("actions").firstOrNull()?.word("name")

/** Keeps the user's actions with the brushes, so they are there tomorrow. */
private suspend fun Editor.keepActions() = run { engine.command("brushflow.keepLibrary") }.let {}

@Composable
internal fun ActionRows(e: Editor) {
    val list = e.told("actions.list")
    val now = list.now()
    val recording = list?.word("recording").orEmpty()
    val sets = list.rows("actions").groupBy { it.word("set") }
    var naming by remember { mutableStateOf<String?>(null) }
    if (list != null && sets.isEmpty()) {
        Hollow("An action plays a row of steps again. Tap Record, work on the picture, then Stop.")
        Choice("Bring the built-in actions", Modifier.fillMaxWidth()) { e.command("actions.reset", { e.keepActions() }) { put("confirm", true); put("mode", "append") } }
    }
    Close {
        for ((set, all) in sets) {
            if (set.isNotEmpty()) Heading(set)
            for (a in all) a.word("name").let { n ->
                PaneRow(ours(n), on = n == now, icon = Lines.PlayCircle, onLong = { naming = n }, end = { if (recording == n) Label("Recording  ", size = 13, colour = Color0) }) { action = n }
            }
        }
    }
    naming?.let { old -> NameWindow("Rename action", "", old, { naming = null }) { n -> e.command("actions.rename", { withContext(Dispatchers.Main) { action = n }; e.keepActions() }) { put("action", old); put("name", n) } } }
    if (now == null) return
    val steps = e.told("actions.get", now) { put("action", now) } ?: return
    val off = (steps["disabled"] as? JsonArray)?.mapNotNull { it.jsonPrimitive.contentOrNull?.toIntOrNull() }.orEmpty()
    Heading("Steps in ${ours(now)}")
    Close {
        (steps["steps"] as? JsonArray)?.forEachIndexed { i, s ->
            val (id, params) = s.jsonArray.let { it[0].jsonPrimitive.content to (it.getOrNull(1) as? JsonObject) }
            PaneRow("${i + 1}. ${e.stepName(id, params)}", if (i in off) "Skipped" else "", faint = i in off, end = {
                IconButton(Lines.X, "Remove step ${i + 1}") { e.command("actions.delete", { e.keepActions() }) { put("action", now); put("step", i) } }
            }) { e.command("actions.toggle", { e.keepActions() }) { put("action", now); put("step", i) } }
        }
    }
}

private val Color0 = androidx.compose.ui.graphics.Color(0xFFF0643F)

/** A step in words: what it does and its first settings. */
private fun Editor.stepName(id: String, params: JsonObject?): String {
    val name = commands.firstOrNull { it.id == id }?.label?.removeSuffix("…") ?: id.substringAfterLast('.')
    val how = params?.entries.orEmpty().filter { (_, v) -> v is JsonPrimitive && v.contentOrNull != null }.take(2).joinToString(", ") { (k, v) -> "${words(k).lowercase()} ${v.jsonPrimitive.content}" }
    return ours(if (how.isEmpty()) name else "$name, $how")
}

@Composable
internal fun ActionWork(e: Editor, links: EditorLinks) {
    val list = e.told("actions.list")
    val now = list.now()
    var asking by remember { mutableStateOf("") }
    Heading("Edit")
    Acts(2,
        Act("New action") { asking = "action" }, Act("New set") { asking = "set" },
        Act("Insert command", now != null) { asking = "command" }, Act("Duplicate", now != null) { e.command("actions.duplicate", { e.keepActions() }) { put("action", now!!) } },
        Act("Load actions") { links.pick { path -> e.command("actions.load", { e.keepActions() }) { put("path", path) } } },
        Act("Save actions", now != null) { links.keep("brushFlow actions.atn", "actions.save", JsonObject(emptyMap())) },
        Act("Batch", now != null) { e.menu("file.automate.batch") }, Act("Create Droplet", now != null) { e.menu("file.automate.createDroplet") },
        Act("Script Events Manager") { e.menu("file.scripts.scriptEventsManager") },
        Act("Delete", now != null) { e.command("actions.delete", { e.keepActions() }) { put("action", now!!) } },
    )
    Toggle("Record brush strokes too", list?.on("toolRecording") == true) { on -> e.command("actions.allowToolRecording") { put("enabled", on) } }
    when (asking) {
        "action" -> NameWindow("New action", "Everything you do is recorded until you tap Stop.", "Action ${list.rows("actions").size + 1}", { asking = "" }, "Record") { n ->
            e.command("actions.record", { withContext(Dispatchers.Main) { action = n } }) { put("name", n) }
        }
        "set" -> NameWindow("New set", "A folder for actions.", "My actions", { asking = "" }, "Add") { n -> e.command("actions.newSet", { e.keepActions() }) { put("name", n) } }
        "command" -> CommandWindow(e, { asking = "" }) { id -> e.command("actions.insert", { e.keepActions() }) { put("action", now!!); put("id", id) } }
    }
}

/** Finds a command by a word of its name. */
@Composable
internal fun CommandWindow(e: Editor, close: () -> Unit, pick: (String) -> Unit) = Window("Insert command", close) {
    var word by remember { mutableStateOf("") }
    Field(word, "Find", Modifier.fillMaxWidth()) { word = it }
    val found = remember(word) { e.commands.filter { it.menu.isNotEmpty() && it.label.contains(word.trim(), true) }.distinctBy { it.id }.take(60) }
    Column(Modifier.heightIn(max = 340.dp).verticalScroll(rememberScrollState())) {
        for (c in found) PaneRow(c.label.removeSuffix("…"), c.menu.joinToString(" · ")) { close(); pick(c.id) }
    }
}

@Composable
internal fun RowScope.ActionBar(e: Editor) {
    val list = e.told("actions.list")
    val now = list.now()
    val recording = list?.word("recording").orEmpty()
    Choice("Play", on = recording.isEmpty() && now != null, enabled = now != null && recording.isEmpty(), side = 12.dp) {
        if (speed < 2f) {
            e.playSlowly(now!!, if (speed < 1f) 3000 else 1000)
            return@Choice
        }
        e.command("actions.play", { r ->
            val failed = (r as? JsonObject)?.get("failed") as? JsonObject
            withContext(Dispatchers.Main) { e.say(if (failed == null) "$now is done" else "Stopped at step ${failed.word("step").toInt() + 1}: ${Editor.sentence(failed.word("error"))}") }
        }) { put("action", now!!) }
    }
    Choice("Record", on = recording.isNotEmpty(), enabled = recording.isEmpty(), side = 12.dp) {
        e.command("actions.record", { r -> withContext(Dispatchers.Main) { action = r.jsonObject.word("action") } }) { if (now != null) put("action", now) }
    }
    Choice("Stop", enabled = recording.isNotEmpty(), side = 12.dp) { e.command("actions.stop", { e.keepActions() }) }
    ValueSlider("Speed", speed, 0f..2f, Modifier.weight(1f), text = { Speeds[it.roundToInt()] }) { speed = it.roundToInt().toFloat() }
}

// --- layer comps ---

private var comp by mutableStateOf<String?>(null)

@Composable
internal fun CompRows(e: Editor) {
    val list = e.told("layerComp.list")
    var naming by remember { mutableStateOf<JsonObject?>(null) }
    if (list != null && list.rows("comps").isEmpty()) Hollow("A comp remembers which layers show, where they are and how they look, so one picture can hold several versions.")
    Close {
        for (c in list.rows("comps")) {
            val on = list?.word("lastApplied") == c.word("id")
            PaneRow(c.word("name"), c.word("comment"), on, if (on) Lines.Check else Lines.PanelsTopLeft, onLong = { naming = c }) {
                comp = c.word("id")
                e.command("layerComp.apply") { put("comp", c.getValue("id")) }
            }
        }
    }
    naming?.let { c -> NameWindow("Rename comp", "", c.word("name"), { naming = null }) { n -> e.command("layerComp.rename") { put("comp", c.getValue("id")); put("name", n) } } }
}

@Composable
internal fun CompWork(e: Editor) {
    val list = e.told("layerComp.list")
    val now = list.rows("comps").firstOrNull { it.word("id") == (comp ?: list?.word("lastApplied")) } ?: list.rows("comps").firstOrNull { it.word("id") == list?.word("lastApplied") }
    var adding by remember { mutableStateOf(false) }
    Acts(2,
        Act("New comp") { adding = true }, Act("Update", now != null) { e.command("layerComp.update", { withContext(Dispatchers.Main) { e.say("${now!!.word("name")} is as the picture is now") } }) { put("comp", now!!.getValue("id")) } },
        Act("Layer Comps to Files", now != null) { e.menu("file.export.layerCompsToFiles") }, Act("Delete", now != null) { e.command("layerComp.delete") { put("comp", now!!.getValue("id")) } },
    )
    if (adding) NameWindow("New comp", "It remembers the layers as they are now.", "Version ${list.rows("comps").size + 1}", { adding = false }, "Add") { n -> e.command("layerComp.new", { r -> withContext(Dispatchers.Main) { comp = r.jsonObject.word("comp") } }) { put("name", n) } }
    if (now == null) return
    Heading("It remembers")
    for ((id, name) in listOf("visibility" to "Which layers show", "position" to "Where they are", "appearance" to "How they look")) Toggle(name, now.on(id)) { on ->
        e.command("layerComp.setOptions") { put("comp", now.getValue("id")); put(id, on) }
    }
}

@Composable
internal fun RowScope.CompBar(e: Editor) {
    val list = e.told("layerComp.list")
    val has = list.rows("comps").isNotEmpty()
    val part = Modifier.weight(1f)
    Choice("Previous", part, enabled = has) { e.command("layerComp.previous") }
    Choice("Next", part, enabled = has) { e.command("layerComp.next") }
    Choice("As it was before", part, enabled = list?.on("hasLastDocumentState") == true) { e.command("layerComp.restoreLastDocumentState") }
}
