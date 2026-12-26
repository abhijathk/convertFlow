package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.app.App
import app.brushflow.app.AppScreen
import app.brushflow.app.CanvasSize
import app.brushflow.app.FolderFiles
import app.brushflow.app.NewCanvas
import app.brushflow.app.Picked
import app.brushflow.app.Screen
import app.brushflow.editor.Film
import app.brushflow.editor.Place
import app.brushflow.editor.ReelTab
import app.brushflow.editor.Tool
import app.brushflow.engine.RustEngine
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.File
import java.nio.file.Files
import javax.imageio.ImageIO
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

class ReelTest {
    init {
        loadEngine()
    }

    private fun using(wide: Int = 1280, high: Int = 800, density: Float = 1f, folder: File = Files.createTempDirectory("brushflow").toFile(), play: suspend Stage.(App, Shelf) -> Unit) = RustEngine().use { engine ->
        val shelf = Shelf(File(folder, "saved"))
        val app = App(engine, FolderFiles(folder, File(folder, "tmp")), shelf, uiScope)
        onStage(wide, high, density, { AppScreen(app) }) {
            until("the gallery") { app.works != null }
            play(app, shelf)
        }
    }

    private suspend fun Stage.photo(app: App, name: String = "lighthouse") {
        app.bring(Picked("/tmp/art/$name.png", "Lighthouse beam.png"))
        until("the photo") { app.editor.picture?.layers?.size == 1 && app.editor.saved }
        app.editor.set(Tool.Brush) { copy(size = 60f, opacity = 100f, smoothing = 0f, brush = null) }
    }

    /** Frames with one line each, turned a little further every time. */
    private suspend fun Stage.beam(app: App, n: Int) {
        val r = app.editor.reel
        repeat(n) { i ->
            r.add(last = true)
            until("frame ${i + 1}") { r.frames().size == i + 1 && r.at == i }
            run(200)
            val steps = app.editor.picture!!.history.size
            drag(Offset(560f, 200f), Offset(240f, 130f + i * 25f))
            until("a stroke") { app.editor.picture!!.history.size > steps }
        }
        until("small pictures") { r.small.size == n && r.onions.isNotEmpty() }
        run(400)
    }

    @Test
    fun layersBecomeFrames() {
        val folder = Files.createTempDirectory("brushflow").toFile()
        using(density = 2f, folder = folder) { app, shelf ->
            photo(app)
            val e = app.editor
            val r = e.reel
            app.links.timeline()
            until("the timeline") { r.timeline != null }
            r.choose(ReelTab.Frame)
            beam(app, 7)
            r.pick(r.frames()[3].base.id)
            until("frame 4") { r.at == 3 && e.picture!!.layers.count { it.visible } == 2 && r.onions.size == 2 }
            run(500)
            shot("E7CFrames")
            r.holdFor(2)
            r.duplicate()
            until("a copy") { r.frames().size == 8 && r.at == 4 }
            assertEquals(2, r.hold(r.current!!))
            r.delete()
            until("it is gone") { r.frames().size == 7 }
            e.undo()
            until("it is back") { r.frames().size == 8 }
            r.play()
            until("it plays") { r.shown != null && r.playedAt > 2 }
            r.stop()
            app.links.film(Film.Gif, r.beats(), r.rate)
            until("a GIF") { shelf.kept.any { it.extension == "gif" } }
            val reader = ImageIO.getImageReadersByFormatName("gif").next().apply { input = ImageIO.createImageInputStream(shelf.kept.last()) }
            assertEquals(8, reader.getNumImages(true))
            app.links.film(Film.Video, r.beats(), r.rate)
            until("a film", 60_000) { shelf.films.isNotEmpty() && app.busy == null }
            assertTrue(shelf.films[0].size >= 36)
            app.links.film(Film.Files, r.beats(), r.rate)
            until("files", 60_000) { app.busy == null }
            assertEquals(8, shelf.kept.count { it.extension == "png" })
            app.saveNow()
            until("saved") { e.saved }
            assertEquals(8, app.works!!.first().frames)
        }
        using(folder = folder) { app, _ ->
            app.openWork(app.works!!.first())
            until("its frames") { app.editor.reel.on && app.editor.reel.frames().size == 8 && app.editor.reel.small.size == 8 }
            assertEquals(2, app.editor.reel.notes.holds.size)
            assertEquals(2, app.editor.picture!!.layers.count { it.visible })
        }
    }

    @Test
    fun aFilterReachesEveryFrameOrOne() = using { app, _ ->
        photo(app)
        val e = app.editor
        val r = e.reel
        r.open(ReelTab.Frame)
        beam(app, 3)
        fun look(i: Int) = ByteArray(200 * 200 * 4).also {
            val id = JsonArray(listOf(JsonPrimitive(r.frames()[i].base.id)))
            e.engine.still(buildJsonObject { put("only", id); put("show", id) }, 200, it)
        }
        val before = (0..2).map { look(it).toList() }
        val steps = e.picture!!.history.size
        e.live("image.adjustments.invert", JsonObject(emptyMap()), true)
        until("inverted") { e.picture!!.history.size > steps }
        run(300)
        for (i in 0..2) assertNotEquals(before[i], look(i).toList(), "frame $i")
        e.undo()
        until("undone") { e.picture!!.history.size == steps }
        for (i in 0..2) assertEquals(before[i], look(i).toList(), "frame $i after undo")
        r.change { copy(all = false) }
        e.live("image.adjustments.invert", JsonObject(emptyMap()), true)
        until("inverted once") { e.picture!!.history.size > steps }
        assertEquals(listOf(true, true, false), (0..2).map { before[it] == look(it).toList() })
    }

    @Test
    fun aLayerStaysBehindOrInFront() = using { app, _ ->
        photo(app)
        val e = app.editor
        val r = e.reel
        r.open(ReelTab.Frame)
        beam(app, 3)
        val id = r.frames()[0].base.id
        r.pick(id)
        until("the first") { r.at == 0 }
        r.place(Place.Front)
        until("two frames") { r.frames().size == 2 && e.picture!!.layers.first().id == id }
        until("two seen and the photo") { e.picture!!.layers.count { it.visible } == 3 }
        assertEquals(Place.Front, r.placeInHand())
        r.place(Place.Front)
        until("three frames") { r.frames().size == 3 }
    }

    @Test
    fun aPictureGetsItsLayersBack() = using { app, _ ->
        app.create(CanvasSize("Test", 600, 400, 72), NewCanvas("Test", "rgb", 8, "white", "srgb", false))
        until("a new picture") { app.editor.picture?.width == 600 && app.editor.saved }
        val e = app.editor
        repeat(2) { e.command("layer.new.layer").join() }
        until("three layers") { e.picture!!.layers.size == 3 }
        e.reel.open(ReelTab.Frame)
        until("one frame shown") { e.picture!!.layers.count { it.visible } == 2 }
        e.reel.close()
        until("all shown") { e.picture!!.layers.all { it.visible } }
    }

    @Test
    fun theTimelineHoldsVideo() = using(density = 2f) { app, shelf ->
        photo(app, "lake")
        val e = app.editor
        app.links.timeline()
        until("the timeline") { e.reel.timeline?.duration == 180 }
        e.command("layer.videoLayers.newBlankVideoLayer")
        until("a video layer") { e.reel.videoLayers.size == 1 }
        e.reel.setTimeline { put("duration", 12) }
        until("shorter") { e.reel.timeline?.duration == 12 }
        drag(Offset(240f, 300f), Offset(560f, 200f))
        run(300)
        e.reel.scrub(6)
        until("the playhead") { e.reel.timeline?.current == 6 }
        run(600)
        shot("E7BVideo")
        app.links.film(Film.Video, e.reel.beats(), e.reel.rate)
        until("a film", 60_000) { shelf.films.isNotEmpty() && app.busy == null }
        assertEquals(12, shelf.films[0].size)
        assertTrue(!shelf.films[0][0].contentEquals(shelf.films[0][6]))
    }

    @Test
    fun theWorkIsReplayed() = using(density = 2f) { app, shelf ->
        photo(app)
        val e = app.editor
        e.command("layer.new.layer").join()
        repeat(6) { i -> drag(Offset(240f, 150f + i * 40), Offset(640f, 180f + i * 40)); run(900) }
        until("its pictures") { app.lapse.count >= 7 }
        val n = app.lapse.count
        e.undo()
        run(900)
        until("one less") { app.lapse.count <= n }
        app.replay()
        assertEquals(Screen.Replay, app.screen)
        run(500)
        shot("S11Replay")
        app.lapse.save()
        until("a film", 60_000) { shelf.films.isNotEmpty() && app.busy == null }
        assertTrue(shelf.films[0].size in 15..60)
    }

    @Test
    fun uprightItFits() = using(800, 1280, 2f) { app, _ ->
        photo(app)
        app.editor.reel.open(ReelTab.Frame)
        val r = app.editor.reel
        repeat(5) { i -> r.add(true); until("frame") { r.frames().size == i + 1 } }
        run(800)
        shot("G15Timeline")
    }
}
