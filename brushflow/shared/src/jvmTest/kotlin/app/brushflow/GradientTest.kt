package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.Tool
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals

/** The gradient tool: a line on the picture that stays movable, one step for every drag. */
class GradientTest {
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

    private suspend fun Stage.settle(e: Editor) {
        run(250)
        e.run {}.join()
        run(250)
    }

    private fun Editor.on(x: Float, y: Float) = Offset(122f, 86f) + view.toScreen(Offset(x, y))
    private fun Editor.ends() = engine.command("gradient.fill.get").jsonObject.let { o -> listOf("from", "to").flatMap { o.getValue(it).jsonArray.map { v -> v.jsonPrimitive.float } } }

    @Test
    fun theEndsOfAGradientMove() = editing { e ->
        e.pick(Tool.Gradient)
        settle(e)
        val steps = e.picture!!.history.size
        drag(e.on(100f, 200f), e.on(500f, 200f), ms = 500)
        settle(e)
        assertEquals(2, e.picture!!.layers.size)
        assertEquals(steps + 1, e.picture!!.history.size)
        e.ends().zip(listOf(100f, 200f, 500f, 200f)).forEach { (a, b) -> assertEquals(b, a, 2f) }
        drag(e.on(500f, 200f), e.on(500f, 50f), ms = 500)
        settle(e)
        assertEquals(2, e.picture!!.layers.size)
        assertEquals(steps + 2, e.picture!!.history.size)
        e.ends().zip(listOf(100f, 200f, 500f, 50f)).forEach { (a, b) -> assertEquals(b, a, 2f) }
        e.undo()
        settle(e)
        e.ends().zip(listOf(100f, 200f, 500f, 200f)).forEach { (a, b) -> assertEquals(b, a, 2f) }
    }

    @Test
    fun paintedOnTheLayerInHand() = editing { e ->
        e.gradient.own = false
        e.pick(Tool.Gradient)
        settle(e)
        val before = e.engine.colourAt(300, 200)
        drag(e.on(100f, 200f), e.on(500f, 200f), ms = 300)
        settle(e)
        assertEquals(1, e.picture!!.layers.size)
        assertNotEquals(before, e.engine.colourAt(300, 200))
        e.undo()
        settle(e)
        assertEquals(before, e.engine.colourAt(300, 200))
    }

    @Test
    fun boards() {
        if (System.getProperty("shots").isEmpty()) return
        fun scene(name: String, wide: Int, high: Int, light: Boolean) = editing(wide, high, 2f, light) { e ->
            e.open(File("/tmp/art/lake.png").path, "Lake at sunset")
            until("the picture") { e.picture!!.width == 3000 }
            settle(e)
            e.gradient.opacity = 80f
            e.pick(Tool.Gradient)
            settle(e)
            val c = if (wide > high) Offset(122f, 86f) else Offset(24f, 86f)
            fun at(x: Float, y: Float) = c + e.view.toScreen(Offset(x, y)) / 2f
            drag(at(1500f, 200f), at(1500f, 1250f), ms = 400)
            settle(e)
            until("the gradient") { e.picture!!.layers.size == 2 }
            run(700)
            until("all pages") { e.pages.shownFactor == e.view.factor }
            shot(name)
        }
        scene("E43Gradient", 1280, 800, false)
        scene("HE43Gradient", 1280, 800, true)
        scene("E43Upright", 800, 1280, false)
    }
}
