package app.brushflow

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.IntRect
import app.brushflow.editor.ColourWay
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.PanelTab
import app.brushflow.editor.Tool
import app.brushflow.editor.colourOf
import app.brushflow.editor.hex
import app.brushflow.editor.inks
import app.brushflow.editor.lab
import app.brushflow.editor.ofInks
import app.brushflow.editor.ofLab
import app.brushflow.editor.recolour
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.put
import java.io.File
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** Every way to choose a colour, and the palettes. */
class ColourTest {
    init {
        loadEngine()
    }

    private fun editing(wide: Int = 1280, high: Int = 800, density: Float = 1f, play: suspend Stage.(Editor) -> Unit) = RustEngine().use { engine ->
        val e = Editor(engine, uiScope)
        val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {}, memory = { 1181116006L to 4294967296L })
        onStage(wide, high, density, { BrushFlowTheme(false) { EditorScreen(e, nowhere) } }) {
            run(100)
            e.open("/tmp/art/lake.png", "Lake at sunset").join()
            until("a picture") { e.picture != null && e.pages.shownFactor > 0 }
            e.tab = PanelTab.Colour
            e.pickColour(colourOf("#EBD8B7")!!)
            run(300)
            play(e)
        }
    }

    private suspend fun Stage.settle(e: Editor) {
        run(200)
        e.run {}.join()
        run(200)
    }

    private fun Editor.seen(x: Int, y: Int): List<Int> {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, x / 1024, y / 1024, 1024, IntRect(0, 0, 1024, 1024), out)
        return List(4) { out[(y % 1024 * 1024 + x % 1024) * 4 + it].toInt() and 255 }
    }

    @Test
    fun numbersComeBackAsTheSameColour() {
        for (hex in listOf("#EBD8B7", "#000000", "#FFFFFF", "#1040F0", "#7F7F7F")) {
            val c = colourOf(hex)!!
            assertEquals(hex.lowercase(), ofInks(c.inks()).hex.lowercase())
            assertEquals(hex.lowercase(), ofLab(c.lab()).hex.lowercase())
        }
        assertEquals(listOf(0, 8, 22, 8), colourOf("#EBD8B7")!!.inks().map { it.roundToInt() })
        assertEquals(listOf(53, 80, 67), Color.Red.lab().map { it.roundToInt() })
    }

    @Test
    fun palettesAreKeptByTheEngine() = editing { e ->
        e.newPalette(listOf(Color.Red, Color.Blue), "Mine")
        settle(e)
        assertEquals(2, e.palettes.getValue("Mine").size)
        e.pickColour(Color.Green)
        e.keepColour()
        settle(e)
        assertEquals(3, e.palettes.getValue("Mine").size)
        e.dropFromPalette(Color.Red)
        settle(e)
        assertEquals(listOf("#0000ff", "#00ff00"), e.palettes.getValue("Mine").map { it.hex.lowercase() })
        // A second one of the same name gets a number.
        e.newPalette(listOf(Color.Cyan), "Mine")
        settle(e)
        assertEquals("Mine 2", e.paletteName)
        e.renamePalette("Mine 2", "Sea")
        settle(e)
        assertEquals("Sea", e.paletteName)
        val file = File.createTempFile("swatches", ".ase")
        e.command("swatches.export") { put("path", file.path); put("group", "Sea") }
        settle(e)
        assertTrue(file.length() > 0)
        e.deletePalette("Sea")
        settle(e)
        assertTrue("Sea" !in e.palettes)
        e.importPalettes(file.path)
        settle(e)
        assertTrue(e.palettes.any { (n, c) -> "Sea" in n && c.size == 1 }, e.palettes.keys.toString())
        file.delete()
    }

    @Test
    fun paintedColoursAreRemembered() = editing { e ->
        e.pick(Tool.Brush)
        e.pickColour(Color.Red)
        run(100)
        drag(Offset(300f, 300f), Offset(500f, 340f))
        settle(e)
        e.pickColour(Color.Blue)
        drag(Offset(300f, 400f), Offset(500f, 440f))
        settle(e)
        assertEquals(listOf(Color.Blue, Color.Red), e.lately)
    }

    @Test
    fun aHarmonyTurnsAndRecolours() = editing { e ->
        e.colourWay = ColourWay.Harmony
        run(200)
        shot("colour-harmony-1")
        // The ring's middle stands in the middle of the panel.
        val middle = Offset(1095f, 339f)
        drag(middle + Offset(0f, -101f), middle + Offset(101f, 0f))
        run(100)
        // The nearest dot goes with the finger.
        assertTrue(abs(e.hsb.hue - 90) < 3, "${e.hsb.hue}")
        val before = e.seen(1500, 300)
        val steps = e.picture!!.history.size
        e.recolour()
        settle(e)
        val after = e.seen(1500, 300)
        assertNotEquals(before, after)
        assertEquals(steps + 1, e.picture!!.history.size)
        fun light(c: List<Int>) = .3 * c[0] + .59 * c[1] + .11 * c[2]
        assertTrue(abs(light(before) - light(after)) < 14, "$before $after")
        shot("colour-recoloured")
    }

    @Test
    fun screens() = editing(density = 2f) { e ->
        e.pick(Tool.PaintBucket)
        e.colourWay = ColourWay.Wheel
        run(200)
        shot("colour-wheel")
        e.colourWay = ColourWay.Values
        run(200)
        shot("colour-values")
        e.colourWay = ColourWay.Harmony
        run(200)
        shot("colour-harmony")
        e.colourWay = ColourWay.Swatches
        e.newPalette(null, "Lake palette")
        settle(e)
        run(200)
        shot("colour-swatches")
        drag(Offset(1100f, 700f), Offset(1100f, 200f))
        run(500)
        shot("colour-swatches-2")
        e.command("view.gamutWarning")
        settle(e)
        e.colourWay = ColourWay.Values
        run(500)
        shot("colour-gamut")
        assertTrue(e.picture!!.gamutWarning)
    }

    @Test
    fun uprightScreens() = editing(800, 1280, 2f) { e ->
        e.pick(Tool.Brush)
        for (w in ColourWay.entries.take(3)) {
            e.colourWay = w
            run(200)
            shot("colour-upright-${w.name.lowercase()}")
        }
    }
}
