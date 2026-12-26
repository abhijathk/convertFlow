package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.BrushBook
import app.brushflow.editor.BrushKind
import app.brushflow.editor.BrushStudio
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.StudioPart
import app.brushflow.editor.Taper
import app.brushflow.editor.Tool
import app.brushflow.editor.on
import app.brushflow.editor.number
import app.brushflow.editor.with
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Brush settings, the brush studio, and brushes that outlive the app. */
class BrushTest {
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

    /** How many pixels of a column are painted dark. */
    private fun Editor.width(x: Int) = (0 until 400).count { y -> (engine.colourAt(x, y)!! and 255) < 128 }

    @Test
    fun changesToABrushPaintAtOnce() = editing { e ->
        e.set(Tool.Brush) { copy(size = 40f, opacity = 100f, smoothing = 0f) }
        drag(e.on(100f, 100f), e.on(500f, 100f), ms = 300)
        settle(e)
        val round = e.width(300)
        assertTrue(round in 38..42, "$round")
        e.undo()
        e.set(Tool.Brush) { copy(edits = edits.with("roundness", JsonPrimitive(.25f))) }
        drag(e.on(100f, 100f), e.on(500f, 100f), ms = 300)
        settle(e)
        assertTrue(e.width(300) in 9..12, "${e.width(300)}")
    }

    @Test
    fun aFingerStrokeGetsThinEnds() = editing { e ->
        val steps = e.picture!!.history.size
        e.set(Tool.Brush) { copy(size = 40f, opacity = 100f, smoothing = 0f, taper = Taper(start = 3f, end = 3f)) }
        drag(e.on(60f, 200f), e.on(540f, 200f), ms = 500)
        settle(e)
        assertEquals(steps + 1, e.picture!!.history.size)
        val (a, b, c) = listOf(90, 300, 510).map { e.width(it) }
        assertTrue(b in 38..42, "middle $b")
        assertTrue(a in 4..18, "start $a")
        assertTrue(c in 4..18, "end $c")
        e.undo()
        settle(e)
        assertEquals(0, e.width(300))
    }

    @Test
    fun aSavedBrushIsThereAtTheNextStart() {
        val dir = Files.createTempDirectory("brushflow").toString()
        val library = buildJsonObject { put("dir", dir) }
        editing { e ->
            e.run { e.engine.command("brushflow.library", library) }.join()
            e.useBrush(BrushKind("Oil bristle", "Oil Bristle"))
            settle(e)
            e.studio = BrushStudio(e, Tool.Brush, e.of(Tool.Brush))
            settle(e)
            val s = e.studio!!
            s.change { copy(edits = edits.with("flow", JsonPrimitive(.5f)), size = 33f, taper = Taper(end = 2f)) }
            assertNull(e.of(Tool.Brush).edits["flow"])
            s.save("My bristle")
            until("the brush is kept") { e.studio == null }
            settle(e)
            assertEquals("My bristle", e.of(Tool.Brush).brush)
            assertEquals(listOf("My bristle"), e.book.own)
            assertEquals(Taper(end = 2f), e.book.tapers["My bristle"])
            // The brush the app came with is as before, and so is the plain one.
            assertEquals(1f, e.engine.command("brushflow.brush", buildJsonObject { put("preset", "Oil Bristle") }).let { (it as kotlinx.serialization.json.JsonObject).number("flow") })
            assertEquals(20f, (e.engine.command("brushflow.brush") as kotlinx.serialization.json.JsonObject).number("size"))
            e.run { e.engine.command("brushflow.keepLibrary") }.join()
        }
        editing { e ->
            e.run { e.engine.command("brushflow.library", library); e.book.read() }.join()
            settle(e)
            assertEquals(listOf("My bristle"), e.book.own)
            e.useBrush(BrushKind("My bristle", "My bristle"))
            settle(e)
            assertEquals(33f, e.of(Tool.Brush).size)
            until("its settings") { e.book.look(e.of(Tool.Brush)) != null }
            assertEquals(.5f, e.book.look(e.of(Tool.Brush))!!.number("flow"))
            e.book.delete("My bristle").join()
            settle(e)
            assertEquals(emptyList(), e.book.own)
            assertNull(e.of(Tool.Brush).brush)
        }
    }

    @Test
    fun aTipCanBeBorrowed() = editing { e ->
        e.set(Tool.Brush) { copy(size = 60f, opacity = 100f, smoothing = 0f) }
        tap(e.on(200f, 200f).x, e.on(200f, 200f).y)
        settle(e)
        val round = (170..230).sumOf { e.width(it) }
        e.undo()
        e.set(Tool.Brush) { copy(edits = edits.with("tipFrom", JsonPrimitive("Rake"))) }
        tap(e.on(200f, 200f).x, e.on(200f, 200f).y)
        settle(e)
        val rake = (170..230).sumOf { e.width(it) }
        assertTrue(rake in 1 until round / 2 * 2 - 100, "$rake of $round")
    }

    @Test
    fun beside() {
        for ((name, light, upright) in listOf(Triple("E7ABrushSettings", false, false), Triple("E7ABrushSettings-light", true, false), Triple("E7ABrushSettings-upright", false, true)))
            editing(if (upright) 800 else 1280, if (upright) 1280 else 800, 2f, light) { e ->
                e.open("/tmp/art/lighthouse.png", "Lighthouse.png").join()
                until("the picture") { e.picture?.width == 3000 && e.pages.shownFactor > 0 }
                e.useBrush(BrushKind("Oil bristle", "Oil Bristle"))
                e.brushEditing = true
                settle(e)
                e.set(Tool.Brush) { copy(size = 24f) }
                settle(e)
                shot(name)
                e.brushTab = app.brushflow.editor.BrushTab.Presets
                settle(e)
                shot("$name-presets")
            }
        for ((name, light, upright) in listOf(Triple("S06Studio", false, false), Triple("S06Studio-light", true, false), Triple("S06Studio-upright", false, true)))
            editing(if (upright) 800 else 1280, if (upright) 1280 else 800, 2f, light) { e ->
                e.useBrush(BrushKind("Oil bristle", "Oil Bristle"))
                settle(e)
                e.studio = BrushStudio(e, Tool.Brush, e.of(Tool.Brush)).also { it.part = StudioPart.Pressure }
                settle(e)
                shot(name)
                if (!light && !upright) for (part in StudioPart.entries) {
                    e.studio!!.part = part
                    settle(e)
                    shot("$name-$part")
                }
            }
    }
}
