package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.unit.IntRect
import app.brushflow.editor.ApplyImageTask
import app.brushflow.editor.CalculationsTask
import app.brushflow.editor.ColourRangeTask
import app.brushflow.editor.ColourSettingsTask
import app.brushflow.editor.ColumnsTask
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.FillTask
import app.brushflow.editor.FindTextTask
import app.brushflow.editor.FocusTask
import app.brushflow.editor.InfoTask
import app.brushflow.editor.PrintTask
import app.brushflow.editor.ProfileTask
import app.brushflow.editor.PurgeTask
import app.brushflow.editor.StrokeTask
import app.brushflow.editor.Task
import app.brushflow.editor.TrimTask
import app.brushflow.editor.VariablesTask
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The small panels of single commands. */
class OptionTest {
    init {
        loadEngine()
    }

    private var printed: JsonObject? = null

    private fun editing(wide: Int = 1280, high: Int = 800, photo: Boolean = true, density: Float = 1f, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        val links = EditorLinks({}, {}, {}, {}, {}, {}, {}, print = { printed = it }, memory = { 1181116006L to 4294967296L })
        onStage(wide, high, density, { BrushFlowTheme(false) { EditorScreen(e, links) } }) {
            run(100)
            if (photo) e.open("/tmp/art/lake.png", "Lake at sunset").join() else e.create("Test", 700, 500)
            until("a picture") { e.picture != null && e.pages.shownFactor > 0 }
            run(300)
            play(e)
        }
    }

    private suspend fun Stage.settle(e: Editor) {
        run(250)
        e.run {}.join()
        run(250)
    }

    private fun Editor.seen(x: Int, y: Int): List<Int> {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, x / 1024, y / 1024, 1024, IntRect(0, 0, 1024, 1024), out)
        return List(3) { out[(y % 1024 * 1024 + x % 1024) * 4 + it].toInt() and 255 }
    }

    private fun tasks(e: Editor) = listOf<Pair<String, () -> Task>>(
        "fill" to { FillTask(e) }, "stroke" to { StrokeTask(e) }, "range" to { ColourRangeTask(e) }, "focus" to { FocusTask(e) }, "trim" to { TrimTask(e) },
        "columns" to { ColumnsTask(e) }, "info" to { InfoTask(e) }, "print" to { PrintTask(e) }, "colour-settings" to { ColourSettingsTask(e) },
        "convert" to { ProfileTask(e) }, "assign" to { ProfileTask(e, true) }, "apply" to { ApplyImageTask(e) }, "calculations" to { CalculationsTask(e) },
        "variables" to { VariablesTask(e) }, "find" to { FindTextTask(e) }, "purge" to { PurgeTask(e) },
    )

    @Test
    fun screens() = editing { e ->
        val steps = e.picture!!.history.size
        for ((name, make) in tasks(e)) {
            e.start(make())
            settle(e)
            shot("option-$name")
            assertNull(e.note, "$name: ${e.note}")
            e.cancelTask()
            settle(e)
            assertEquals(steps, e.picture!!.history.size, name)
        }
    }

    @Test
    fun upright() = editing(800, 1280) { e ->
        for ((name, make) in tasks(e).filter { it.first in listOf("fill", "range", "print", "colour-settings", "info") }) {
            e.start(make())
            settle(e)
            shot("option-up-$name")
            e.cancelTask()
            settle(e)
        }
    }

    @Test
    fun aFillAndALineEndUpInThePicture() = editing(photo = false) { e ->
        e.command("select.rect") { put("x", 100); put("y", 100); put("width", 200); put("height", 200) }
        settle(e)
        e.start(FillTask(e))
        settle(e)
        assertEquals(listOf(255, 197, 61), e.seen(200, 200))
        e.finishTask()
        settle(e)
        assertEquals(listOf(255, 197, 61), e.seen(200, 200))
        assertEquals("Fill", e.picture!!.history.last())
        e.start(StrokeTask(e))
        settle(e)
        e.cancelTask()
        settle(e)
        assertEquals("Fill", e.picture!!.history.last())
    }

    @Test
    fun aTappedColourIsSelected() = editing { e ->
        e.start(ColourRangeTask(e))
        settle(e)
        // The sun, around (2080, 625).
        val at = e.view.toScreen(Offset(2080f, 625f)) + Offset(122f, 86f)
        tap(at.x, at.y)
        settle(e)
        shot("option-range-picked")
        e.finishTask()
        settle(e)
        // The lit sky is close enough in colour to come along. Nothing above the sun is.
        val (_, y, _, h) = e.picture!!.selectionBounds!!
        assertTrue(abs(y - 440) < 20 && h < 700, "${e.picture!!.selectionBounds}")
    }

    @Test
    fun wordsAndDataSetsReachTheText() = editing(photo = false) { e ->
        e.command("type.create") { put("text", "A red boat"); put("x", 40); put("y", 80) }
        settle(e)
        val text = suspend { e.ask { e.engine.command("type.info").jsonObject.getValue("text").jsonPrimitive.content } }
        e.command("image.variables.define") {
            put("defs", kotlinx.serialization.json.buildJsonArray { add(kotlinx.serialization.json.buildJsonObject { put("name", "Boat"); put("layer", e.picture!!.activeLayer); put("type", "textReplacement") }) })
        }
        e.start(VariablesTask(e))
        settle(e)
        shot("option-variables-set")
        e.cancelTask()
        e.start(FindTextTask(e))
        settle(e)
        shot("option-find-text")
        e.cancelTask()
        e.command("edit.findAndReplaceText") { put("find", "red"); put("replace", "blue"); put("action", "changeAll") }
        settle(e)
        assertEquals("A blue boat", text())
    }

    @Test
    fun colourSettingsAreKept() = editing { e ->
        var kept = emptyMap<String, Any>()
        e.prefs.keep = { kept = it }
        e.prefs.put("colorSettings.workingRgb", "display-p3")
        settle(e)
        assertEquals("display-p3", e.prefs.word("colorSettings.workingRgb"))
        assertEquals(setOf("colorSettings.workingRgb"), kept.keys)
        // The open picture is sRGB, so opening it again asks.
        e.open("/tmp/art/lake.png", "Lake at sunset").join()
        settle(e)
        shot("option-strange")
        e.prefs.reset("colorSettings")
        settle(e)
        assertEquals("srgb", e.prefs.word("colorSettings.workingRgb"))
        assertTrue(kept.isEmpty())
    }
}
