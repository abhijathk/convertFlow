package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.FilterTask
import app.brushflow.editor.FluidTask
import app.brushflow.editor.GalleryTask
import app.brushflow.editor.LensTask
import app.brushflow.editor.PanelTab
import app.brushflow.editor.RawTask
import app.brushflow.editor.Task
import app.brushflow.editor.Tool
import app.brushflow.editor.WideTask
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.add
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.float
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.io.File
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** Adjustments, filters and the screens that take the whole picture: warp, lens, raw. */
class FilterTest {
    init {
        loadEngine()
    }

    private var pickedFile = ""
    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {}, pick = { it(pickedFile) }, memory = { 1181116006L to 4294967296L })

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

    private fun Editor.on(x: Float, y: Float) = Offset(122f, 86f) + view.toScreen(Offset(x, y))

    private fun Editor.seen(x: Int, y: Int): List<Int> {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, 0, 0, 1024, androidx.compose.ui.unit.IntRect(0, 0, 1024, 1024), out)
        return List(4) { out[(y * 1024 + x) * 4 + it].toInt() and 255 }
    }

    /** A grey picture with a red box from 200, 100 to 400, 300 on its own layer. */
    private suspend fun Stage.box(e: Editor) {
        e.command("edit.fill") { put("color", "#808080") }
        e.command("layer.new.layer")
        e.command("select.rect") { put("x", 200); put("y", 100); put("width", 200); put("height", 200) }
        e.command("edit.fill") { put("color", "#ff0000") }
        e.command("select.deselect")
        settle(e)
    }

    private suspend fun Stage.start(e: Editor, t: Task) {
        e.start(t)
        settle(e)
    }

    private val red = listOf(255, 0, 0, 255)
    private val grey = listOf(128, 128, 128, 255)
    private val steps: Editor.() -> Int = { engine.command("document.inspect").jsonObject.getValue("historySelection").jsonObject.getValue("rows").jsonArray.size }

    @Test
    fun aFilterIsOneStep() = editing { e ->
        box(e)
        val before = e.steps()
        start(e, FilterTask.of(e, "Soft Blur", "filter.blur.gaussianBlur"))
        val edge = e.seen(200, 200)
        assertNotEquals(red, edge)
        // Sliding on the picture makes it stronger.
        drag(e.on(200f, 350f), e.on(500f, 350f))
        settle(e)
        assertNotEquals(edge, e.seen(190, 200))
        shot("filter-slide")
        e.finishTask()
        settle(e)
        assertEquals(before + 1, e.steps())
        e.undo()
        settle(e)
        assertEquals(red, e.seen(202, 200))
        assertEquals(grey, e.seen(190, 200))
        // Left again, nothing stays behind.
        start(e, FilterTask.of(e, "Soft Blur", "filter.blur.gaussianBlur"))
        e.cancelTask()
        settle(e)
        assertEquals(red, e.seen(202, 200))
    }

    @Test
    fun anAdjustmentSlidesAndIsPaintedOn() = editing { e ->
        box(e)
        e.command("select.deselect")
        e.tab = PanelTab.Adjust
        e.command("layer.newAdjustmentLayer.invert")
        settle(e)
        assertTrue(e.adjusting)
        assertEquals(listOf(127, 127, 127, 255), e.seen(100, 200))
        drag(e.on(450f, 350f), e.on(250f, 350f))
        settle(e)
        val less = e.picture!!.active!!.opacity
        assertTrue(less < .95f, "strength is $less")
        assertNotEquals(listOf(127, 127, 127, 255), e.seen(300, 200))
        shot("adjust-slide")
        // Painted on, it shows only where the brush went.
        tap(340f, 745f)
        settle(e)
        e.set(Tool.Brush) { copy(size = 60f, opacity = 100f) }
        assertEquals(grey, e.seen(100, 200))
        drag(e.on(60f, 200f), e.on(160f, 200f))
        settle(e)
        shot("adjust-painted")
        assertEquals(red, e.seen(300, 200))
        assertNotEquals(grey, e.seen(100, 200))
    }

    @Test
    fun aFilterIsPaintedOn() = editing { e ->
        box(e)
        start(e, FilterTask.of(e, "Soft Blur", "filter.blur.gaussianBlur"))
        // "Paint it on", then Apply: nothing shows until the brush brings it out.
        tap(290f, 745f)
        settle(e)
        shot("filter-paint")
        e.finishTask()
        settle(e)
        shot("filter-paint-2")
        assertEquals(red, e.seen(300, 200))
        assertTrue(e.picture!!.active!!.hasMask)
    }

    @Test
    fun aQuickSliderAddsItsLayer() = editing { e ->
        box(e)
        e.tab = PanelTab.Adjust
        settle(e)
        shot("quick")
        val n = e.picture!!.layers.size
        drag(Offset(1100f, 238f), Offset(1200f, 238f))
        settle(e)
        shot("quick-2")
        assertEquals(n + 1, e.picture!!.layers.size)
        assertEquals(null, e.note)
        drag(Offset(1100f, 294f), Offset(1150f, 294f))
        settle(e)
        assertEquals(n + 1, e.picture!!.layers.size)
        e.undo()
        settle(e)
        assertNotEquals(grey, e.seen(100, 200))
        e.undo()
        settle(e)
        assertEquals(grey, e.seen(100, 200))
    }

    @Test
    fun fluidWarpMovesPaint() = editing { e ->
        box(e)
        val before = e.steps()
        val t = FluidTask(e)
        start(e, t)
        drag(e.on(380f, 200f), e.on(460f, 200f), steps = 30, ms = 600)
        settle(e)
        shot("fluid")
        assertEquals(1, t.strokes)
        assertEquals(red, e.seen(420, 200))
        e.undo()
        settle(e)
        assertEquals(0, t.strokes)
        assertEquals(grey, e.seen(420, 200))
        drag(e.on(380f, 200f), e.on(460f, 200f), steps = 30, ms = 600)
        settle(e)
        e.finishTask()
        settle(e)
        assertEquals(red, e.seen(420, 200))
        assertEquals(before + 1, e.steps())
        e.undo()
        settle(e)
        assertEquals(grey, e.seen(420, 200))
        // Frozen paint stays.
        val again = FluidTask(e)
        start(e, again)
        again.way = FluidTask.Way.Freeze
        drag(e.on(400f, 140f), e.on(400f, 260f), steps = 40, ms = 900)
        drag(e.on(400f, 140f), e.on(400f, 260f), steps = 40, ms = 900)
        settle(e)
        shot("fluid-frozen")
        again.way = FluidTask.Way.Push
        drag(e.on(380f, 200f), e.on(460f, 200f), steps = 30, ms = 600)
        settle(e)
        assertEquals(grey, e.seen(440, 200))
        e.cancelTask()
        settle(e)
        assertEquals(red, e.seen(390, 200))
        assertEquals(grey, e.seen(420, 200))
    }

    @Test
    fun lensAndWideAngleFixes() = editing { e ->
        box(e)
        start(e, LensTask(e))
        // Along something that hangs by some degrees.
        drag(e.on(100f, 100f), e.on(500f, 135f))
        settle(e)
        shot("lens-test")
        assertNotEquals(red, e.seen(202, 102))
        e.cancelTask()
        settle(e)
        assertEquals(red, e.seen(202, 102))
        start(e, WideTask(e))
        drag(e.on(100f, 90f), e.on(500f, 100f))
        drag(e.on(60f, 80f), e.on(65f, 330f))
        settle(e)
        shot("wide-test")
        e.finishTask()
        settle(e)
    }

    @Test
    fun rawSettingsReachThePicture() = editing { e ->
        box(e)
        val t = RawTask(e)
        start(e, t)
        assertEquals(grey, e.seen(100, 200))
        // The Exposure slider, near its right end.
        drag(Offset(1100f, 262f), Offset(1220f, 262f))
        settle(e)
        shot("raw-test")
        e.finishTask()
        settle(e)
        e.undo()
        settle(e)
        assertEquals(red, e.seen(300, 200))
    }

    @Test
    fun aLoadedLookKeepsItsName() = editing { e ->
        val cube = File.createTempFile("negative", ".cube").apply { writeText("LUT_3D_SIZE 2\n1 1 1\n0 1 1\n1 0 1\n0 0 1\n1 1 0\n0 1 0\n1 0 0\n0 0 0\n") }
        e.tab = PanelTab.Adjust
        e.command("layer.newAdjustmentLayer.colorLookup")
        settle(e)
        pickedFile = cube.path
        // "Load a LUT", under the picker and the strength.
        tap(1010f, 337f)
        settle(e)
        shot("lut")
        assertEquals(cube.nameWithoutExtension, e.picture!!.active!!.name)
        assertEquals(listOf(0, 0, 0, 255), e.seen(100, 200))
        e.undo()
        settle(e)
        assertEquals(listOf(255, 255, 255, 255), e.seen(100, 200))
        cube.delete()
    }

    private suspend fun Stage.looks(e: Editor, end: String) {
        for (k in listOf("curves", "levels", "exposure", "vibrance", "hueSaturation", "colorBalance", "blackWhite", "photoFilter", "channelMixer", "colorLookup", "posterize", "threshold", "gradientMap", "selectiveColor", "brightnessContrast")) {
            e.command("layer.newAdjustmentLayer.$k").join()
            e.tab = PanelTab.Adjust
            settle(e)
            shot("adj-$k$end")
            e.command("layer.delete").join()
        }
        settle(e)
        e.everyFilter = true
        run(200)
        shot("every$end")
        e.everyFilter = false
        for ((n, t) in listOf<Pair<String, () -> Task>>(
            "filter" to { FilterTask.of(e, "Soft Blur", "filter.blur.gaussianBlur") }, "gallery" to { GalleryTask(e) }, "raw" to { RawTask(e) },
            "lens" to { LensTask(e) }, "wide" to { WideTask(e) }, "fluid-look" to { FluidTask(e) },
        )) {
            start(e, t())
            run(2500)
            shot(n + end)
            if (n == "gallery" && end.isEmpty()) {
                e.panelShown = false
                run(200)
                shot("gallery-bar")
                e.barShown = false
                run(200)
                shot("gallery-both")
                e.panelShown = true
                e.barShown = true
            }
            e.cancelTask()
            settle(e)
        }
    }

    @Test
    fun screens() {
        if (!File("/tmp/art/lake.png").exists()) return
        editing(photo = true) { looks(it, "") }
    }

    @Test
    fun uprightScreens() {
        if (!File("/tmp/art/lake.png").exists()) return
        editing(800, 1280, photo = true) { looks(it, "-up") }
    }
}
