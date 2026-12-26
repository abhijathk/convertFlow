package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEventType
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.PanelTab
import app.brushflow.editor.Tool
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.put
import java.io.File
import kotlinx.coroutines.delay
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class EditorTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {})

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, light: Boolean = false, play: suspend Stage.(Editor) -> Unit) {
        RustEngine().use { engine ->
            val e = Editor(engine, uiScope)
            onStage(wide, high, density, { BrushFlowTheme(light) { EditorScreen(e, nowhere) } }) {
                run(100)
                e.create("Test", 600, 400)
                until("a new picture") { e.picture != null && e.pages.shownFactor > 0 }
                play(e)
            }
        }
    }

    private val middle = Offset(522f, 393f)

    private suspend fun Stage.tapWith(n: Int) {
        val places = (0 until n).map { middle + Offset(60f * it, 0f) }
        fingers(*places.map { it to it }.toTypedArray(), steps = 2)
    }

    private fun Editor.at(x: Int, y: Int) = engine.colourAt(x, y)!!

    @Test
    fun aFingerPaintsAndTwoFingersUndo() = editing { e ->
        e.set { copy(size = 40f, opacity = 100f, smoothing = 0f) }
        drag(middle - Offset(100f, 0f), middle + Offset(100f, 0f))
        until("the stroke") { e.picture!!.canUndo }
        assertEquals(e.colour.value shr 32, (e.at(300, 200).toLong() and 0xFFFFFFFFL).toULong())
        val painted = e.picture!!.history.size
        tapWith(2)
        until("undo") { e.picture!!.canRedo }
        assertEquals(-1, e.at(300, 200))
        assertEquals(painted - 1, e.picture!!.history.size)
        tapWith(3)
        until("redo") { !e.picture!!.canRedo }
        assertNotEquals(-1, e.at(300, 200))
    }

    @Test
    fun quickStrokesOnABusyTabletAllArrive() = editing { e ->
        e.set { copy(size = 12f, opacity = 100f, smoothing = 0f) }
        val before = e.picture!!.history.size
        // The engine is still at work when the next strokes come.
        for (i in 0..5) {
            e.run { delay(150) }
            val y = -120f + i * 48
            touch(PointerEventType.Press, middle + Offset(-100f, y) to true)
            for (x in 1..5) touch(PointerEventType.Move, middle + Offset(-100f + x * 40, y) to true)
            touch(PointerEventType.Release, middle + Offset(100f, y) to false)
            run(10)
        }
        until("six strokes") { e.picture!!.history.size == before + 6 }
        for (i in 0..5) {
            val p = e.view.toPicture(Offset((middle.x - 122.5f) + 60, middle.y - 86 - 120f + i * 48))
            assertNotEquals(-1, e.at(p.x.toInt(), p.y.toInt()), "stroke $i is whole")
        }
    }

    @Test
    fun aPinchZoomsWithoutPainting() = editing { e ->
        val before = e.view
        fingers(middle - Offset(40f, 0f) to middle - Offset(120f, 0f), middle + Offset(40f, 0f) to middle + Offset(120f, 0f))
        run(200)
        assertTrue(e.view.scale > before.scale * 2)
        assertFalse(e.picture!!.canUndo)
        assertEquals(-1, e.at(300, 200))
    }

    @Test
    fun aStillFingerOpensTheQuickRing() = editing { e ->
        drag(middle, middle, ms = 700)
        assertNotNull(e.ring)
        assertFalse(e.picture!!.canUndo)
        // New layer, at 198 + 36, 205 + 29 from the ring's corner.
        tap(middle.x - 160 + 234, middle.y - 160 + 234)
        until("a new layer") { e.picture!!.layers.size == 2 }
    }

    @Test
    fun aLongPressOpensAGroupAndASlideTakesATool() = editing { e ->
        // Select is the fifth button. Object Selection is the fourth cell of its window.
        val button = Offset(66f, 86f + 7 + 56.4f * 4 + 27)
        drag(button, button, ms = 620, lift = false)
        val cell = Offset(24 + 94 + 8 + 56 * 3 + 26f, button.y - 90 + 8 + 26)
        drag(button, cell)
        assertEquals(Tool.ObjectSelection, e.tool)
    }

    @Test
    fun boards() {
        if (System.getProperty("shots").isEmpty()) return
        val art = File("/tmp/art/lighthouse.png")
        fun scene(name: String, wide: Int = 1280, high: Int = 800, light: Boolean = false, set: suspend Stage.(Editor) -> Unit) =
            editing(wide, high, 2f, light) { e ->
                e.open(art.path, "Lighthouse")
                until("the picture") { e.picture?.width == 3000 }
                for (n in listOf("Sky", "Sea", "Lighthouse", "Ink lines", "Lamp glow")) e.command("layer.new.layer") { put("name", n) }
                e.set { copy(size = 24f) }
                until("layers") { e.picture!!.layers.size == 6 }
                set(e)
                run(700)
                until("all pages") { e.pages.shownFactor == e.view.factor }
                shot(name)
            }
        scene("S01Paint") {}
        scene("S05Brushes") { it.tab = PanelTab.Brushes }
        scene("S07Colour") { it.tab = PanelTab.Colour; it.pick(Tool.PaintBucket) }
        scene("S12Photo") { it.tab = PanelTab.Adjust; it.command("layer.newAdjustmentLayer.curves") }
        scene("F3Both") { it.panelShown = false; it.barShown = false }
        scene("E05Ring") { it.ring = Offset(800f, 614f) }
        scene("S03Focus") { it.focus = true }
        scene("G01Main", 800, 1280) {}
        scene("S02Light", light = true) {}
    }
}
