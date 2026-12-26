package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.FilterTask
import app.brushflow.editor.LayerTab
import app.brushflow.editor.LiveFilterTask
import app.brushflow.editor.Pane
import app.brushflow.editor.Tool
import app.brushflow.editor.show
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.put
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** The list of layers under a finger, all their actions, and smart objects. */
class LayerTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {}, memory = { 1181116006L to 4294967296L })

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, light: Boolean = false, photo: Boolean = false, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        onStage(wide, high, density, { BrushFlowTheme(light) { EditorScreen(e, nowhere) } }) {
            run(100)
            if (photo) e.open("/tmp/art/lake.png", "Lake at sunset").join() else e.create("Test", 600, 400)
            until("a picture") { e.picture != null && e.pages.shownFactor > 0 }
            run(300)
            play(e)
        }
    }

    private suspend fun Stage.settle(e: Editor) {
        run(300)
        e.run {}.join()
        run(300)
    }

    private fun Editor.seen(x: Int, y: Int): List<Int> {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, 0, 0, 1024, androidx.compose.ui.unit.IntRect(0, 0, 1024, 1024), out)
        return List(4) { out[(y * 1024 + x) * 4 + it].toInt() and 255 }
    }

    private suspend fun Stage.layers(e: Editor, vararg names: String) {
        for (n in names) {
            e.command("layer.new.layer")
            e.command("layer.setProps") { put("name", n) }
        }
        settle(e)
    }

    private val Editor.names get() = picture!!.layers.map { it.name }

    /** The middle of a row of the list on a tablet lying down. */
    private fun row(i: Int, x: Float = 1090f) = Offset(x, 176f + 62 * i)

    @Test
    fun rowsAreSwipedCarriedAndPinched() = editing { e ->
        layers(e, "A", "B", "C")
        assertEquals(listOf("C", "B", "A", "Background"), e.names)
        // Left: Lock, Copy, Delete.
        drag(row(1, 1150f), row(1, 1020f))
        run(200)
        shot("layer-swiped")
        tap(1215f, row(1).y)
        settle(e)
        assertEquals(listOf("C", "A", "Background"), e.names)
        e.undo()
        settle(e)
        // Right: one more is selected.
        drag(row(2, 1040f), row(2, 1160f))
        settle(e)
        assertEquals(2, e.picture!!.layers.count { it.selected }, e.picture!!.layers.toString())
        tap(row(0).x, row(0).y)
        settle(e)
        // Held and carried two rows down.
        hold(row(0), row(2) + Offset(0f, 25f), "layer-carried")
        settle(e)
        assertEquals(listOf("B", "A", "C", "Background"), e.names)
        // Pinched: B and C and A between them.
        fingers(row(0) to row(1) - Offset(0f, 15f), row(2) to row(1) + Offset(0f, 15f))
        settle(e)
        assertEquals(2, e.names.size, e.names.toString())
        e.undo()
        settle(e)
        assertEquals(4, e.names.size)
        // Held still: the menu.
        tap(row(1).x, row(1).y, hold = 800)
        settle(e)
        shot("layer-menu")
        assertEquals("A", e.picture!!.active!!.name)
    }

    /** Holds, then carries. */
    private suspend fun Stage.hold(from: Offset, to: Offset, picture: String) {
        touch(androidx.compose.ui.input.pointer.PointerEventType.Press, from to true)
        run(700)
        for (i in 1..12) {
            touch(androidx.compose.ui.input.pointer.PointerEventType.Move, from + (to - from) * (i / 12f) to true)
            run(16)
        }
        shot(picture)
        touch(androidx.compose.ui.input.pointer.PointerEventType.Release, to to false)
    }

    @Test
    fun actionsWork() = editing { e ->
        layers(e, "A")
        e.command("select.rect") { put("x", 200); put("y", 100); put("width", 200); put("height", 200) }
        e.command("edit.fill") { put("color", "#ff0000") }
        e.command("select.deselect")
        settle(e)
        e.layerActions = LayerTab.New
        run(200)
        // "Clipped layer", the second in the row of drawing layers.
        shot("actions-new")
        tap(382f, 508f)
        settle(e)
        assertEquals(3, e.names.size)
        assertTrue(e.picture!!.active!!.clipped)
        assertEquals(null, e.layerActions)
        e.undo()
        settle(e)
        assertEquals(2, e.names.size)
        val l = e.picture!!.active!!
        assertEquals("A", l.name)
        e.command("layer.layerMask.revealAll")
        settle(e)
        assertEquals(true, e.picture!!.active!!.maskEnabled)
        assertEquals(true, e.picture!!.active!!.maskLinked)
    }

    @Test
    fun contentsAreEditedAndPutBack() = editing { e ->
        layers(e, "A")
        e.command("edit.fill") { put("color", "#ff0000") }
        e.command("layer.smartObjects.convertToSmartObject")
        settle(e)
        assertTrue(e.picture!!.active!!.smart)
        e.openContents()
        settle(e)
        assertEquals(listOf("Test"), e.inside)
        e.command("edit.fill") { put("color", "#0000ff") }
        settle(e)
        shot("contents")
        assertEquals(listOf(0, 0, 255, 255), e.seen(50, 50))
        // A save while they are open keeps the whole picture, with what was changed so far.
        val file = File.createTempFile("smart", ".pcraft")
        e.run { e.outermost { e.engine.save(file.path); assertEquals("Test", e.engine.inspect()!!.name) } }.join()
        assertTrue(file.length() > 0)
        file.delete()
        // The arrow at the top.
        tap(48f, 44f)
        settle(e)
        assertEquals(emptyList(), e.inside)
        assertEquals("Test", e.picture!!.name)
        assertEquals(listOf(0, 0, 255, 255), e.seen(50, 50))
        // A live filter can be changed later.
        e.command("filter.stylize.solarize")
        settle(e)
        assertEquals(1, e.picture!!.active!!.smartFilters.size)
    }

    @Test
    fun aLiveFilterIsChangedLater() = editing { e ->
        layers(e, "A")
        e.command("select.rect") { put("x", 200); put("y", 100); put("width", 200); put("height", 200) }
        e.command("edit.fill") { put("color", "#ff0000") }
        e.command("select.deselect")
        e.command("layer.smartObjects.convertToSmartObject")
        e.command("filter.blur.gaussianBlur") { put("radius", 2) }
        settle(e)
        val little = e.seen(196, 200)
        e.show(Pane.Smart)
        settle(e)
        shot("smart-filters")
        e.start(LiveFilterTask(e, e.picture!!.active!!, 0))
        settle(e)
        shot("live-filter")
        drag(Offset(990f, 172f), Offset(1120f, 172f))
        settle(e)
        e.finishTask()
        settle(e)
        assertNotEquals(little, e.seen(196, 200))
        assertEquals(1, e.picture!!.active!!.smartFilters.size)
    }

    private suspend fun Stage.looks(e: Editor, end: String) {
        layers(e, "Birds", "Curves")
        for (t in LayerTab.entries) {
            e.layerActions = t
            run(200)
            shot("actions-$t$end")
        }
        e.layerActions = null
        e.command("layer.select") { put("name", "Background") }
        e.command("layer.smartObjects.convertToSmartObject")
        settle(e)
        e.pick(Tool.Move)
        e.show(Pane.Smart)
        settle(e)
        shot("smart$end")
    }

    @Test
    fun screens() {
        if (File("/tmp/art/lake.png").exists()) editing(photo = true) { looks(it, "") }
    }

    @Test
    fun uprightScreens() {
        if (File("/tmp/art/lake.png").exists()) editing(800, 1280, photo = true) { looks(it, "-up") }
    }
}
