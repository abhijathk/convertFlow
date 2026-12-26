package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.app.App
import app.brushflow.app.AppScreen
import app.brushflow.app.FolderFiles
import app.brushflow.app.Picked
import app.brushflow.editor.TextTask
import app.brushflow.editor.Tool
import app.brushflow.editor.writeAt
import app.brushflow.engine.RustEngine
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertTrue

class TextTest {
    init {
        loadEngine()
    }

    private fun using(wide: Int = 1280, high: Int = 800, play: suspend Stage.(App) -> Unit) = RustEngine().use { engine ->
        val folder = Files.createTempDirectory("brushflow").toFile()
        val app = App(engine, FolderFiles(folder, File(folder, "tmp")), FakeDevice(null), uiScope)
        onStage(wide, high, 1f, { AppScreen(app) }) {
            until("the gallery") { app.works != null }
            app.bring(Picked("/tmp/art/lake.png", "Lake.png"))
            until("the picture") { app.editor.picture != null && app.editor.saved }
            app.editor.pick(Tool.HorizontalType)
            app.editor.set { copy(size = 300f) }
            app.editor.writeAt(Offset(400f, 700f), false)
            until("text") { app.editor.task is TextTask }
            run(500)
            play(app)
        }
    }

    private suspend fun Stage.info(app: App): JsonObject {
        run(300)
        return app.editor.ask { app.editor.engine.command("type.info") }!!.jsonObject
    }

    @Test
    fun signsAndFeaturesReachTheText() = using { app ->
        val t = app.editor.task as TextTask
        t.tab = "Glyphs"
        run(600)
        shot("E34Glyphs")
        // The second sign of the first row, then Swash in the grid of features.
        tap(989f, 243f)
        until("a sign") { app.editor.picture!!.canUndo }
        val text = info(app).getValue("text").jsonPrimitive.content
        assertTrue(text.length == 5 && text.startsWith("Text"), text)
        for ((tab, name) in listOf("Paragraph" to "E33Para", "Styles" to "E33Styles", "Type" to "E32Text")) {
            t.tab = tab
            run(400)
            shot(name)
        }
    }

    @Test
    fun upright() = using(800, 1280) { app ->
        for (tab in listOf("Glyphs", "Paragraph")) {
            (app.editor.task as TextTask).tab = tab
            run(500)
            shot("text-upright-$tab")
        }
    }
}
