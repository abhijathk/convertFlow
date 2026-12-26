package app.brushflow

import app.brushflow.app.App
import app.brushflow.app.AppScreen
import app.brushflow.app.Device
import app.brushflow.app.FileJob
import app.brushflow.app.FolderFiles
import app.brushflow.app.Picked
import app.brushflow.app.Screen
import app.brushflow.engine.RustEngine
import kotlinx.serialization.json.put
import java.io.File
import java.nio.file.Files
import javax.imageio.ImageIO
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Reads small pictures of files as a tablet does and collects what is saved. */
internal class Shelf(private val folder: File) : Device {
    val kept = mutableListOf<File>()
    override fun pickPhoto(then: (Picked) -> Unit) = Unit
    override fun pickFile(then: (Picked) -> Unit) = Unit
    override fun takePhoto(then: (Picked) -> Unit) = Unit
    val films = mutableListOf<List<IntArray>>()
    override fun film(path: String, width: Int, height: Int, fps: Float, count: Int, picture: (Int) -> IntArray?): Boolean {
        val all = (0 until count).map { picture(it) ?: return false }
        check(all.all { it.size == width * height } && width % 2 == 0 && height % 2 == 0)
        films += all
        File(path).writeText("film")
        return true
    }
    override fun share(paths: List<String>) = Unit
    override fun size(path: String) = ImageIO.read(File(path)).let { it.width to it.height }
    override fun photo(path: String, side: Int): Triple<IntArray, Int, Int> {
        val all = ImageIO.read(File(path))
        val k = maxOf(1, maxOf(all.width, all.height) / side)
        val w = all.width / k
        val h = all.height / k
        return Triple(IntArray(w * h) { all.getRGB(it % w * k, it / w * k) }, w, h)
    }

    override fun keep(path: String, place: String, folder: String, replace: Boolean): String {
        val to = File(this.folder, folder.ifEmpty { "brushFlow" }).apply { mkdirs() }
        kept += File(path).copyTo(File(to, File(path).name), true)
        return "$place/$folder"
    }
}

class JobTest {
    init {
        loadEngine()
    }

    private val photos = listOf("lake", "lighthouse").map { Picked("/tmp/art/$it.png", "$it.png") }

    private fun using(wide: Int = 1280, high: Int = 800, density: Float = 1f, play: suspend Stage.(App, Shelf) -> Unit) = RustEngine().use { engine ->
        val folder = Files.createTempDirectory("brushflow").toFile()
        val shelf = Shelf(File(folder, "saved"))
        val app = App(engine, FolderFiles(folder, File(folder, "tmp")), shelf, uiScope)
        onStage(wide, high, density, { AppScreen(app) }) {
            until("the gallery") { app.works != null }
            app.editor.command("actions.reset") { put("confirm", true); put("mode", "replace") }
            play(app, shelf)
        }
    }

    @Test
    fun aBatchRunsAnActionOnEveryImage() = using(density = 2f) { app, shelf ->
        app.job(FileJob.Batch)
        app.jobs.add(photos)
        until("small pictures") { app.jobs.small.size == 2 && app.jobs.actions.isNotEmpty() }
        run(300)
        shot("E7EBatch")
        app.jobs.action = "Invert Colors"
        app.jobs.names = "Name and number"
        app.jobs.format = "png"
        app.jobs.run()
        until("two files", 60_000) { app.busy == null && shelf.kept.size == 2 }
        assertEquals(listOf("lake 001.png", "lighthouse 002.png"), shelf.kept.map { it.name }.sorted())
        val before = ImageIO.read(File(photos[0].path)).getRGB(100, 100)
        val after = ImageIO.read(shelf.kept.first { it.name.startsWith("lake") }).getRGB(100, 100)
        assertEquals(before xor 0xFFFFFF, after)
    }

    @Test
    fun jobsThatMakeAPictureOpenIt() = using { app, _ ->
        app.job(FileJob.Stack)
        app.jobs.add(photos)
        app.jobs.align = false
        app.jobs.run()
        until("the stack", 60_000) { app.screen == Screen.Editor && app.editor.picture?.layers?.size == 2 && app.editor.saved }
        app.job(FileJob.Sheet)
        app.jobs.run()
        until("the sheet", 60_000) { app.screen == Screen.Editor && app.editor.picture?.width == 2480 }
        run(500)
        shot("contact-sheet")
        assertEquals(2, app.works!!.size)
    }

    @Test
    fun filesOfOneSize() = using { app, shelf ->
        app.job(FileJob.Processor)
        app.jobs.add(photos)
        app.jobs.width = 600f
        app.jobs.height = 600f
        app.jobs.run()
        until("two files", 60_000) { app.busy == null && shelf.kept.size == 2 }
        assertTrue(shelf.kept.all { f -> ImageIO.read(f).let { maxOf(it.width, it.height) == 600 } })
    }

    @Test
    fun everyJobShows() = using { app, _ ->
        for (j in FileJob.entries) { app.job(j); run(200); shot("job-${j.name}") }
    }
}
