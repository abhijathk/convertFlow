package app.brushflow

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.geometry.Offset
import app.brushflow.app.App
import app.brushflow.app.AppScreen
import app.brushflow.app.CanvasSize
import app.brushflow.app.Device
import app.brushflow.app.FolderFiles
import app.brushflow.app.NewCanvas
import app.brushflow.app.Over
import app.brushflow.app.Picked
import app.brushflow.app.Screen
import app.brushflow.editor.Tool
import app.brushflow.editor.transform
import app.brushflow.editor.writeAt
import app.brushflow.engine.RustEngine
import kotlinx.serialization.json.put
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A tablet whose photo picker always gives [photo], and which keeps files in a list. */
internal class FakeDevice(private val photo: File?) : Device {
    val kept = mutableListOf<File>()
    private fun give(then: (Picked) -> Unit) = photo?.let { then(Picked(it.path, it.name)) } ?: Unit
    override fun pickPhoto(then: (Picked) -> Unit) = give(then)
    override fun pickFile(then: (Picked) -> Unit) = give(then)
    override fun takePhoto(then: (Picked) -> Unit) = give(then)
    override fun pixels(path: String, side: Int): IntArray? = null
    override fun share(paths: List<String>) = Unit
    override fun keep(path: String, place: String, folder: String, replace: Boolean): String {
        val f = File(path)
        kept += f.copyTo(File(f.parentFile, "kept-${f.name}"), true)
        return "Pictures/brushFlow"
    }
}

class AppTest {
    init {
        loadEngine()
    }

    private class Room(val app: App, val device: FakeDevice)

    private fun using(
        folder: File = Files.createTempDirectory("brushflow").toFile(), photo: File? = null, wide: Int = 1280, high: Int = 800, density: Float = 1f,
        play: suspend Stage.(Room) -> Unit,
    ) = RustEngine().use { engine ->
        val device = FakeDevice(photo)
        val app = App(engine, FolderFiles(folder, File(folder, "tmp")), device, uiScope)
        onStage(wide, high, density, { AppScreen(app) }) {
            until("the gallery") { app.works != null }
            play(Room(app, device))
        }
    }

    private suspend fun Stage.start(app: App, w: Int = 600, h: Int = 400) {
        app.create(CanvasSize("Test", w, h, 72), NewCanvas("Test", "rgb", 8, "white", "srgb", false))
        until("a new picture") { app.editor.picture?.width == w && app.editor.saved }
    }

    @Test
    fun aPictureIsKeptWithoutAsking() {
        val folder = Files.createTempDirectory("brushflow").toFile()
        using(folder) { r ->
            start(r.app)
            r.app.editor.set { copy(size = 40f, opacity = 100f, smoothing = 0f) }
            drag(Offset(422f, 393f), Offset(622f, 393f))
            until("the stroke") { r.app.editor.picture!!.canUndo }
            r.app.gallery()
            until("saving") { r.app.editor.saved }
            assertEquals(Screen.Gallery, r.app.screen)
        }
        // The next start of the app finds it, with what was painted.
        using(folder) { r ->
            val w = r.app.works!!.single()
            assertEquals("Test", w.name)
            r.app.openWork(w)
            until("the picture") { r.app.editor.picture != null }
            assertNotEquals(-1, r.app.editor.engine.colourAt(300, 200))
            assertEquals(-1, r.app.editor.engine.colourAt(5, 5))
        }
    }

    @Test
    fun palettesAndUsedColoursAreThereNextTime() {
        val folder = Files.createTempDirectory("brushflow").toFile()
        using(folder) { r ->
            start(r.app)
            r.app.editor.newPalette(listOf(Color.Red, Color.Blue), "Mine")
            drag(Offset(422f, 393f), Offset(622f, 393f))
            until("the stroke") { r.app.editor.lately.isNotEmpty() && "Mine" in r.app.editor.palettes }
            r.app.editor.run {}.join()
            run(300)
        }
        using(folder) { r ->
            until("the palette") { r.app.editor.paletteName == "Mine" }
            assertEquals(listOf(Color.Red, Color.Blue), r.app.editor.palette)
            assertEquals(1, r.app.editor.lately.size)
        }
    }

    @Test
    fun exportWritesTheChosenSize() = using { r ->
        start(r.app)
        r.app.export()
        run(200)
        r.app.editor.finishTask()
        until("the file") { r.device.kept.isNotEmpty() && r.app.busy == null }
        val image = javax.imageio.ImageIO.read(r.device.kept.single())
        assertEquals(600 to 400, image.width to image.height)
    }

    @Test
    fun aCropChangesTheCanvas() = using { r ->
        val e = r.app.editor
        start(r.app)
        e.pick(Tool.Crop)
        run(100)
        val v = e.view
        // The canvas on the stage starts 122 from the left and 86 from the top.
        fun at(x: Float, y: Float) = v.toScreen(Offset(x, y)) + Offset(122f, 86f)
        drag(at(600f, 400f), at(300f, 200f))
        e.finishTask()
        until("the crop") { e.picture!!.width < 600 }
        assertTrue(kotlin.math.abs(e.picture!!.width - 300) <= 2 && kotlin.math.abs(e.picture!!.height - 200) <= 2, "${e.picture!!.width} × ${e.picture!!.height}")
    }

    @Test
    fun aTransformFollowsTheFingerAndUndoesInOneStep() = using { r ->
        val e = r.app.editor
        start(r.app)
        e.command("layer.new.layer")
        e.command("select.rect") { put("x", 100); put("y", 100); put("width", 100); put("height", 100) }
        e.command("edit.fill") { put("color", "#ff0000") }
        e.command("select.deselect")
        until("a red square") { e.picture!!.layers.size == 2 && e.engine.colourAt(150, 150) == 0xFFFF0000.toInt() }
        run(200)
        val before = e.picture!!.history.size
        e.transform("freeTransform")
        run(100)
        val at = e.view.toScreen(Offset(150f, 150f)) + Offset(122f, 86f)
        drag(at, at + Offset(200f * e.view.scale, 0f))
        e.finishTask()
        run(400)
        assertEquals(-1, e.engine.colourAt(150, 150))
        assertEquals(0xFFFF0000.toInt(), e.engine.colourAt(350, 150))
        assertEquals(before + 1, e.picture!!.history.size)
        e.undo()
        until("undo") { e.engine.colourAt(150, 150) == 0xFFFF0000.toInt() }
    }

    @Test
    fun textIsWrittenWhereTheFingerTaps() = using { r ->
        val e = r.app.editor
        start(r.app)
        e.pick(Tool.HorizontalType)
        val at = e.view.toScreen(Offset(100f, 200f)) + Offset(122f, 86f)
        tap(at.x, at.y)
        until("a text layer") { e.picture!!.layers.any { it.kind == "Type" } && e.task != null }
        run(300)
        e.finishTask()
        assertNull(e.task)
    }

    @Test
    fun appBoards() {
        val shots = System.getProperty("shots").ifEmpty { return }
        val art = File("/tmp/art/lighthouse.png")
        val folder = Files.createTempDirectory("brushflow").toFile()
        File(shots).mkdirs()
        using(density = 2f) { run(500); shot("S17Empty") }
        using(folder, art, density = 2f) { r ->
            val e = r.app.editor
            r.app.openPhoto()
            until("the picture") { e.picture?.width == 3000 && e.saved }
            val lake = File("/tmp/art/lake.png")
            r.app.bring(Picked(lake.path, "Lake at sunset.png"))
            until("the lake") { e.picture?.name == "Lake at sunset" && e.saved }
            run(300)
            until("all pages") { e.pages.shownFactor == e.view.factor }
            r.app.export(); run(300); until("measured") { r.app.busy == null }; run(4000); shot("E7DExport"); e.cancelTask()
            e.pick(Tool.Crop); run(300); shot("E23Crop"); e.cancelTask(); e.pick(Tool.Brush)
            r.app.over = Over.Menu; run(300); shot("E8A1File")
            r.app.over = Over.Search; run(300); shot("E04Search"); r.app.over = Over.Nothing
            e.pick(Tool.HorizontalType)
            e.writeAt(Offset(1000f, 800f), false)
            until("text") { e.task != null }; run(900); shot("E32Text")
            e.finishTask(); run(300)
            e.transform("freeTransform"); run(500); shot("E25Transform"); e.finishTask()
            e.command("layer.select") { put("layer", e.picture!!.layers.last().id) }; run(300)
            e.menu("filter.blur.gaussianBlur"); run(1500); shot("F4Filter"); e.cancelTask()
            r.app.new(); run(400); shot("E02New")
            r.app.settings(); run(300); shot("E96SetInterface")
            r.app.back(); r.app.gallery()
            until("saved") { e.saved }; run(500); shot("S00Gallery")
        }
        using(folder, wide = 800, high = 1280, density = 2f) { r ->
            val e = r.app.editor
            run(500); shot("G00Gallery")
            r.app.openWork(r.app.works!!.first { it.name.startsWith("Lake") })
            until("the lake") { e.picture != null }; run(500); until("pages") { e.pages.shownFactor == e.view.factor }
            r.app.export(); run(4000); shot("G16Export"); e.cancelTask()
            r.app.over = Over.Menu; run(300); shot("G13Menu"); r.app.over = Over.Nothing
            e.transform("freeTransform"); run(300); shot("G09Transform"); e.cancelTask()
            r.app.new(); run(400); shot("G14New")
        }
    }
}
