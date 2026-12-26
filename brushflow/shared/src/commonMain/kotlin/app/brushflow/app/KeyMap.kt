package app.brushflow.app

import app.brushflow.editor.Tool
import app.brushflow.menu.MenuPages

/** Something a key can do. [id] is what the settings keep. */
class KeyAction(val id: String, val name: String, val panel: Boolean = false, val run: (App) -> Unit)

/** What the keys of a connected keyboard do. */
class KeyMap(private val app: App) {
    val all: List<KeyAction> by lazy {
        val menu = MenuPages.flatMap { p -> p.sections.flatMap { it.items } }.distinctBy { it.id.ifEmpty { it.name } }
        val twice = menu.groupBy { it.name }.filterValues { it.size > 1 }.keys
        val items = menu.map { i -> KeyAction(i.id.ifEmpty { i.name }, if (i.name in twice && i.id !in Start) "${i.section}: ${i.name}" else i.name, i.id.startsWith("window.panel.")) { it.runItem(i) } }
        val tools = Tool.entries.map { t -> KeyAction("tool.${t.name}", if (t == Tool.HorizontalType) "Type" else t.label) { it.editor.pick(t) } }
        val more = listOf(
            KeyAction("smaller", "Smaller brush") { size(it, 1 / 1.15f) },
            KeyAction("larger", "Larger brush") { size(it, 1.15f) },
            KeyAction("swap", "Swap colours") { it.editor.useColour(1 - it.editor.colourAt) },
            KeyAction("layer.new.layer", "New Layer") { it.editor.command("layer.new.layer") },
            KeyAction("layer.mergeDown", "Merge Down") { it.editor.command("layer.mergeDown") },
            KeyAction("focus", "Focus mode") { it.editor.focus = !it.editor.focus },
        )
        val known = (items + tools + more).associateBy { it.id }
        // Those of the default set come first, in its order.
        (Start.keys.mapNotNull(known::get) + more + items + tools).distinctBy { it.id }
    }

    /** While the user is asked for keys, they go here and do nothing else. */
    var asked: ((String) -> Unit)? = null

    fun of(id: String): String = (app.settings.keys[id] ?: Start[id]).orEmpty()
    private fun holder(keys: String) = all.firstOrNull { of(it.id) == keys }

    /** [id] gets [keys]. What had them before is left without. Gives its name. */
    fun set(id: String, keys: String): String? {
        val before = if (keys.isEmpty()) null else holder(keys)?.takeIf { it.id != id }
        app.set { copy(keys = own(this.keys + (id to keys) + (before?.let { mapOf(it.id to "") } ?: emptyMap()))) }
        return before?.name
    }

    private fun own(all: Map<String, String>) = all.filter { (id, k) -> k != Start[id].orEmpty() }

    /** A key went down, such as `Ctrl Shift Z`. False when it means nothing here. */
    fun press(keys: String): Boolean {
        asked?.let { it(keys); return true }
        if (app.busy != null || app.screen != Screen.Editor) return false
        val a = holder(keys) ?: return false
        a.run(app)
        return true
    }

    private fun size(app: App, by: Float) = app.editor.set { copy(size = (size * by).coerceIn(1f, 1000f)) }

    fun save(name: String) = app.set { copy(keySets = keySets + (name to keys), keySet = name) }
    fun use(name: String) = app.set { copy(keySet = name, keys = keySets[name].orEmpty()) }

    companion object {
        /** The keys of the design, and the usual ones for what it does not name. */
        val Start = linkedMapOf(
            "edit.undo" to "Ctrl Z", "edit.redo" to "Ctrl Shift Z", "edit.copy" to "Ctrl C",
            "edit.paste" to "Ctrl V", "edit.freeTransform" to "Ctrl T", "select.deselect" to "Ctrl D",
            "select.inverse" to "Ctrl Shift I", "layer.new.layer" to "Ctrl Shift N", "layer.mergeDown" to "Ctrl E",
            "image.adjustments.levels" to "Ctrl L", "image.adjustments.curves" to "Ctrl M", "image.adjustments.hueSaturation" to "Ctrl U",
            "file.export.exportAs" to "Ctrl Alt Shift W", "tool.Brush" to "B", "tool.Eraser" to "E",
            "tool.Lasso" to "L", "tool.Move" to "V", "tool.Crop" to "C",
            "tool.HorizontalType" to "T", "tool.Hand" to "H", "tool.Zoom" to "Z",
            "smaller" to "[", "larger" to "]", "swap" to "X",
            "tool.QuickMask" to "Q", "focus" to "F", "tool.Symmetry" to "",
            "edit.cut" to "Ctrl X", "select.all" to "Ctrl A", "file.save" to "Ctrl S", "file.saveAs" to "Ctrl Shift S", "file.new" to "Ctrl N",
            "file.open" to "Ctrl O", "file.print" to "Ctrl P", "layer.groupLayers" to "Ctrl G", "image.adjustments.invert" to "Ctrl I",
            "view.zoomIn" to "Ctrl =", "view.zoomOut" to "Ctrl -", "view.fitOnScreen" to "Ctrl 0", "view.actualPixels" to "Ctrl 1", "view.rulers" to "Ctrl R",
            "edit.search" to "Ctrl F", "edit.fill" to "Shift F5", "tool.Eyedropper" to "I", "tool.CloneStamp" to "S", "tool.SpotHealing" to "J", "tool.PaintBucket" to "G",
            "tool.MagicWand" to "W", "tool.RectangularMarquee" to "M", "tool.Rectangle" to "U", "tool.Pen" to "P", "tool.PathSelection" to "A", "tool.Dodge" to "O", "tool.RotateView" to "R",
        )
    }
}
