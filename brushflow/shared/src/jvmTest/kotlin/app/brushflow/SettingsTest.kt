package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.app.App
import app.brushflow.app.AppScreen
import app.brushflow.app.CanvasSize
import app.brushflow.app.FolderFiles
import app.brushflow.app.KeyMap
import app.brushflow.app.NewCanvas
import app.brushflow.app.Screen
import app.brushflow.app.SettingsPages
import app.brushflow.editor.Group
import app.brushflow.editor.Rest
import app.brushflow.editor.Tool
import app.brushflow.engine.RustEngine
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class SettingsTest {
    init {
        loadEngine()
    }

    private fun using(folder: File = Files.createTempDirectory("brushflow").toFile(), wide: Int = 1280, high: Int = 800, density: Float = 1f, file: File? = null, play: suspend Stage.(App) -> Unit) = RustEngine().use { engine ->
        val app = App(engine, FolderFiles(folder, File(folder, "tmp")), FakeDevice(file), uiScope)
        onStage(wide, high, density, { AppScreen(app) }) {
            until("the gallery") { app.works != null }
            play(app)
        }
    }

    private suspend fun Stage.start(app: App, w: Int = 600, h: Int = 400) {
        app.create(CanvasSize("Test", w, h, 72), NewCanvas("Test", "rgb", 8, "white", "srgb", false))
        until("a new picture") { app.editor.picture?.width == w && app.editor.saved }
    }

    @Test
    fun everyPageShows() {
        for ((wide, high, name) in listOf(Triple(1280, 800, "lying"), Triple(800, 1280, "upright"))) using(wide = wide, high = high) { app ->
            for (page in SettingsPages) {
                app.settings(page.name)
                run()
                shot("settings-$name-${page.name.filter(Char::isLetter)}")
            }
        }
    }

    @Test
    fun choicesReachTheEditorAndStay() {
        val folder = Files.createTempDirectory("brushflow").toFile()
        using(folder) { app ->
            start(app)
            app.habit { copy(narrowTools = true, toolsRight = true, hiddenGroups = setOf(Group.Smudge), rest = Rest.Nothing) }
            app.set { copy(textSize = 1.12f, workspace = "Painting", keys = mapOf("focus" to "Y")) }
            app.editor.prefs.put("performance.historyStates", kotlinx.serialization.json.JsonPrimitive(20))
            run()
            shot("settings-tools-right")
        }
        using(folder) { app ->
            assertTrue(app.settings.habits.narrowTools && Group.Smudge in app.editor.habits.hiddenGroups)
            // It was open when the app went away, so it is open again.
            until("the last picture") { app.screen == Screen.Editor && app.editor.picture?.width == 600 }
            assertEquals(20f, app.editor.prefs.number("performance.historyStates"))
            app.resetSettings()
            run()
            assertFalse(app.editor.habits.narrowTools)
            until("the engine's own number") { app.editor.prefs.number("performance.historyStates") == 50f }
        }
    }

    @Test
    fun keysWork() = using { app ->
        start(app)
        app.keys.press("E")
        assertEquals(Tool.Eraser, app.editor.tool)
        app.keys.press("B")
        val size = app.editor.of(app.editor.tool).size
        app.keys.press("]")
        assertTrue(app.editor.of(app.editor.tool).size > size)
        app.keys.press("Ctrl Shift N")
        until("a layer") { app.editor.picture!!.layers.size == 2 }
        app.keys.press("Ctrl E")
        until("one layer") { app.editor.picture!!.layers.size == 1 }
        app.keys.press("Ctrl Z")
        until("two layers again") { app.editor.picture!!.layers.size == 2 }
        // Keys given to something else leave what had them.
        assertEquals("Brush", app.keys.set("tool.Smudge", "B"))
        app.keys.press("B")
        assertEquals(Tool.Smudge, app.editor.tool)
        app.keys.save("Mine")
        app.keys.use("")
        app.keys.press("B")
        assertEquals(Tool.Brush, app.editor.tool)
        val known = app.keys.all.map { it.id }.toSet()
        assertEquals(emptyList<String>(), KeyMap.Start.keys.filter { it !in known })
    }

    @Test
    fun aHugePictureIsMadeToFit() = using { app ->
        app.editor.prefs.put("performance.memoryUsageMb", kotlinx.serialization.json.JsonPrimitive(256))
        until("the limit") { app.limitMb == 256 }
        app.create(CanvasSize("Big", 6000, 5000, 300), NewCanvas("Big", "rgb", 8, "white", "srgb", false))
        until("a smaller picture") { (app.editor.picture?.width ?: 9999) < 5700 }
        assertTrue(app.editor.picture!!.width.toLong() * app.editor.picture!!.height * 12 <= 256L shl 20)
    }

    @Test
    fun aFontIsAddedAndStays() {
        val font = File("/usr/share/fonts").walk().firstOrNull { it.extension == "ttf" } ?: return
        val folder = Files.createTempDirectory("brushflow").toFile()
        using(folder, file = font) { app ->
            app.add("brushflow.addFont") { copy(fonts = fonts + it) }
            until("the font") { app.settings.fonts.size == 1 }
            assertTrue(File(app.settings.fonts[0]).exists())
            app.add("plugin.install") { copy(plugins = plugins + it) }
            run()
            assertTrue(app.settings.plugins.isEmpty())
        }
    }
}
