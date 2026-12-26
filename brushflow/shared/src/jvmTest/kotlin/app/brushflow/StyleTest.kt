package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.Fx
import app.brushflow.editor.StyleTask
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Layer styles: live on the picture, one step in the history, and nothing of an old style lost. */
class StyleTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {})

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, light: Boolean = false, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        onStage(wide, high, density, { BrushFlowTheme(light) { EditorScreen(e, nowhere) } }) {
            run(100)
            e.create("Test", 600, 400)
            until("a new picture") { e.picture != null && e.pages.shownFactor > 0 }
            play(e)
        }
    }

    private suspend fun Stage.box(e: Editor) {
        e.command("shape.create") {
            putJsonArray("rect") { add(200); add(100); add(200); add(200) }
            put("kind", "rect")
            put("fill", "#2f8f94")
        }
        until("a box") { e.picture!!.layers.size == 2 }
    }

    private suspend fun Editor.styles(): List<JsonObject> {
        run {}.join()
        return engine.command("brushflow.style").jsonObject.getValue("effects").jsonArray.map { it.jsonObject }
    }

    private fun JsonObject.value(name: String) = getValue("values").jsonObject.getValue(name).jsonPrimitive

    private suspend fun Stage.settle(e: Editor) {
        run(200)
        e.run {}.join()
        run(200)
    }

    @Test
    fun anEffectIsOneStepAndCancelLeavesNothing() = editing { e ->
        box(e)
        val steps = e.picture!!.history.size
        e.start(StyleTask(e))
        settle(e)
        // The switches of Stroke and Outer Glow, then Outer Glow's opacity all the way up in many small moves.
        tap(221f, 260f)
        settle(e)
        assertEquals(listOf("stroke"), e.styles().map { it.getValue("kind").jsonPrimitive.content })
        tap(221f, 410f)
        settle(e)
        assertEquals(2, e.styles().size)
        e.cancelTask()
        settle(e)
        assertTrue(e.styles().isEmpty())
        assertEquals(steps, e.picture!!.history.size)

        e.start(StyleTask(e, Fx.DropShadow))
        settle(e)
        drag(Offset(990f, 243f), Offset(1229f, 243f), ms = 600)
        settle(e)
        e.finishTask()
        settle(e)
        assertEquals(100f, e.styles().single().value("opacity").float)
        e.undo()
        settle(e)
        assertTrue(e.styles().isEmpty())
    }

    @Test
    fun anOldStyleKeepsWhatWasNotChanged() = editing { e ->
        box(e)
        // Two strokes, one with its own curve of stops and a hidden shadow.
        e.command("layer.layerStyle.dropShadow") { put("enabled", false); put("distance", 40); put("size", 31) }
        e.command("layer.layerStyle.stroke") { put("size", 9); put("from", "#ff0000"); put("to", "#0000ff"); put("style", "radial") }
        e.command("layer.layerStyle.stroke") { put("size", 3); put("color", "#00ff00"); put("add", true) }
        settle(e)
        val before = e.styles()
        assertEquals(3, before.size)
        e.start(StyleTask(e))
        settle(e)
        // The first row is the shadow: only its switch is touched.
        tap(221f, 160f)
        settle(e)
        e.finishTask()
        settle(e)
        val after = e.styles()
        for ((a, b) in before.zip(after)) assertEquals(a.getValue("values"), b.getValue("values"))
        assertEquals(before.filter { it.getValue("kind").jsonPrimitive.content == "stroke" }, after.filter { it.getValue("kind").jsonPrimitive.content == "stroke" })
        assertTrue(after.all { it.getValue("on").jsonPrimitive.content == "true" })
    }

    @Test
    fun scalingMatchesTheEnginesOwn() = editing { e ->
        box(e)
        e.command("layer.layerStyle.dropShadow") { put("distance", 10); put("size", 7) }
        e.command("layer.layerStyle.bevelEmboss") { put("size", 5); put("soften", 3) }
        settle(e)
        val start = e.styles()
        e.command("layer.layerStyle.scaleEffects") { put("scale", 250) }
        settle(e)
        val theirs = e.styles()
        assertFalse(theirs == start)
        e.undo()
        e.command("brushflow.setStyle") {
            put("scale", 250)
            putJsonArray("effects") { for (s in start) add(JsonObject(mapOf("kind" to s.getValue("kind"), "fx" to s.getValue("fx")))) }
        }
        settle(e)
        assertEquals(theirs, e.styles())
    }

    @Test
    fun boards() {
        if (System.getProperty("shots").isEmpty()) return
        fun scene(name: String, wide: Int = 1280, high: Int = 800, light: Boolean = false, set: suspend Stage.(Editor) -> Unit) = editing(wide, high, 2f, light) { e ->
            e.open(File("/tmp/art/lake.png").path, "Lake at sunset")
            until("the picture") { e.picture!!.name == "Lake at sunset" && e.picture!!.width != 600 }
            val w = e.picture!!.width
            e.command("type.create") {
                put("text", "Lake at sunset")
                put("size", w * .105 * 72 / e.picture!!.resolution)
                put("color", "#fdf6e6")
                put("x", w * .15); put("y", w * .17)
            }
            settle(e)
            set(e)
            settle(e)
            run(700)
            until("all pages") { e.pages.shownFactor == e.view.factor }
            shot(name)
        }
        scene("E56Style") { e ->
            e.command("layer.layerStyle.outerGlow") {}
            e.start(StyleTask(e, Fx.DropShadow))
        }
        scene("HE56Style", light = true) { it.start(StyleTask(it, Fx.Bevel)) }
        scene("E56Gradient") { it.start(StyleTask(it, Fx.Gradient)) }
        scene("E56Blend") { it.start(StyleTask(it, options = true)) }
        scene("E56Upright", 800, 1280) { it.start(StyleTask(it, Fx.Stroke)) }
    }
}
