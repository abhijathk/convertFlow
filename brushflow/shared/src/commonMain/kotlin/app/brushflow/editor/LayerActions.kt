package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import app.brushflow.engine.Layer
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Tabs
import app.brushflow.ui.shade
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** The pages of the window with everything a layer can do. */
enum class LayerTab(val label: String) { New("New"), This("This layer"), Masks("Masks"), Arrange("Arrange"), Merge("Merge and clean up") }

/** One button: a command of the engine, or something of our own with [run]. */
private class Deed(val name: String, val id: String = "", val new: Boolean = false, val on: Boolean = false, val can: Boolean? = null, val run: (() -> Unit)? = null)

private fun deed(line: String) = Deed(line.substringBefore('|'), line.substringAfter('|'))
private fun deeds(vararg lines: String) = lines.map(::deed)

fun Editor.selectPainted(l: Layer) = command("select.loadSelection") { put("channel", "transparency"); put("layer", l.id) }
fun Editor.lockAll(l: Layer, on: Boolean) = props(l.id) { putJsonObject("locks") { put("all", on) } }

/** One more frame of an animation, with the timeline open to show it. */
fun Editor.newFrame() {
    reel.open(ReelTab.Frame)
    reel.add()
}

/** A new layer that something is done to at once, as one step. */
private fun Editor.fresh(vararg more: Pair<String, JsonObject>, start: String = "layer.new.layer", then: (Long) -> Unit = {}) = run {
    together(listOf(start to JsonObject(emptyMap())) + more)
    strokeDone()
    engine.inspect()?.activeLayer?.let(then)
}

private fun sections(e: Editor, tab: LayerTab, rename: () -> Unit): List<Pair<String, List<Deed>>> {
    val l = e.picture?.active
    fun own(name: String, on: Boolean = false, can: Boolean = l != null, new: Boolean = true, run: () -> Unit) = Deed(name, new = new, on = on, can = can, run = run)
    return when (tab) {
        LayerTab.New -> listOf(
            "Layers" to deeds(
                "Layer|layer.new.layer", "Group|layer.new.group", "Layer from Background|layer.new.layerFromBackground", "Background from Layer|layer.new.backgroundFromLayer", "Group from Layers|layer.new.groupFromLayers",
                "Layer Via Copy|layer.new.layerViaCopy", "Layer Via Cut|layer.new.layerViaCut",
            ) + own("New Type Layer", new = false) { e.pick(Tool.HorizontalType) } + own("New Shape Layer", new = false) { e.pick(Tool.Rectangle) } + deed("New Layer Based Slice|layer.newLayerBasedSlice"),
            "Artboards and frames" to deeds("Artboard|layer.new.artboard", "Artboard from Layers|layer.new.artboardFromLayers", "Artboard from Group|layer.new.artboardFromGroup", "Frame from Layers|layer.new.frameFromLayers", "Convert to Frame|layer.frame.convert"),
            "Fill layers" to deeds("Solid Colour|layer.newFillLayer.solidColor", "Gradient|layer.newFillLayer.gradient", "Pattern|layer.newFillLayer.pattern"),
            "Drawing layers" to listOf(
                own("Alpha locked layer") {
                    // An empty layer has nothing to paint inside of, so the lock goes on a copy.
                    e.fresh("layer.toggleLockTransparency" to JsonObject(emptyMap()), start = "layer.duplicate")
                    e.say("A copy to paint inside of")
                },
                own("Clipped layer") { e.fresh("layer.createClippingMask" to JsonObject(emptyMap())) },
                own("Reference layer") { e.fresh { e.reference = it } },
                own("Private layer") { e.fresh { e.hideFromReplay(it, true) } },
                own("Animation frame") { e.newFrame() },
            ),
            "From outside" to listOf(
                own("Insert a photo", new = false) { e.links?.pickPhoto?.invoke { path -> e.command("file.placeEmbedded") { put("path", path) } } },
                Deed("Take a photo", new = true, can = true) { e.menu("Take a photo") },
            ) + deeds("Place Embedded|file.placeEmbedded", "Place Linked|file.placeLinked") + own("Paste as a layer", new = false) { e.paste() },
        )
        LayerTab.This -> listOf(
            "Change it" to listOf(deed("Duplicate Layer|layer.duplicate"), own("Rename Layer", new = false, run = rename)) +
                own(if (l?.locked == true) "Unlock Layer" else "Lock Layers", on = l?.locked == true, new = false) { l?.let { e.lockAll(it, !it.locked) } } +
                deeds("Hide Layers|layer.hideLayers", "Layer Content Options|layer.layerContentOptions", "Round Corners|shape.roundCorners") +
                own("Alpha lock", l?.alphaLocked == true) { l?.let { e.command("layer.toggleLockTransparency") { put("layer", it.id) } } } +
                own("Clip below", l?.clipped == true, new = false) { l?.let { e.props(it.id) { put("clipped", !it.clipped) } } } +
                own("Reference", l != null && e.reference == l.id) { l?.let { e.reference = if (e.reference == it.id) null else it.id } } +
                own("Fill the layer") { l?.let { e.fillLayer(it) } },
            "Several layers" to deeds("Link Layers|layer.linkLayers", "Select Linked Layers|layer.selectLinkedLayers", "Group Layers|layer.groupLayers", "Ungroup Layers|layer.ungroupLayers") +
                own("Swipe right to add") { e.say("In the list of layers, swipe a layer to the right to select it too") },
            "Clip and mask" to deeds("Create Clipping Mask|layer.createClippingMask", "Mask All Objects|layer.maskAllObjects") + own("Select what is painted") { l?.let { e.selectPainted(it) } },
            "Copy and export" to deeds("Copy CSS|layer.copyCSS", "Copy SVG|layer.copySvg", "Quick Export as PNG|layer.quickExportAsPng", "Export As|layer.exportAs") +
                own("Private: leave out of time-lapse", l != null && l.id in e.hiddenFromReplay) { l?.let { e.hideFromReplay(it.id, it.id !in e.hiddenFromReplay) } },
            "Remove" to deeds("Delete Layer|layer.delete", "Delete Hidden Layers|layer.delete.hiddenLayers") + own("Clear the layer") { l?.let { e.command("edit.clear") { put("layer", it.id) } } },
        )
        LayerTab.Masks -> {
            val mask = l?.hasMask == true
            fun seen(mode: String) { l?.let { e.command("view.layerMask") { put("layer", it.id); put("mode", mode) } } }
            fun change(id: String, more: JsonObject = JsonObject(emptyMap())) = l?.let {
                e.run {
                    e.engine.command("channel.target", one("channel", "mask"))
                    e.engine.command(id, more)
                    e.strokeDone()
                }
            }
            listOf(
                "Layer Mask" to deeds(
                    "Reveal All|layer.layerMask.revealAll", "Hide All|layer.layerMask.hideAll", "Reveal Selection|layer.layerMask.revealSelection", "Hide Selection|layer.layerMask.hideSelection",
                    "From Transparency|layer.layerMask.fromTransparency", "Apply|layer.layerMask.apply", "Delete|layer.layerMask.delete",
                ) + own("Enable Layer Mask", l?.maskEnabled == true, mask, false) { e.command("layer.layerMask.enabled") } + own("Link Layer Mask", l?.maskLinked == true, mask, false) { e.command("layer.layerMask.linked") } +
                    own("Paint with any brush", can = mask) { l?.let { e.maskInHand(it.id, true); e.pick(Tool.Brush) } },
                "Vector Mask" to deeds("Reveal All|layer.vectorMask.revealAll", "Hide All|layer.vectorMask.hideAll", "Current Path|layer.vectorMask.currentPath", "Delete|layer.vectorMask.delete") +
                    own("Enable Vector Mask", l?.vectorMaskEnabled == true, l?.hasVectorMask == true, false) { e.command("layer.vectorMask.enabled") } +
                    own("Link Vector Mask", l?.vectorMaskLinked == true, l?.hasVectorMask == true, false) { e.command("layer.vectorMask.linked") },
                "Smart Filter mask" to deeds("Disable Filter Mask|layer.smartFilter.disableFilterMask", "Delete Filter Mask|layer.smartFilter.deleteFilterMask"),
                "See the mask" to listOf(
                    own("Show as red", can = mask, new = false) { seen("toggleOverlay") }, own("Show in grey", can = mask, new = false) { seen("toggleGray") }, deed("Select and Mask|select.selectAndMask"),
                    own("Invert mask", can = mask, new = false) { change("image.adjustments.invert") }, own("Feather mask", can = mask, new = false) { e.show(Pane.Properties) },
                ),
            )
        }
        LayerTab.Arrange -> {
            val edges = arrayOf("Top Edges|topEdges", "Vertical Centres|verticalCenters", "Bottom Edges|bottomEdges", "Left Edges|leftEdges", "Horizontal Centres|horizontalCenters", "Right Edges|rightEdges")
            fun of(group: String, vararg all: String) = all.map { Deed(it.substringBefore('|'), "layer.$group." + it.substringAfter('|')) }
            listOf(
                "Order" to of("arrange", "Bring to Front|bringToFront", "Bring Forward|bringForward", "Send Backward|sendBackward", "Send to Back|sendToBack", "Reverse|reverse"),
                "Align" to of("align", *edges),
                "Distribute" to of("distribute", *edges, "Horizontally|horizontally", "Vertically|vertically"),
                "Combine Shapes" to of("combineShapes", "Unite Shapes|unite", "Subtract Front Shape|subtractFrontShape", "Unite Shapes at Overlap|intersectShapeAreas", "Subtract Shapes at Overlap|excludeOverlappingShapes"),
            )
        }
        LayerTab.Merge -> listOf(
            "Merge" to deeds("Merge Layers|layer.mergeLayers", "Merge Down|layer.mergeDown", "Merge Group|layer.mergeGroup", "Merge Visible|layer.mergeVisible", "Flatten Image|layer.flattenImage") +
                own("Pinch layers together") { e.say("In the list of layers, pinch two layers together to merge them and all between") },
            "Rasterise" to deeds(
                "Type|layer.rasterize.type", "Shape|layer.rasterize.shape", "Fill Content|layer.rasterize.fillContent", "Vector Mask|layer.rasterize.vectorMask", "Smart Object|layer.rasterize.smartObject",
                "Video|layer.rasterize.video", "Layer Style|layer.rasterize.layerStyle", "Layer|layer.rasterize.layer", "All Layers|layer.rasterize.allLayers",
            ),
            "Edges" to deeds("Colour Decontaminate|layer.matting.colorDecontaminate", "Defringe|layer.matting.defringe", "Remove Black Matte|layer.matting.removeBlackMatte", "Remove White Matte|layer.matting.removeWhiteMatte"),
            "Line up photos" to deeds("Auto-Align Layers|edit.autoAlignLayers", "Auto-Blend Layers|edit.autoBlendLayers"),
        )
    }
}

/** Everything a layer can do, over the top of the picture. */
@Composable
fun LayerActions(e: Editor, modifier: Modifier) {
    val tab = e.layerActions ?: return
    val p = LocalPalette.current
    val able = e.can()
    var renaming by remember { mutableStateOf<Layer?>(null) }
    val shape = RoundedCornerShape(23.dp)
    Column(modifier.shade(40.dp, 12.dp, .55f, shape).clip(shape).background(p.panel).tap("Layer actions") {}.padding(14.dp), Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Tabs(LayerTab.entries, tab, Modifier.weight(1f), { it.label }) { e.layerActions = it }
            Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(7.dp).clip(CircleShape).background(p.accent))
                Label("New in brushFlow", size = 13, colour = p.secondary)
            }
        }
        Column(Modifier.weight(1f, false).scrolls(), Arrangement.spacedBy(9.dp)) {
            for ((title, all) in sections(e, tab) { renaming = e.picture?.active }) {
                Heading(title)
                Grid(all, 5) { d, m ->
                    val can = d.can ?: able(d.id)
                    Choice(d.name, m, on = d.on, enabled = can, new = d.new, side = 4.dp, icon = if (d.id == "layer.new.layer") Lines.Plus else null) {
                        val stays = d.on || d.name in Stays
                        d.run?.invoke() ?: e.menu(d.id)
                        if (!stays && d.name != "Rename Layer") e.layerActions = null
                    }
                }
            }
        }
    }
    renaming?.let { l -> RenameLayer(e, l) { renaming = null; e.layerActions = null } }
}

/** Switches, and orders that are often given several times in a row: the window stays open for them. */
private val Stays = setOf(
    "Alpha lock", "Clip below", "Reference", "Enable Layer Mask", "Link Layer Mask", "Enable Vector Mask", "Link Vector Mask", "Private: leave out of time-lapse", "Lock Layers", "Unlock Layer",
    "Bring Forward", "Send Backward", "Show as red", "Show in grey",
)

/** The short menu of a layer, beside its row. */
@Composable
fun QuickLayerMenu(e: Editor, l: Layer, rename: () -> Unit, close: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(22.dp)
    val gap = with(LocalDensity.current) { 28.dp.roundToPx() }
    val beside = remember(gap) {
        object : PopupPositionProvider {
            override fun calculatePosition(anchorBounds: IntRect, windowSize: IntSize, layoutDirection: LayoutDirection, popupContentSize: IntSize): IntOffset {
                val left = anchorBounds.left - gap - popupContentSize.width
                val x = if (left >= 0) left else anchorBounds.left + gap * 3
                return IntOffset(x, (anchorBounds.center.y - popupContentSize.height / 2).coerceIn(gap / 2, maxOf(gap / 2, windowSize.height - popupContentSize.height - gap / 2)))
            }
        }
    }
    Popup(beside, close, PopupProperties(focusable = true)) {
        Column(Modifier.padding(4.dp).shade(40.dp, 12.dp, .6f, shape).clip(shape).background(p.panel).width(232.dp).padding(8.dp)) {
            @Composable
            fun line(name: String, icon: Icon, on: Boolean = false, act: () -> Unit) = Row(
                Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(14.dp)).background(if (on) p.selectedRow else Color.Transparent).tap { close(); act() }.padding(horizontal = 12.dp),
                Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
            ) {
                LineIcon(icon, p.text, 18.dp)
                Label(name, weight = FontWeight.SemiBold)
            }
            line("Rename Layer", Lines.Pencil, act = rename)
            line("Select what is painted", Lines.Lasso) { e.selectPainted(l) }
            line("Fill the layer", Lines.PaintBucket) { e.fillLayer(l) }
            line("Alpha lock", Lines.Lock, l.alphaLocked) { e.command("layer.toggleLockTransparency") { put("layer", l.id) } }
            line("Clip below", Lines.CornerLeftDown, l.clipped) { e.props(l.id) { put("clipped", !l.clipped) } }
            line("Merge Down", Lines.ArrowDownToLine) { e.command("layer.mergeDown") { put("layer", l.id) } }
            line("Reference", Lines.Star, e.reference == l.id) { e.reference = if (e.reference == l.id) null else l.id }
            line("All layer actions", Lines.Ellipsis) { e.layerActions = LayerTab.This }
        }
    }
}
