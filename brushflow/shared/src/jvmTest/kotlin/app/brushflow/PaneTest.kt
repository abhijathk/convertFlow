package app.brushflow

import androidx.compose.ui.geometry.Offset
import app.brushflow.editor.Editor
import app.brushflow.editor.EditorLinks
import app.brushflow.editor.EditorScreen
import app.brushflow.editor.Key
import app.brushflow.editor.Makes
import app.brushflow.editor.Pane
import app.brushflow.editor.Tool
import app.brushflow.editor.show
import app.brushflow.engine.RustEngine
import app.brushflow.ui.BrushFlowTheme
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.add
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** The panels beside the everyday ones. */
class PaneTest {
    init {
        loadEngine()
    }

    private val nowhere = EditorLinks({}, {}, {}, {}, {}, {}, {}, memory = { 1181116006L to 4294967296L })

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

    /** What a page of the picture shows at a place, the channels' eyes included. */
    private fun Editor.seen(x: Int, y: Int): List<Int> {
        val out = ByteArray(1024 * 1024 * 4)
        engine.renderPage(1, 0, 0, 1024, androidx.compose.ui.unit.IntRect(0, 0, 1024, 1024), out)
        return List(4) { out[(y * 1024 + x) * 4 + it].toInt() and 255 }
    }

    @Test
    fun channelsAndTheQuickMaskShow() = editing { e ->
        e.command("shape.create") { put("kind", "rect"); putJsonArray("rect") { add(0); add(0); add(300); add(400) }; put("fill", "#ff0000") }
        settle(e)
        e.show(Pane.Channels)
        settle(e)
        e.command("channel.target") { put("channel", "red") }
        settle(e)
        assertEquals(listOf(255, 255, 255, 255), e.seen(100, 100))
        e.command("channel.target") { put("channel", "green") }
        settle(e)
        assertEquals(listOf(0, 0, 0, 255), e.seen(100, 100))
        e.command("channel.target") { put("channel", "composite") }
        settle(e)
        assertEquals(listOf(255, 0, 0, 255), e.seen(100, 100))
        // A selection kept as a channel comes back as one.
        e.command("select.rect") { put("x", 100); put("y", 100); put("width", 50); put("height", 50) }
        e.command("select.saveSelection") { put("name", "Box") }
        e.command("select.deselect")
        settle(e)
        e.command("channel.target") { put("channel", 0) }
        settle(e)
        assertEquals(255, e.seen(120, 120)[0])
        assertEquals(0, e.seen(300, 300)[0])
        e.command("channel.target") { put("channel", "composite") }
        e.command("select.editInQuickMaskMode") { put("on", true) }
        settle(e)
        e.set(Tool.Brush) { copy(size = 60f, opacity = 100f, smoothing = 0f) }
        e.paintsIn = false
        drag(e.on(400f, 200f), e.on(500f, 200f))
        settle(e)
        shot("quickmask")
        // The mask lies over the white half as a tint.
        val tint = e.seen(450, 200)
        assertTrue(tint[0] > tint[1] + 60, "$tint")
        assertEquals(listOf(255, 255, 255, 255), e.seen(450, 380))
    }

    @Test
    fun historyGoesBothWaysAndActionsPlay() = editing { e ->
        repeat(3) { e.command("layer.new.layer") }
        settle(e)
        e.show(Pane.History)
        settle(e)
        assertEquals(4, e.picture!!.historySelection.rows.size)
        e.command("history.selectState") { put("state", 1) }
        settle(e)
        assertEquals(2, e.picture!!.layers.size)
        assertEquals(4, e.picture!!.historySelection.rows.size)
        assertEquals(1, e.picture!!.historySelection.rows.indexOfFirst { it.current })
        e.show(Pane.Actions)
        e.command("layer.select") { put("layer", e.picture!!.layers.last().id) }
        e.command("actions.record") { put("name", "Turn over") }
        e.command("image.adjustments.invert") {}
        e.command("actions.stop")
        settle(e)
        assertEquals(0, e.engine.colourAt(5, 5)!! and 0xFFFFFF)
        e.command("actions.play") { put("action", "Turn over") }
        settle(e)
        shot("actions")
        assertEquals(0xFFFFFF, e.engine.colourAt(5, 5)!! and 0xFFFFFF)
    }

    @Test
    fun heldKeysChangeTheNextTouch() = editing { e ->
        e.pick(Tool.RectangularMarquee)
        drag(e.on(50f, 50f), e.on(150f, 150f))
        settle(e)
        e.keys.tap(Key.Shift)
        drag(e.on(200f, 50f), e.on(300f, 150f))
        settle(e)
        assertTrue(Key.Shift !in e.keys)
        val b = e.picture!!.selectionBounds!!
        assertEquals(250.0, b[2] - (if (b[2] > 280) b[0] else 0.0), 6.0)
        e.command("select.deselect")
        e.pick(Tool.Brush)
        e.set(Tool.Brush) { copy(size = 20f, opacity = 100f, smoothing = 0f, taper = taper.copy(start = 0f, end = 0f)) }
        tap(e.on(100f, 300f).x, e.on(100f, 300f).y)
        settle(e)
        e.keys.tap(Key.Shift)
        tap(e.on(500f, 300f).x, e.on(500f, 300f).y)
        settle(e)
        assertNotEquals(0xFFFFFF, e.engine.colourAt(300, 300)!! and 0xFFFFFF)
        e.keys.tap(Key.Alt)
        tap(e.on(300f, 200f).x, e.on(300f, 200f).y)
        settle(e)
        assertEquals(androidx.compose.ui.graphics.Color.White, e.colour)
    }

    @Test
    fun everyPanelOpens() = editing { e ->
        e.command("shape.create") { put("kind", "rect"); putJsonArray("rect") { add(50); add(50); add(200); add(100) }; put("fill", "#2f8f94") }
        e.command("notes.add") { put("x", 300); put("y", 200); put("text", "Fix the horizon line") }
        e.command("view.colorSamplers.add") { put("x", 100); put("y", 100) }
        e.command("count.add") { put("x", 400); put("y", 100) }
        e.command("image.analysis.recordMeasurements") { put("source", "count") }
        e.command("layerComp.new") { put("name", "Warm version") }
        settle(e)
        for (p in Pane.entries) {
            e.show(p)
            settle(e)
            run(300)
            shot("pane-${p.name}")
            assertEquals(null, e.note.takeIf { it != "Shapes" }, "$p")
        }
    }

    @Test
    fun beside() {
        for ((name, light, upright) in listOf(Triple("", false, false), Triple("-light", true, false), Triple("-upright", false, true)))
            editing(if (upright) 800 else 1280, if (upright) 1280 else 800, 2f, light) { e ->
                e.open("/tmp/art/lake.png", "Lake at sunset.png").join()
                until("the picture") { e.picture?.width == 3000 && e.pages.shownFactor > 0 }
                e.pick(Tool.RectangularMarquee)
                for ((p, board) in listOf(Pane.Channels to "E73Channels", Pane.Navigator to "E75Info", Pane.History to "E76History", Pane.Actions to "E77Actions", Pane.Paths to "E74Paths")) {
                    if (p == Pane.History) { e.pick(Tool.Brush); for (id in listOf("layer.new.layer", "layer.new.layer", "layer.duplicate")) e.command(id); settle(e); e.undo() }
                    if (p == Pane.Actions) { e.command("actions.reset") { put("confirm", true); put("mode", "replace") }; e.pick(Tool.Hand) }
                    if (p == Pane.Paths) {
                        for (n in listOf("Hill outline", null)) e.command("path.set") {
                            if (n != null) { put("name", n); put("saved", true) }
                            put("path", kotlinx.serialization.json.Json.parseToJsonElement("""{"subpaths":[{"closed":false,"op":"combine","knots":[{"anchor":[0,1500],"in":[0,1500],"out":[600,1300],"smooth":true},{"anchor":[1100,1600],"in":[900,1500],"out":[1400,1750],"smooth":true},{"anchor":[1950,2000],"in":[1800,1950],"out":[1950,2000],"smooth":true}]}]}"""))
                        }
                    }
                    e.show(p)
                    settle(e)
                    run(300)
                    if (p == Pane.Paths) { e.shape.path = "Hill outline"; e.shape.saved = true; settle(e) }
                    shot(board + name)
                }
            }
    }
}
