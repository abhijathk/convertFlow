package app.brushflow.menu

import app.brushflow.editor.newFrame
import app.brushflow.editor.Cut
import app.brushflow.editor.FilterTask
import app.brushflow.editor.FluidTask
import app.brushflow.editor.GalleryTask
import app.brushflow.editor.GridTask
import app.brushflow.editor.LayerTab
import app.brushflow.editor.OptionTasks
import app.brushflow.editor.LensTask
import app.brushflow.editor.RawTask
import app.brushflow.editor.WideTask
import app.brushflow.editor.RefineTask
import app.brushflow.editor.perspectiveWarp
import app.brushflow.editor.puppet
import app.brushflow.editor.warp
import app.brushflow.editor.CommandTask
import app.brushflow.editor.Editor
import app.brushflow.editor.Fx
import app.brushflow.editor.GuideKind
import app.brushflow.editor.BrushTab
import app.brushflow.editor.Pane
import app.brushflow.editor.PanelTab
import app.brushflow.editor.hasBrush
import app.brushflow.editor.show
import app.brushflow.editor.StyleTask
import app.brushflow.app.FileJob
import app.brushflow.editor.TextTask
import app.brushflow.editor.Tool
import app.brushflow.editor.one
import app.brushflow.editor.transform
import app.brushflow.util.nowMillis
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

class MenuItem(val name: String, val id: String, val menu: String, val section: String) {
    /** Something PhotoCraft does not have. */
    val new get() = section == NEW
}

class MenuSection(val title: String, val items: List<MenuItem>)
class MenuPage(val menu: String, val title: String, val sections: List<MenuSection>)

private const val NEW = "New in brushFlow"

/** Every menu page of the design, in its order. */
val MenuPages: List<MenuPage> by lazy {
    val pages = mutableListOf<MenuPage>()
    var menu = ""
    var page = ""
    var title = ""
    var sections = mutableListOf<MenuSection>()
    var items = mutableListOf<MenuItem>()
    fun endSection() {
        if (items.isNotEmpty()) sections += MenuSection(title, items)
        items = mutableListOf()
    }
    fun endPage() {
        endSection()
        if (sections.isNotEmpty()) pages += MenuPage(menu, page, sections)
        sections = mutableListOf()
    }
    for (l in MENU_DATA.trim().lines()) when {
        l.startsWith("= ") -> {
            endPage()
            menu = l.drop(2).substringBefore('/')
            page = l.substringAfter('/')
        }
        l.startsWith("# ") -> {
            endSection()
            title = l.drop(2)
        }
        else -> items += MenuItem(l.substringBefore('|'), l.substringAfter('|'), menu, title)
    }
    endPage()
    pages
}

val MenuNames get() = MenuPages.map { it.menu }.distinct()

/** What menu items do that the app and not the engine takes care of. */
class AppActions(
    val new: () -> Unit,
    val newAnimation: () -> Unit,
    val open: () -> Unit,
    val takePhoto: () -> Unit,
    val gallery: () -> Unit,
    val save: () -> Unit,
    val saveAs: () -> Unit,
    val export: () -> Unit,
    val share: () -> Unit,
    val search: () -> Unit,
    val settings: (page: String) -> Unit,
    /** Null starts the chosen workspace afresh. */
    val workspace: (name: String?) -> Unit,
    val lock: () -> Unit,
    val quickExport: () -> Unit,
    val job: (FileJob) -> Unit,
    /** Runs a command that makes several pictures of the open one. */
    val split: (id: String) -> Unit,
    val timeline: () -> Unit,
    val replay: () -> Unit,
    /** Menu items the user does not want to see. */
    val hidden: (key: String) -> Boolean,
    val theme: (String) -> Unit,
    /** Asks for a picture and gives its path. */
    val pick: ((path: String) -> Unit) -> Unit,
    /** Runs a command that writes files into a folder, then keeps what it wrote. */
    val filesFrom: (name: String, id: String) -> Unit,
)

/** Runs menu items, each the way it needs: at once, with a panel of settings, or through the app. */
class MenuRunner(private val e: Editor, private val app: AppActions) {
    private val panels = mapOf(
        "layers" to PanelTab.Layers, "color" to PanelTab.Colour, "swatches" to PanelTab.Colour, "brushes" to PanelTab.Brushes,
        "adjustments" to PanelTab.Adjust,
    )
    private val panes = mapOf(
        "channels" to Pane.Channels, "paths" to Pane.Paths, "info" to Pane.Info, "navigator" to Pane.Navigator, "history" to Pane.History,
        "actions" to Pane.Actions, "layerComps" to Pane.Comps, "patterns" to Pane.Patterns, "styles" to Pane.Styles,
        "characterStyles" to Pane.CharacterStyles, "paragraphStyles" to Pane.ParagraphStyles, "cloneSource" to Pane.CloneSource,
        "properties" to Pane.Properties, "histogram" to Pane.Histogram, "notes" to Pane.Notes, "measurementLog" to Pane.Measures,
        "modifierKeys" to Pane.Keys, "contextualTaskBar" to Pane.NextSteps,
    )

    private val own: Map<String, () -> Unit> = buildMap {
        put("file.new", app.new)
        put("file.open", app.open)
        put("Open Recent", app.gallery)
        put("file.close", app.gallery)
        put("file.closeAll", app.gallery)
        put("file.exit", app.gallery)
        put("file.save", app.save)
        put("file.saveAll", app.save)
        put("file.saveAs", app.saveAs)
        put("file.saveACopy", app.saveAs)
        put("file.printOneCopy") { e.links?.print?.invoke(JsonObject(emptyMap())) }
        put("file.export.exportAs", app.export)
        put("file.export.quickExportAsPng", app.quickExport)
        put("file.export.exportPreferences") { app.settings("Export") }
        put("file.export.shareJpg", app.share)
        put("New animation", app.newAnimation)
        put("Take a photo", app.takePhoto)
        put("New from Clipboard") { e.command("file.newFromClipboard") }
        put("edit.search", app.search)
        for (t in listOf("edit.freeTransform", "edit.transform.scale", "edit.transform.rotate", "edit.transform.skew", "edit.transform.distort", "edit.transform.perspective"))
            put(t) { e.transform(t.substringAfterLast('.')) }
        put("edit.transform.warp") { e.warp() }
        for (c in Cut.entries) put("edit.transform." + c.id.ifEmpty { "convertWarpAnchorPoint" }) { e.warp(c) }
        put("select.selectAndMask") { e.start(RefineTask(e)) }
        for ((id, make) in OptionTasks) put(id) { e.start(make(e)) }
        val smart = "layer.smartObjects"
        put("$smart.editContents") { e.openContents() }
        put("$smart.replaceContents") { app.pick { path -> e.command("$smart.replaceContents", one("path", path)) } }
        put("$smart.exportContents") { e.links?.keep?.invoke(e.picture?.active?.smartSource?.get("fileName")?.jsonPrimitive?.content?.replace(".pcraft", ".psd") ?: "Contents.psd", "$smart.exportContents", JsonObject(emptyMap())) }
        put("$smart.relinkToFile") { link("$smart.relinkToFile") }
        put("file.placeLinked") { link("file.placeLinked") }
        put("$smart.convertToLinked") {
            val name = e.picture?.active?.smartSource?.get("fileName")?.jsonPrimitive?.content ?: "Contents.pcraft"
            e.links?.linked?.invoke("${nowMillis()} $name")?.let { e.command("$smart.convertToLinked", one("path", it)) }
        }
        for ((id, key) in listOf("layer.copyCSS" to "css", "layer.copySvg" to "svg")) put(id) {
            e.command(id, JsonObject(emptyMap())) { r -> withContext(Dispatchers.Main) { e.copyText(r.jsonObject.getValue(key).jsonPrimitive.content); e.say("Copied") } }
        }
        put("layer.quickExportAsPng") { e.links?.keep?.invoke("${e.picture?.active?.name}.png", "layer.quickExportAsPng", JsonObject(emptyMap())) }
        put("layer.exportAs") { e.links?.keep?.invoke("${e.picture?.active?.name}.psd", "layer.exportAs", JsonObject(emptyMap())) }
        put("All layer actions") { e.layerActions = LayerTab.New }
        put("filter.filterGallery") { e.start(GalleryTask(e)) }
        put("filter.liquify") { e.start(FluidTask(e)) }
        put("filter.lensCorrection") { e.start(LensTask(e)) }
        put("filter.adaptiveWideAngle") { e.start(WideTask(e)) }
        put("filter.cameraRaw") { e.start(RawTask(e)) }
        put("filter.vanishingPoint") { e.start(GridTask(e)) }
        put("edit.puppetWarp") { e.puppet() }
        put("edit.perspectiveWarp") { e.perspectiveWarp() }
        put("view.zoomIn") { e.zoomBy(1.5f) }
        put("view.zoomOut") { e.zoomBy(1 / 1.5f) }
        put("view.fitOnScreen") { e.fit() }
        put("view.actualPixels") { e.zoomTo(1f) }
        put("view.twoHundredPercent") { e.zoomTo(2f) }
        put("view.flipHorizontal") { e.flipView() }
        put("Rotate View Left") { e.turnView(-15f) }
        put("Rotate View Right") { e.turnView(15f) }
        put("Reset View") { e.fit() }
        put("view.screenMode.standard") { e.focus = false }
        put("view.screenMode.fullScreen") { e.focus = true }
        put("view.screenMode.fullScreenWithMenuBar") { e.panelShown = false; e.barShown = false }
        for ((id, tab) in panels) put("window.panel.$id") { e.pane = null; e.tab = tab; e.panelShown = true }
        for ((id, pane) in panes) put("window.panel.$id") { e.show(pane) }
        put("window.panel.brushSettings") { brush(BrushTab.Settings) }
        put("window.panel.toolPresets") { brush(BrushTab.Presets) }
        put("window.panel.shapes") { e.pick(Tool.CustomShape) }
        put("window.panel.gradients") { e.pick(Tool.Gradient) }
        for ((id, tab) in listOf("character" to "Type", "paragraph" to "Paragraph", "glyphs" to "Glyphs", "characterStyles" to "Styles", "paragraphStyles" to "Styles")) {
            put("type.panels.$id") { text(tab) }
            if (tab != "Styles") put("window.panel.$id") { text(tab) }
        }
        put("Reference picture") { e.show(Pane.Reference) }
        put("window.panel.options") { e.barShown = !e.barShown }
        put("Minimise all panels") { e.panelShown = false; e.barShown = false }
        fun footage(id: String) = put(id) { e.links?.footage?.invoke { path -> e.command(id, one("path", path)) } }
        footage("layer.videoLayers.newVideoLayerFromFile")
        footage("layer.videoLayers.replaceFootage")
        footage("file.import.videoFramesToLayers")
        put("window.panel.timeline", app.timeline)
        put("Time-lapse", app.replay)
        put("Studio dark") { app.theme("dark") }
        put("Studio light") { app.theme("light") }
        put("Sync with System") { app.theme("system") }
        put("Alpha lock") { e.picture?.active?.let { l -> e.command("layer.toggleLockTransparency") { put("layer", l.id) } } }
        put("Animation frame") { e.newFrame() }
        put("edit.toolbar") { app.settings("Menus and Toolbar") }
        put("Reference") { e.reference = e.picture?.activeLayer }
        put("Paint with any brush") { e.pick(Tool.SelectionBrush) }
        put("view.rulers") { e.rulers.toggle() }
        put("view.lockGuides") { e.rulers.set { copy(lockAll = !lockAll) } }
        for ((name, kind) in listOf("Symmetry" to GuideKind.Symmetry, "Perspective guide" to GuideKind.Perspective, "Isometric grid" to GuideKind.Isometric, "2D grid" to GuideKind.Grid)) put(name) {
            e.pick(Tool.entries.first { it.guide == kind })
            e.guide.toggle(kind)
        }
        put("Assisted drawing") {
            e.guide.set { copy(assist = !assist) }
            e.say(if (e.guide.now.assist) "Strokes follow the guide" else "Strokes go where the finger goes")
        }
        for (fx in Fx.entries) put("layer.layerStyle.${fx.id}") { if (styled()) e.start(StyleTask(e, fx)) }
        put("layer.layerStyle.blendingOptions") { if (styled()) e.start(StyleTask(e, options = true)) }
        put("Drawing guides") { e.tab = PanelTab.Guides }
        for (page in listOf("Pen and touch", "Touch shortcuts", "Quick ring")) put(page) { app.settings(page) }
        for (i in MenuPages.flatMap { it.sections }.flatMap { it.items }) if (i.id.startsWith("edit.preferences.")) put(i.id) { app.settings(i.name) }
        put("edit.keyboardShortcuts") { app.settings("Keyboard Shortcuts") }
        put("edit.presets.presetManager") { app.settings("Preset Manager") }
        for (w in listOf("Essentials", "Painting", "Photography")) put("window.workspace.${w.lowercase()}") { app.workspace(w) }
        put("workspace.reset") { app.workspace(null) }
        put("workspace.lock", app.lock)
        for (j in FileJob.entries) put(j.id) { app.job(j) }
        put("file.automate.createDroplet") { app.job(FileJob.Batch) }
        put("file.automate.cropAndStraightenPhotos") { app.split("file.automate.cropAndStraightenPhotos") }
        put("file.scripts.browse") { app.pick { path -> e.command("file.scripts.browse", one("path", path)) } }
    }

    /** The text in hand with this part of its panel, or the text tool when no text is picked. */
    private fun text(tab: String) {
        val l = e.picture?.active?.takeIf { it.kind == "Type" }
        if (l == null) e.pick(Tool.HorizontalType) else e.start(TextTask(e, l.id, false).also { it.tab = tab })
    }

    private fun brush(tab: BrushTab) {
        e.pane = null
        if (!e.inHand.hasBrush) e.pick(Tool.Brush)
        e.brushTab = tab
        e.brushEditing = true
        e.panelShown = true
    }

    /** Asks for a file, keeps it where links to it stay good, and hands it to the command [id]. */
    private fun link(id: String) = app.pick { path ->
        val to = e.links?.linked?.invoke("${nowMillis()} ${path.substringAfterLast('/')}") ?: path
        e.run {
            if (to != path) e.engine.command("brushflow.copyFile", buildJsonObject { put("from", path); put("to", to) })
            e.engine.command(id, one("path", to))
            e.strokeDone()
        }
    }

    private fun styled() = (e.picture?.active != null).also { if (!it) e.say("Pick a layer first") }

    private fun key(i: MenuItem) = i.id.ifEmpty { i.name }

    /** Commands that ask for one file. */
    private val file = setOf("file.openAsSmartObject", "file.placeEmbedded", "file.placeLinked", "file.openAs", "plugin.install")

    fun hidden(i: MenuItem) = app.hidden(key(i))

    /** False while nothing in this version can do it. */
    fun works(i: MenuItem) = key(i) in own || (i.id.isNotEmpty() && e.commands.any { it.id == i.id })

    /** False while the open picture gives it nothing to work on. */
    fun ready(i: MenuItem) = key(i) in own || e.commands.firstOrNull { it.id == i.id }?.enabled == true

    fun run(i: MenuItem) {
        own[key(i)]?.let { return it() }
        val c = e.commands.firstOrNull { it.id == i.id } ?: return e.say("${i.name} isn't in this version yet")
        when {
            c.id in file -> app.pick { path -> e.command(c.id, one("path", path)) }
            "\"dir\":folder" in c.params -> app.filesFrom(i.name, c.id)
            c.id.startsWith("layer.newAdjustmentLayer.") -> { e.command(c.id, JsonObject(emptyMap())); e.pane = null; e.tab = PanelTab.Adjust; e.panelShown = true }
            !c.label.endsWith("…") -> e.command(c.id, JsonObject(emptyMap()))
            FilterTask.takes(c.id) -> { e.lastFilter = c.id; e.start(FilterTask.of(e, i.name, c.id)) }
            else -> CommandTask.of(e, i.name, c.id)?.let(e::start) ?: e.command(c.id, JsonObject(emptyMap()))
        }
    }
}
