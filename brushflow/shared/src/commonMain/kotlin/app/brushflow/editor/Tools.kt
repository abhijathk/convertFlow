package app.brushflow.editor

import app.brushflow.icons.Icon
import app.brushflow.icons.ToolIcons

/** What a finger on the picture does with a tool. */
enum class Reach {
    /** Paints along the finger, shown live. */
    Stroke,

    /** Acts where the finger goes down. */
    Tap,

    /** From one corner or end to the other. */
    Drag,

    /** A free outline that closes when the finger lifts. */
    Outline,

    /** Takes a layer along, which lines up with what is around it. */
    Move,

    /** Moves the view. */
    View,

    /** Works through its own handles or panel. */
    Own,
}

enum class Tool(val label: String, val icon: Icon, val reach: Reach, val command: String = "") {
    Brush("Brush", ToolIcons.Brush, Reach.Stroke, "paint.stroke"),
    Pencil("Pencil", ToolIcons.Pencil, Reach.Stroke, "paint.pencil"),
    MixerBrush("Mixer Brush", ToolIcons.MixerBrush, Reach.Stroke, "paint.mixerBrush"),
    ColourReplacement("Colour Replacement", ToolIcons.ColourReplacement, Reach.Stroke, "paint.colorReplacement"),
    HistoryBrush("History Brush", ToolIcons.HistoryBrush, Reach.Stroke, "paint.historyBrush"),
    ArtHistoryBrush("Art History Brush", ToolIcons.ArtHistoryBrush, Reach.Stroke, "paint.artHistoryBrush"),
    AdjustmentBrush("Adjustment Brush", ToolIcons.AdjustmentBrush, Reach.Stroke, "paint.adjustmentBrush"),

    Smudge("Smudge", ToolIcons.Smudge, Reach.Stroke, "paint.smudge"),
    Blur("Blur", ToolIcons.Blur, Reach.Stroke, "paint.blur"),
    Sharpen("Sharpen", ToolIcons.Sharpen, Reach.Stroke, "paint.sharpen"),
    Dodge("Dodge", ToolIcons.Dodge, Reach.Stroke, "paint.dodge"),
    Burn("Burn", ToolIcons.Burn, Reach.Stroke, "paint.burn"),
    Sponge("Sponge", ToolIcons.Sponge, Reach.Stroke, "paint.sponge"),

    Eraser("Eraser", ToolIcons.Erase, Reach.Stroke, "paint.stroke"),
    BackgroundEraser("Background Eraser", ToolIcons.BackgroundEraser, Reach.Stroke, "paint.backgroundEraser"),
    MagicEraser("Magic Eraser", ToolIcons.MagicEraser, Reach.Tap, "paint.magicEraser"),

    PaintBucket("Paint Bucket", ToolIcons.Fill, Reach.Tap, "paint.bucket"),
    Gradient("Gradient", ToolIcons.Gradient, Reach.Drag, "paint.gradient"),
    OutlineFill("Outline Fill", ToolIcons.OutlineFill, Reach.Outline, "paint.outlineFill"),
    Eyedropper("Eyedropper", ToolIcons.Eyedropper, Reach.Tap, "document.sampleColor"),
    ColourSampler("Colour Sampler", ToolIcons.ColourSampler, Reach.Tap, "view.colorSamplers.add"),

    Lasso("Lasso", ToolIcons.Select, Reach.Outline, "select.lasso"),
    PolygonalLasso("Polygonal Lasso", ToolIcons.PolygonLasso, Reach.Tap, "select.lasso"),
    MagneticLasso("Magnetic Lasso", ToolIcons.Magnet, Reach.Outline, "select.magneticLasso"),
    ObjectSelection("Object Selection", ToolIcons.Object, Reach.Drag, "select.object"),
    QuickSelection("Quick Selection", ToolIcons.QuickSelection, Reach.Outline, "select.quick"),
    MagicWand("Magic Wand", ToolIcons.Wand, Reach.Tap, "select.magicWand"),
    SelectionBrush("Selection Brush", ToolIcons.SelBrush, Reach.Outline, "select.brush"),
    RectangularMarquee("Rectangular Marquee", ToolIcons.Rect, Reach.Drag, "select.rect"),
    EllipticalMarquee("Elliptical Marquee", ToolIcons.Oval, Reach.Drag, "select.rect"),
    SingleRowMarquee("Single Row Marquee", ToolIcons.SingleRowMarquee, Reach.Tap, "select.rect"),
    SingleColumnMarquee("Single Column Marquee", ToolIcons.SingleColumnMarquee, Reach.Tap, "select.rect"),

    Move("Move", ToolIcons.Move, Reach.Move, "brushflow.move"),
    Artboard("Artboard", ToolIcons.Artboard, Reach.Drag, "layer.new.artboard"),
    Frame("Frame", ToolIcons.Frame, Reach.Drag, "layer.new.frame"),
    Hand("Hand", ToolIcons.Hand, Reach.View),
    RotateView("Rotate View", ToolIcons.RotateView, Reach.View),
    Zoom("Zoom", ToolIcons.Zoom, Reach.View),

    Crop("Crop", ToolIcons.Crop, Reach.Own, "image.crop"),
    PerspectiveCrop("Perspective Crop", ToolIcons.PerspectiveCrop, Reach.Own, "image.perspectiveCrop"),
    Slice("Slice", ToolIcons.Slice, Reach.Drag, "slice.new"),
    SliceSelect("Slice Select", ToolIcons.SliceSelect, Reach.Tap),

    SpotHealing("Spot Healing Brush", ToolIcons.Heal, Reach.Stroke, "paint.spotHealing"),
    Remove("Remove", ToolIcons.Remove, Reach.Stroke, "paint.remove"),
    HealingBrush("Healing Brush", ToolIcons.HealingBrush, Reach.Stroke, "paint.healingBrush"),
    Patch("Patch", ToolIcons.Patch, Reach.Outline, "paint.patch"),
    ContentAwareMove("Content-Aware Move", ToolIcons.ContentAwareMove, Reach.Outline, "paint.contentAwareMove"),
    RedEye("Red Eye", ToolIcons.RedEye, Reach.Tap, "paint.redEye"),
    CloneStamp("Clone Stamp", ToolIcons.CloneStamp, Reach.Stroke, "paint.cloneStamp"),
    PatternStamp("Pattern Stamp", ToolIcons.PatternStamp, Reach.Stroke, "paint.patternStamp"),

    Rectangle("Rectangle", ToolIcons.Shape, Reach.Drag, "shape.create"),
    Ellipse("Ellipse", ToolIcons.Ellipse, Reach.Drag, "shape.create"),
    Triangle("Triangle", ToolIcons.Triangle, Reach.Drag, "shape.create"),
    Polygon("Polygon", ToolIcons.Polygon, Reach.Drag, "shape.create"),
    Star("Star", ToolIcons.Star, Reach.Drag, "shape.create"),
    Line("Line", ToolIcons.Line, Reach.Drag, "shape.create"),
    CustomShape("Custom Shape", ToolIcons.CustomShape, Reach.Drag, "shape.presets.place"),
    Pen("Pen", ToolIcons.Pen, Reach.Own),
    FreeformPen("Freeform Pen", ToolIcons.FreeformPen, Reach.Outline),
    CurvaturePen("Curvature Pen", ToolIcons.CurvaturePen, Reach.Own),
    AddAnchorPoint("Add Anchor Point", ToolIcons.AddAnchorPoint, Reach.Tap),
    DeleteAnchorPoint("Delete Anchor Point", ToolIcons.DeleteAnchorPoint, Reach.Tap),
    ConvertPoint("Convert Point", ToolIcons.ConvertPoint, Reach.Tap),
    PathSelection("Path Selection", ToolIcons.PathSelection, Reach.Own),
    DirectSelection("Direct Selection", ToolIcons.DirectSelection, Reach.Own),

    HorizontalType("Horizontal Type", ToolIcons.Text, Reach.Tap, "type.create"),
    VerticalType("Vertical Type", ToolIcons.VerticalType, Reach.Tap, "type.create"),
    HorizontalTypeMask("Horizontal Type Mask", ToolIcons.HorizontalTypeMask, Reach.Tap, "type.create"),
    VerticalTypeMask("Vertical Type Mask", ToolIcons.VerticalTypeMask, Reach.Tap, "type.create"),

    Symmetry("Symmetry", ToolIcons.Symmetry, Reach.Own),
    Perspective("Perspective", ToolIcons.Perspective, Reach.Own),
    Isometric("Isometric", ToolIcons.Isometric, Reach.Own),
    Grid2d("2D grid", ToolIcons.Grid2d, Reach.Own),
    Ruler("Ruler", ToolIcons.Ruler, Reach.Drag),

    Note("Note", ToolIcons.Note, Reach.Tap, "notes.add"),
    Count("Count", ToolIcons.Count, Reach.Tap, "count.add"),
    QuickMask("Quick Mask", ToolIcons.Mask, Reach.Own, "select.editInQuickMaskMode"),
    ScreenMode("Screen Mode", ToolIcons.ScreenMode, Reach.Own),
    SwapColours("Swap colours", ToolIcons.SwapColours, Reach.Own, "tools.swapColors"),
    EditToolbar("Edit Toolbar", ToolIcons.EditToolbar, Reach.Own),
    ;

    val group get() = Group.entries.first { this in it.tools }

    /** The guide a guide tool shows. */
    val guide get() = when (this) {
        Symmetry -> GuideKind.Symmetry
        Perspective -> GuideKind.Perspective
        Isometric -> GuideKind.Isometric
        Grid2d -> GuideKind.Grid
        else -> null
    }

    /** Tools that leave paint, so the picture's colours sit next to their sliders. */
    val usesColour get() = when (this) {
        Brush, Pencil, MixerBrush, ColourReplacement, Rectangle, Ellipse, Triangle, Polygon, Star, Line, CustomShape,
        HorizontalType, VerticalType, OutlineFill, Gradient, PaintBucket -> true
        else -> false
    }
}

/** One button of the tool bar. A long press opens all of [tools]. */
enum class Group(val label: String, val icon: Icon, vararg tools: Tool) {
    Brush(
        "Brush", ToolIcons.Brush,
        Tool.Brush, Tool.Pencil, Tool.MixerBrush, Tool.ColourReplacement, Tool.HistoryBrush, Tool.ArtHistoryBrush,
        Tool.AdjustmentBrush,
    ),
    Smudge("Smudge", ToolIcons.Smudge, Tool.Smudge, Tool.Blur, Tool.Sharpen, Tool.Dodge, Tool.Burn, Tool.Sponge),
    Erase("Erase", ToolIcons.Erase, Tool.Eraser, Tool.BackgroundEraser, Tool.MagicEraser),
    Fill(
        "Fill", ToolIcons.Fill,
        Tool.PaintBucket, Tool.Gradient, Tool.OutlineFill, Tool.Eyedropper, Tool.ColourSampler,
    ),
    Select(
        "Select", ToolIcons.Select,
        Tool.Lasso, Tool.PolygonalLasso, Tool.MagneticLasso, Tool.ObjectSelection, Tool.QuickSelection, Tool.MagicWand,
        Tool.SelectionBrush, Tool.RectangularMarquee, Tool.EllipticalMarquee, Tool.SingleRowMarquee,
        Tool.SingleColumnMarquee,
    ),
    Move("Move", ToolIcons.Move, Tool.Move, Tool.Artboard, Tool.Frame, Tool.Hand, Tool.RotateView, Tool.Zoom),
    Crop("Crop", ToolIcons.Crop, Tool.Crop, Tool.PerspectiveCrop, Tool.Slice, Tool.SliceSelect),
    Heal(
        "Heal", ToolIcons.Heal,
        Tool.SpotHealing, Tool.Remove, Tool.HealingBrush, Tool.Patch, Tool.ContentAwareMove, Tool.RedEye,
        Tool.CloneStamp, Tool.PatternStamp,
    ),
    Shape(
        "Shape", ToolIcons.Shape,
        Tool.Rectangle, Tool.Ellipse, Tool.Triangle, Tool.Polygon, Tool.Star, Tool.Line, Tool.CustomShape, Tool.Pen,
        Tool.FreeformPen, Tool.CurvaturePen, Tool.AddAnchorPoint, Tool.DeleteAnchorPoint, Tool.ConvertPoint,
        Tool.PathSelection, Tool.DirectSelection,
    ),
    Text(
        "Text", ToolIcons.Text,
        Tool.HorizontalType, Tool.VerticalType, Tool.HorizontalTypeMask, Tool.VerticalTypeMask,
    ),
    Guides("Guides", ToolIcons.Guides, Tool.Symmetry, Tool.Perspective, Tool.Isometric, Tool.Grid2d, Tool.Ruler),
    More(
        "More", ToolIcons.More,
        Tool.Note, Tool.Count, Tool.QuickMask, Tool.ScreenMode, Tool.SwapColours, Tool.EditToolbar,
    ),
    ;

    val tools = tools.toList()
}
