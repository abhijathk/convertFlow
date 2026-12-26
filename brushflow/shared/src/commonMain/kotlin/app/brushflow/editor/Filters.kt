package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.brushflow.engine.Param
import app.brushflow.engine.paramsOf
import app.brushflow.engine.words
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.menu.MenuPages
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** What a filter works on. */
enum class Reachable { Layer, Selection, Brush }

/** Work whose result shows on the picture from commands that are taken back and run again with every change. */
abstract class LiveTask(protected val e: Editor, title: String, protected val id: String) : Task(title) {
    /** Off shows the picture as it was. */
    protected var preview by mutableStateOf(true)
    private val start = e.picture
    protected val hadSelection = start?.hasSelection == true
    protected var on by mutableStateOf(if (hadSelection) Reachable.Selection else Reachable.Layer)
    protected var opacity by mutableStateOf(100f)
    protected var mode by mutableStateOf("normal")

    /** On, the filter also changes where the layer is clear and where not, as PhotoCraft does. */
    protected var alpha by mutableStateOf(true)
    protected var keep by mutableStateOf(false)

    protected abstract fun params(): JsonObject

    /** Everything that has to run, as one step. */
    protected open fun steps(): List<Pair<String, JsonObject>> = buildList {
        val none = JsonObject(emptyMap())
        val wide = hadSelection && on != Reachable.Selection
        if (wide) add("select.deselect" to none)
        if (keep && start?.active?.kind != "Smart") add("filter.convertForSmartFilters" to none)
        val lock = !alpha && !keep && start?.active?.alphaLocked == false
        fun locked(v: Boolean) = add("layer.setProps" to buildJsonObject { put("locks", buildJsonObject { put("transparency", v) }) })
        if (lock) locked(true)
        add(id to params())
        if (opacity < 100 || mode != "normal") add(
            if (keep || start?.active?.kind == "Smart") "layer.smartFilter.blendingOptions" to buildJsonObject { put("blend", words(mode)); put("opacity", opacity / 100) }
            else "edit.fade" to buildJsonObject { put("opacity", opacity.roundToInt()); put("mode", mode) },
        )
        if (lock) locked(false)
        if (wide) add("select.reselect" to none)
    }

    protected open fun show() {
        if (preview) e.live(steps()) else e.dropLive()
    }

    override fun finish() {
        if (on != Reachable.Brush) return e.live(steps(), true)
        e.dropLive()
        val none = JsonObject(emptyMap())
        // The filtered copy lies on top, hidden until the brush brings it out.
        val back = e.picture?.activeLayer
        e.run {
            e.together(listOf("layer.duplicate" to none) + steps() + ("layer.layerMask.hideAll" to none))
            val made = e.engine.inspect()?.activeLayer
            if (made != null && made != back) e.maskInHand(made, true)
        }
        e.paintsIn = true
        e.pick(Tool.Brush)
        e.say("Paint where you want it")
    }

    override fun cancel() {
        e.dropLive()
    }

    @Composable
    protected fun Blend() {
        Heading("Blend")
        Pairs(
            { m -> ChoicePicker("Blend mode", mode, FadeModes, m) { mode = it; show() } },
            { m -> NumberField("Opacity", opacity, m, "%") { opacity = it.coerceIn(0f, 100f); show() } },
        )
    }

    @Composable
    protected fun Looks() {
        Toggle("Preview", preview) { preview = it; show() }
        Toggle("Live filter: change it later", keep) { keep = it; if (it && on == Reachable.Brush) on = Reachable.Layer; show() }
        Toggle("Affect alpha", alpha, enabled = !keep) { alpha = it; show() }
    }

    @Composable
    protected fun Brushes() {
        Heading("Paint it on with")
        val now = e.of(Tool.Brush).brush
        Grid(BrushShelves[0].second, 2) { b, m ->
            BrushCell(b, on == Reachable.Brush && b.preset == now, m) {
                e.set(Tool.Brush) { copy(brush = b.preset, edits = JsonObject(emptyMap())) }
                on = Reachable.Brush
                keep = false
            }
        }
    }

    @Composable
    protected fun RowScope.PaintOn(part: Modifier = Modifier) = Choice("Paint it on", part, on = on == Reachable.Brush, side = 13.dp) {
        on = if (on == Reachable.Brush) (if (hadSelection) Reachable.Selection else Reachable.Layer) else Reachable.Brush
        if (on == Reachable.Brush) keep = false
        show()
    }

    @Composable
    override fun ColumnScope.Under(e: Editor) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        PaintOn(Modifier.weight(1f))
        Choice("Cancel", Modifier.weight(1f)) { e.cancelTask() }
        Choice(done, Modifier.weight(1f), on = true) { e.finishTask() }
    }
}

val FadeModes = listOf(
    "normal", "dissolve", "darken", "multiply", "colorBurn", "linearBurn", "darkerColor", "lighten", "screen", "colorDodge", "linearDodge", "lighterColor", "overlay",
    "softLight", "hardLight", "vividLight", "linearLight", "pinLight", "hardMix", "difference", "exclusion", "subtract", "divide", "hue", "saturation", "color", "luminosity",
)

/** Values of a filter that say a place on the picture, in parts of its size. */
private val Places = listOf("centerX" to "centerY", "lightX" to "lightY", "targetX" to "targetY", "startX" to "startY", "endX" to "endY", "x" to "y")

/** One filter or direct adjustment: slide on the picture, use the sliders, or paint it on. */
class FilterTask(e: Editor, title: String, id: String, private val all: List<Param>) : LiveTask(e, title, id) {
    private val kind = id.substringAfterLast('.')
    private val own = kind in Own
    private val knobs = Knobs(kind, JsonObject(resets(kind) + if (kind == "replaceColor") mapOf("color" to JsonPrimitive(e.colour.hex)) else emptyMap())) { _, _ -> show() }
    private val view = FormView()
    private val form = FormState()
    private val numbers = all.filterIsInstance<Param.Number>()
    private val places = Places.filter { (x, y) -> numbers.any { it.name == x && it.to == 1f } && numbers.any { it.name == y } }
    private var held: Pair<String, String>? = null

    /** The first number is the one that matters most. */
    private val lead = numbers.firstOrNull { it.name != "seed" && places.none { (x, y) -> it.name == x || it.name == y } }
    private val leadCurve = lead?.let(::curveOf) ?: 1f

    val slide = if (own || lead == null) Slide({ title }, { opacity }, 0f..100f) { v, _ -> opacity = v.roundToInt().toFloat(); show() }
    else {
        val range = lead.from..lead.to
        fun part(v: Float) = "${(((v - lead.from) / (lead.to - lead.from)).pow(1 / leadCurve) * 100).roundToInt()}%"
        Slide({ title }, { form.now(lead.name)?.floatOrNull ?: lead.start }, range, leadCurve, ::part) { v, _ -> form.values += lead.name to lead.value(v); show() }
    }

    init {
        show()
    }

    private fun Float.pow(by: Float) = if (this <= 0) 0f else kotlin.math.exp(kotlin.math.ln(this) * by)

    override fun params() = JsonObject(if (own) knobs.own + (if (kind == "replaceColor") mapOf("color" to knobs.now.getValue("color")) else emptyMap()) else form.values)

    private fun place(p: Pair<String, String>): Offset {
        fun at(name: String) = form.now(name)?.floatOrNull ?: numbers.first { it.name == name }.start
        return Offset(at(p.first) * e.view.picture.width, at(p.second) * e.view.picture.height)
    }

    override fun down(e: Editor, at: Offset, reach: Float): Boolean {
        held = places.minByOrNull { (e.view.toScreen(place(it)) - at).getDistance() }?.takeIf { (e.view.toScreen(place(it)) - at).getDistance() < reach * 1.5f }
        return held != null || slide.down(e, at, reach)
    }

    override fun move(e: Editor, to: Offset) {
        val h = held ?: return slide.move(e, to)
        val p = e.view.toPicture(to)
        form.values = form.values + (h.first to JsonPrimitive((p.x / e.view.picture.width).coerceIn(0f, 1f))) + (h.second to JsonPrimitive((p.y / e.view.picture.height).coerceIn(0f, 1f)))
        show()
    }

    override fun up(e: Editor) {
        if (held == null) slide.up(e)
        held = null
    }

    override fun DrawScope.over(e: Editor) {
        val all = places.map { e.view.toScreen(place(it)) }
        if (all.size == 2) drawLine(HandleYellow, all[0], all[1], 2.dp.toPx())
        for (o in all) knob(o)
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        if (!own && all.isEmpty()) Label("Nothing to set here. The bar below says how strong it is.", colour = LocalPalette.current.secondary, lines = 3)
        else Label(if (places.isNotEmpty()) "Drag the round handles on the picture, or slide beside them." else "Slide one finger left or right on the picture, or use the slider.", colour = LocalPalette.current.secondary, lines = 3, more = { copy(lineHeight = androidx.compose.ui.unit.TextUnit(20f, androidx.compose.ui.unit.TextUnitType.Sp)) })
        if (own) knobs.Form(e, view, id) else ParamForm(all.filter { p -> p.name != "seed" && places.none { (x, y) -> p.name == x || p.name == y } }, form) { _, _ -> show() }
        if (all.any { it.name == "seed" }) Choice("Another draw", Modifier.fillMaxWidth()) { form.values += "seed" to JsonPrimitive(kotlin.random.Random.nextInt(1, 1_000_000)); show() }
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        Looks()
        Blend()
        Brushes()
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        if (!e.panelShown) {
            ParamForm(numbers.filter { it.name != "seed" }.take(3), form, Modifier.weight(1f)) { _, _ -> show() }
            PaintOn()
            return
        }
        Choice("Whole layer", on = on == Reachable.Layer, side = 13.dp) { on = Reachable.Layer; show() }
        PaintOn()
        Choice("Selection only", on = on == Reachable.Selection, enabled = hadSelection, side = 13.dp) { on = Reachable.Selection; show() }
        ValueSlider("Opacity", opacity, 0f..100f, Modifier.weight(1f)) { opacity = it.roundToInt().toFloat(); show() }
    }

    companion object {
        private val Own = setOf("shadowsHighlights", "hdrToning", "replaceColor", "matchColor", "levels", "curves", "hueSaturation", "colorBalance", "blackWhite", "channelMixer", "selectiveColor",
            "gradientMap", "brightnessContrast", "exposure", "vibrance", "photoFilter", "colorLookup", "posterize", "threshold")
        private val hidden = setOf("layer", "document", "name", "path", "dir")

        /** The task for a filter or a direct adjustment. */
        fun of(e: Editor, title: String, id: String) = FilterTask(e, title, id, paramsOf(e.describe(id)).filter { it.name !in hidden })
        fun takes(id: String) = (id.startsWith("filter.") || id.startsWith("image.adjustments.")) && id !in setOf("filter.lastFilter", "filter.convertForSmartFilters")
    }
}

// --- the filter browser ---

private class Painted(val key: String, val name: String)

/** The filters that turn a picture into a drawing or painting, by group. */
private val Gallery = listOf(
    "Artistic" to listOf(
        Painted("coloredPencil", "Colour Pencil"), Painted("cutout", "Paper Cutout"), Painted("dryBrush", "Dry Paint"), Painted("filmGrain", "Grain Film"), Painted("fresco", "Wall Paint"),
        Painted("neonGlow", "Neon Light"), Painted("paintDaubs", "Paint Dabs"), Painted("paletteKnife", "Knife Paint"), Painted("plasticWrap", "Cling Wrap"), Painted("posterEdges", "Poster Outline"),
        Painted("roughPastels", "Rough Chalk"), Painted("watercolor", "Water Paint"), Painted("smudgeStick", "Smudged Stick"), Painted("sponge", "Sponge Paint"), Painted("underpainting", "First Coat"),
    ),
    "Strokes" to listOf(
        Painted("accentedEdges", "Bright Outline"), Painted("angledStrokes", "Slanted Strokes"), Painted("crosshatch", "Cross Strokes"), Painted("darkStrokes", "Dark Lines"),
        Painted("inkOutlines", "Ink Lines"), Painted("spatter", "Spattered"), Painted("sprayedStrokes", "Spray Lines"), Painted("sumiE", "Rice Paper Ink"),
    ),
    "Distort" to listOf(Painted("diffuseGlow", "Soft Glow"), Painted("glass", "Behind Glass"), Painted("oceanRipple", "Sea Ripples")),
    "Sketch" to listOf(
        Painted("basRelief", "Low Relief"), Painted("chalkCharcoal", "Chalk and Coal"), Painted("charcoal", "Charcoal Lines"), Painted("chrome", "Polished Metal"), Painted("conteCrayon", "Hard Crayon"),
        Painted("graphicPen", "Fine Pen"), Painted("halftonePattern", "Print Dots"), Painted("notePaper", "Handmade Paper"), Painted("photocopy", "Copier"), Painted("plaster", "Wet Plaster"),
        Painted("reticulation", "Cracked Film"), Painted("stamp", "Rubber Stamp"), Painted("tornEdges", "Torn Paper"), Painted("waterPaper", "Damp Paper"),
    ),
    "Stylise" to listOf(Painted("glowingEdges", "Glowing Lines")),
    "Texture" to listOf(
        Painted("craquelure", "Cracked Paint"), Painted("grain", "Film Texture"), Painted("mosaicTiles", "Floor Tiles"), Painted("patchwork", "Patchwork Squares"),
        Painted("stainedGlass", "Coloured Glass"), Painted("texturizer", "Canvas Texture"),
    ),
)

/** Painted looks with a small picture of each, stacked on one another. */
class GalleryTask(e: Editor) : LiveTask(e, "Filter Browser", "filter.filterGallery") {
    private class Effect(val look: Painted) {
        val form = FormState()
        var visible by mutableStateOf(true)
    }

    private var group by mutableStateOf(Gallery[0].first)
    private val stack = mutableStateListOf(Effect(Gallery[0].second[0]))
    private var at by mutableStateOf(0)
    private val opened = "${e.picture?.name} ${e.picture?.revision}"
    private var paper by mutableStateOf("White")
    private val now get() = stack.getOrNull(at)
    private fun spec(k: String) = paramsOf(e.describe("filter.gallery.$k"))

    init {
        // The small pictures show the photo as it is now, not with the look that comes over it.
        e.samples.keys.removeAll { it.startsWith("look ") }
        e.run { e.engine.pad(buildJsonObject { put("photo", opened) }, 8, 8, ByteArray(256)) }
        show()
    }

    override fun params() = buildJsonObject {
        // The lowest row works first.
        put("effects", JsonArray(stack.asReversed().map { f -> buildJsonObject { put("filter", f.look.key); put("params", JsonObject(f.form.values)); put("visible", f.visible) } }))
        put("foreground", e.colour.hex)
        put("background", when (paper) { "White" -> "#ffffff"; "Black" -> "#000000"; else -> e.colours[(e.colourAt + 1) % e.colours.size].hex })
    }

    override fun show() = if (stack.any { it.visible }) super.show() else e.dropLive().let {}

    private fun use(p: Painted) {
        if (now?.look === p) return
        if (stack.isEmpty()) stack += Effect(p) else stack[at] = Effect(p)
        show()
    }

    private val slide = Slide({ now?.look?.name.orEmpty() }, { lead()?.let { (s, f) -> f.now(s.name)?.floatOrNull ?: s.start }?.let { v -> lead()!!.first.let { (v - it.from) / (it.to - it.from) * 100 } } ?: 0f }, 0f..100f) { v, _ ->
        lead()?.let { (s, f) -> f.values += s.name to s.value(s.from + (s.to - s.from) * v / 100); show() }
    }

    private fun lead() = now?.let { f -> spec(f.look.key).filterIsInstance<Param.Number>().firstOrNull()?.let { it to f.form } }

    /** What the finger slides, for the pill over the picture. */
    val sliding get() = slide

    override fun down(e: Editor, at: Offset, reach: Float) = slide.down(e, at, reach)
    override fun move(e: Editor, to: Offset) = slide.move(e, to)
    override fun up(e: Editor) = slide.up(e)

    @Composable
    private fun Groups() = Grid(Gallery, 3) { (name, _), m -> Choice(name, m, on = name == group, side = 2.dp) { group = name } }

    @Composable
    private fun Cells() {
        val p = LocalPalette.current
        Grid(Gallery.first { it.first == group }.second, 3) { f, m ->
            val on = now?.look === f
            Column(m.clip(RoundedCornerShape(12.dp)).background(if (on) p.accent else p.control).tap(f.name) { use(f) }) {
                val picture = e.sample("look ${f.key} $opened", 192, 84, "filter.gallery.${f.key}" to JsonObject(emptyMap()), photo = opened)
                Box(Modifier.fillMaxWidth().height(42.dp).background(p.track)) { if (picture != null) Image(picture, null, Modifier.fillMaxWidth().height(42.dp), contentScale = ContentScale.Crop) }
                Box(Modifier.fillMaxWidth().heightIn(min = 26.dp), Alignment.Center) { Label(f.name, size = 12, weight = FontWeight.SemiBold, colour = if (on) p.onAccent else p.text, align = TextAlign.Center) }
            }
        }
    }

    /** Many looks draw with the colour in hand on paper of another. */
    @Composable
    private fun Paper() = ChoicePicker("Paper", paper, listOf("White", "Black", "Next colour"), Modifier.fillMaxWidth(), { it }) { paper = it; show() }

    @Composable
    private fun Stack() {
        val p = LocalPalette.current
        Heading("Stack of effects")
        Close {
            stack.forEachIndexed { i, f ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (i == at) p.selectedRow else p.panel).tap(f.look.name) { at = i; group = Gallery.first { g -> f.look in g.second }.first }.padding(start = 10.dp, top = 5.dp, bottom = 5.dp),
                    Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(44.dp, 38.dp).clip(RoundedCornerShape(10.dp)).background(p.control), Alignment.Center) { LineIcon(Lines.Pencil, p.text, 18.dp) }
                    Column(Modifier.weight(1f)) {
                        Label(f.look.name, weight = FontWeight.SemiBold)
                        val values = spec(f.look.key).filterIsInstance<Param.Number>().map { s -> (f.form.now(s.name)?.floatOrNull ?: s.start).roundToInt() }
                        Label(values.joinToString(" · "), size = 13, colour = p.secondary)
                    }
                    IconButton(if (f.visible) Lines.Eye else Lines.EyeOff, if (f.visible) "Hide ${f.look.name}" else "Show ${f.look.name}") { f.visible = !f.visible; show() }
                }
            }
        }
        Acts(
            3,
            Act("New effect", stack.size < 16) { now?.let { f -> stack.add(at, Effect(f.look).also { it.form.values = f.form.values }); show() } },
            Act(if (now?.visible == false) "Show" else "Hide", now != null) { now?.let { it.visible = !it.visible; show() } },
            Act("Delete", stack.size > 1) { stack.removeAt(at); at = at.coerceAtMost(stack.lastIndex); show() },
        )
        if (stack.size > 1) Acts(2, Act("Move up", at > 0) { stack.add(at - 1, stack.removeAt(at)); at--; show() }, Act("Move down", at < stack.lastIndex) { stack.add(at + 1, stack.removeAt(at)); at++; show() })
    }

    @Composable
    private fun Values(numbers: Boolean, part: Modifier = Modifier) {
        val f = now ?: return
        val all = spec(f.look.key)
        ParamForm(if (numbers) all.filterIsInstance<Param.Number>().take(3) else all.drop(0).filter { it !is Param.Number || it !in all.filterIsInstance<Param.Number>().take(3) }, f.form, part) { _, _ -> show() }
    }

    @Composable
    override fun ColumnScope.Side(e: Editor) {
        if (LocalUpright.current) return Cells()
        Groups()
        Cells()
        Stack()
        Values(false)
        Paper()
        Blend()
    }

    @Composable
    override fun ColumnScope.More(e: Editor) {
        if (LocalUpright.current) {
            Groups()
            Values(true, Modifier.fillMaxWidth())
            Values(false)
            Paper()
            Stack()
            Blend()
        }
        Looks()
    }

    @Composable
    override fun RowScope.Bar(e: Editor) {
        Values(true, Modifier.weight(1f))
        PaintOn()
    }
}

// --- every filter ---

/** All filters on one page, by group. */
private val FilterPage = listOf(
    listOf("Blur" to "filter.blur", "Focus Blurs" to "filter.blurGallery"), listOf("Distort" to "filter.distort", "Noise" to "filter.noise"),
    listOf("Pixelate" to "filter.pixelate", "Render" to "filter.render"), listOf("Sharpen" to "filter.sharpen", "Stylise" to "filter.stylize"),
    listOf("Other" to "filter.other", "Video" to "filter.video", "Whole screen" to ""),
)
private val WholeScreen = listOf(
    "filter.filterGallery", "filter.cameraRaw", "filter.adaptiveWideAngle", "filter.lensCorrection", "filter.liquify", "filter.vanishingPoint", "filter.convertForSmartFilters", "filter.lastFilter", "edit.fade", "plugin.install",
)

@Composable
fun EveryFilter(e: Editor, modifier: Modifier = Modifier) {
    val names = remember { MenuPages.filter { it.menu == "Filter" }.flatMap { it.sections }.flatMap { it.items }.map { it.name to it.id } }
    val p = LocalPalette.current
    val upright = LocalUpright.current
    fun items(start: String) = if (start.isEmpty()) WholeScreen.map { id -> names.firstOrNull { it.second == id } ?: (words(id.substringAfterLast('.')) to id) } else names.filter { it.second.startsWith("$start.") }
    @Composable
    fun part(title: String, start: String, columns: Int) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Heading(title)
        Grid(items(start), columns, 5.dp) { (name, id), m -> Choice(name, m, on = id == e.lastFilter, size = 13, side = 5.dp) { e.everyFilter = false; e.menu(id) } }
    }
    Row(modifier.clip(RoundedCornerShape(23.dp)).background(p.panel).padding(14.dp), Arrangement.spacedBy(12.dp)) {
        if (upright) Column(Modifier.fillMaxWidth().scrolls(), Arrangement.spacedBy(12.dp)) { for ((t, s) in FilterPage.flatten()) part(t, s, 6) }
        else for (column in FilterPage) Column(Modifier.weight(1f).scrolls(), Arrangement.spacedBy(9.dp)) { for ((t, s) in column) part(t, s, 2) }
    }
}
