package app.brushflow.menu

// Made by tools/make_menus.py. "= menu/page", "# heading", "name|engine command".
internal const val MENU_DATA = """
= File/Open, save and export
# Open, save and print
New|file.new
Open|file.open
Open As|file.openAs
Open as Smart Object|file.openAsSmartObject
Open EXR Parts|file.openExrParts
Close|file.close
Close All|file.closeAll
Close Others|file.closeOthers
Save|file.save
Save As|file.saveAs
Save a Copy|file.saveACopy
Save All|file.saveAll
Revert|file.revert
Share|file.export.shareJpg
Place Embedded|file.placeEmbedded
Place Linked|file.placeLinked
Package|file.package
File Info|file.fileInfo
Print|file.print
Print One Copy|file.printOneCopy
Exit|file.exit
# Export
Quick Export as PNG|file.export.quickExportAsPng
Export As|file.export.exportAs
Export Preferences|file.export.exportPreferences
Save for Web (Legacy)|file.export.saveForWebLegacy
Artboards to Files|file.export.artboardsToFiles
Artboards to PDF|file.export.artboardsToPdf
Layer Comps to Files|file.export.layerCompsToFiles
Layers to Files|file.export.layersToFiles
Colour Lookup Tables|file.export.colorLookupTables
Data Sets as Files|file.export.dataSetsAsFiles
Paths to Illustrator|file.export.pathsToIllustrator
Render Video|file.export.renderVideo
# Generate
Image Assets|file.generate.imageAssets
# New in brushFlow
New animation|
Take a photo|
Save time-lapse video|
Export animation|
# Also here
New from Clipboard|
Open Recent|
= File/Automate, scripts and import
# Automate
Batch|file.automate.batch
Create Droplet|file.automate.createDroplet
Crop and Straighten Photos|file.automate.cropAndStraightenPhotos
Contact Sheet II|file.automate.contactSheetII
Conditional Mode Change|file.automate.conditionalModeChange
Fit Image|file.automate.fitImage
Lens Correction|file.automate.lensCorrection
Merge to HDR Pro|file.automate.mergeToHdrPro
Photomerge|file.automate.photomerge
# Scripts
Image Processor|file.scripts.imageProcessor
Delete All Empty Layers|file.scripts.deleteAllEmptyLayers
Flatten All Layer Effects|file.scripts.flattenAllLayerEffects
Flatten All Masks|file.scripts.flattenAllMasks
Script Events Manager|file.scripts.scriptEventsManager
Load Files into Stack|file.scripts.loadFilesIntoStack
Load Multiple DICOM Files|file.scripts.loadMultipleDicomFiles
Statistics|file.scripts.statistics
Browse|file.scripts.browse
# Import
Variable Data Sets|file.import.variableDataSets
Video Frames to Layers|file.import.videoFramesToLayers
Notes|file.import.notes
WIA Support|file.import.wiaSupport
= Edit/Undo, copy, fill and transform
# Undo, clipboard, fill and define
Undo|edit.undo
Redo|edit.redo
Toggle Last State|edit.toggleLastState
Fade|edit.fade
Cut|edit.cut
Copy|edit.copy
Copy Merged|edit.copyMerged
Paste|edit.paste
Clear|edit.clear
Search|edit.search
Check Spelling|edit.checkSpelling
Find and Replace Text|edit.findAndReplaceText
Fill|edit.fill
Stroke|edit.stroke
Content-Aware Fill|edit.contentAwareFill
Content-Aware Scale|edit.contentAwareScale
Puppet Warp|edit.puppetWarp
Perspective Warp|edit.perspectiveWarp
Free Transform|edit.freeTransform
Auto-Align Layers|edit.autoAlignLayers
Auto-Blend Layers|edit.autoBlendLayers
Define Brush Preset|edit.defineBrushPreset
Define Pattern|edit.definePattern
Define Custom Shape|edit.defineCustomShape
Colour Settings|edit.colorSettings
Assign Profile|edit.assignProfile
Convert to Profile|edit.convertToProfile
Keyboard Shortcuts|edit.keyboardShortcuts
Menus|edit.menus
Toolbar|edit.toolbar
Customise Save Dialog File Formats|edit.customizeSaveFormats
# Paste Special
Paste without Formatting|edit.pasteSpecial.pasteWithoutFormatting
Paste in Place|edit.pasteSpecial.pasteInPlace
Paste Into|edit.pasteSpecial.pasteInto
Paste Outside|edit.pasteSpecial.pasteOutside
# Transform
Again|edit.transform.again
Scale|edit.transform.scale
Rotate|edit.transform.rotate
Skew|edit.transform.skew
Distort|edit.transform.distort
Perspective|edit.transform.perspective
Warp|edit.transform.warp
Split Warp Horizontally|edit.transform.splitWarpHorizontally
Split Warp Vertically|edit.transform.splitWarpVertically
Split Warp Crosswise|edit.transform.splitWarpCrosswise
Remove Warp Split|edit.transform.removeWarpSplit
Convert Warp Anchor Point|edit.transform.convertWarpAnchorPoint
Toggle Guides|edit.transform.toggleWarpGuides
Rotate 180°|edit.transform.rotate180
Rotate 90° Clockwise|edit.transform.rotate90Cw
Rotate 90° Counter Clockwise|edit.transform.rotate90Ccw
Flip Horizontal|edit.transform.flipHorizontal
Flip Vertical|edit.transform.flipVertical
= Edit/Presets, purge and preferences
# Purge
Undo|edit.purge.undo
Clipboard|edit.purge.clipboard
Histories|edit.purge.histories
Video Cache|edit.purge.videoCache
All|edit.purge.all
# Presets
Preset Manager|edit.presets.presetManager
Migrate Presets|edit.presets.migratePresets
# Preferences
General|edit.preferences.general
Interface|edit.preferences.interface
Workspace|edit.preferences.workspace
Notifications|edit.preferences.notifications
Tools|edit.preferences.tools
History Log|edit.preferences.historyLog
File Handling|edit.preferences.fileHandling
Export|edit.preferences.export
Performance|edit.preferences.performance
Scratch Disks|edit.preferences.scratchDisks
Cursors|edit.preferences.cursors
Transparency & Gamut|edit.preferences.transparencyAndGamut
Units & Rulers|edit.preferences.unitsAndRulers
Guides, Grid & Slices|edit.preferences.guidesGridAndSlices
Plugins|edit.preferences.plugIns
Type|edit.preferences.type
Enhanced Controls|edit.preferences.enhancedControls
RAW Defaults|edit.preferences.rawDefaults
# New in brushFlow
Pen and touch|
Touch shortcuts|
Quick ring|
Brush studio|
Pen pressure curve|
= Image/Mode and adjustments
# Mode
Bitmap|image.mode.bitmap
Greyscale|image.mode.grayscale
Duotone|image.mode.duotone
Indexed Colour|image.mode.indexedColor
RGB Colour|image.mode.rgb
CMYK Colour|image.mode.cmyk
Lab Colour|image.mode.lab
Multichannel|image.mode.multichannel
8 Bits/Channel|image.mode.bits8
16 Bits/Channel|image.mode.bits16
32 Bits/Channel|image.mode.bits32
Colour Table|image.mode.colorTable
# Adjustments
Brightness/Contrast|image.adjustments.brightnessContrast
Levels|image.adjustments.levels
Curves|image.adjustments.curves
Exposure|image.adjustments.exposure
Vibrance|image.adjustments.vibrance
Hue/Saturation|image.adjustments.hueSaturation
Colour Balance|image.adjustments.colorBalance
Black & White|image.adjustments.blackWhite
Photo Filter|image.adjustments.photoFilter
Channel Mixer|image.adjustments.channelMixer
Colour Lookup|image.adjustments.colorLookup
Invert|image.adjustments.invert
Posterise|image.adjustments.posterize
Threshold|image.adjustments.threshold
Gradient Map|image.adjustments.gradientMap
Selective Colour|image.adjustments.selectiveColor
Shadows/Highlights|image.adjustments.shadowsHighlights
HDR Toning|image.adjustments.hdrToning
Desaturate|image.adjustments.desaturate
Match Colour|image.adjustments.matchColor
Replace Colour|image.adjustments.replaceColor
Equalise|image.adjustments.equalize
# New in brushFlow
Paint the adjustment on|
Slide on the picture|
Palette from this photo|
Recolour from harmony|
= Image/Size, copies and measuring
# Auto, size and copies
Auto Tone|image.autoTone
Auto Contrast|image.autoContrast
Auto Colour|image.autoColor
Image Size|image.imageSize
Canvas Size|image.canvasSize
Crop|image.crop
Trim|image.trim
Reveal All|image.revealAll
Duplicate|image.duplicate
Apply Image|image.applyImage
Calculations|image.calculations
Apply Data Set|image.applyDataSet
Trap|image.trap
# Image Rotation
180°|image.imageRotation.180
90° Clockwise|image.imageRotation.90cw
90° Counter Clockwise|image.imageRotation.90ccw
Arbitrary|image.rotation.arbitrary
Flip Canvas Horizontal|image.imageRotation.flipCanvasHorizontal
Flip Canvas Vertical|image.imageRotation.flipCanvasVertical
# Variables
Define|image.variables.define
Data Sets|image.variables.dataSets
# Analysis
Scale: Default|
Scale: Custom|
Data points: Custom|
Record Measurements|image.analysis.recordMeasurements
Ruler Tool|image.analysis.rulerTool
Count Tool|image.analysis.countTool
Place Scale Marker|image.analysis.placeScaleMarker
= Layer/New
# New
Layer|layer.new.layer
Layer from Background|layer.new.layerFromBackground
Background from Layer|layer.new.backgroundFromLayer
Group|layer.new.group
Group from Layers|layer.new.groupFromLayers
Artboard|layer.new.artboard
Artboard from Group|layer.new.artboardFromGroup
Artboard from Layers|layer.new.artboardFromLayers
Frame from Layers|layer.new.frameFromLayers
Convert to Frame|layer.frame.convert
Layer Via Copy|layer.new.layerViaCopy
Layer Via Cut|layer.new.layerViaCut
# New Fill Layer
Solid Colour|layer.newFillLayer.solidColor
Gradient|layer.newFillLayer.gradient
Pattern|layer.newFillLayer.pattern
# This layer
Copy CSS|layer.copyCSS
Copy SVG|layer.copySvg
Duplicate Layer|layer.duplicate
Quick Export as PNG|layer.quickExportAsPng
Export As|layer.exportAs
Rename Layer|layer.renameLayer
Layer Content Options|layer.layerContentOptions
Mask All Objects|layer.maskAllObjects
Create Clipping Mask|layer.createClippingMask
New Layer Based Slice|layer.newLayerBasedSlice
Group Layers|layer.groupLayers
Ungroup Layers|layer.ungroupLayers
Hide Layers|layer.hideLayers
Round Corners|shape.roundCorners
Lock Layers|layer.lockLayers
Link Layers|layer.linkLayers
Select Linked Layers|layer.selectLinkedLayers
Merge Layers|layer.mergeLayers
Merge Visible|layer.mergeVisible
Flatten Image|layer.flattenImage
# Delete
Layer|layer.delete
Hidden Layers|layer.delete.hiddenLayers
# New in brushFlow
Alpha lock|
Reference|
Private layer|
Animation frame|
Select what is painted|
= Layer/Adjustment and filter
# New Adjustment Layer
Light|layer.newAdjustmentLayer.light
Brightness/Contrast|layer.newAdjustmentLayer.brightnessContrast
Colour and vibrance|layer.newAdjustmentLayer.vibrance
Clarity and dehaze|layer.newAdjustmentLayer.clarityDehaze
Grain|layer.newAdjustmentLayer.grain
Levels|layer.newAdjustmentLayer.levels
Curves|layer.newAdjustmentLayer.curves
Exposure|layer.newAdjustmentLayer.exposure
Hue/Saturation|layer.newAdjustmentLayer.hueSaturation
Colour Balance|layer.newAdjustmentLayer.colorBalance
Black & White|layer.newAdjustmentLayer.blackWhite
Photo Filter|layer.newAdjustmentLayer.photoFilter
Channel Mixer|layer.newAdjustmentLayer.channelMixer
Colour Lookup|layer.newAdjustmentLayer.colorLookup
Selective Colour|layer.newAdjustmentLayer.selectiveColor
Invert|layer.newAdjustmentLayer.invert
Posterise|layer.newAdjustmentLayer.posterize
Threshold|layer.newAdjustmentLayer.threshold
Gradient Map|layer.newAdjustmentLayer.gradientMap
# New Filter Layer
Soft Blur Layer|layer.newFilterLayer.blur.blur
Softer Blur Layer|layer.newFilterLayer.blur.blurMore
Smooth Blur Layer|layer.newFilterLayer.blur.gaussianBlur
Square Blur Layer|layer.newFilterLayer.blur.boxBlur
Streak Blur Layer|layer.newFilterLayer.blur.motionBlur
Edge-Preserving Blur Layer|layer.newFilterLayer.blur.surfaceBlur
Sharpen Detail Layer|layer.newFilterLayer.sharpen.sharpen
Sharpen Strong Layer|layer.newFilterLayer.sharpen.sharpenMore
Edge Crisp Layer|layer.newFilterLayer.sharpen.sharpenEdges
Soft Mask Sharpen Layer|layer.newFilterLayer.sharpen.unsharpMask
Precision Sharpen Layer|layer.newFilterLayer.sharpen.smartSharpen
Add Grain Layer|layer.newFilterLayer.noise.addNoise
Smooth Specks Layer|layer.newFilterLayer.noise.despeckle
Median Smooth Layer|layer.newFilterLayer.noise.median
Dust Cleanup Layer|layer.newFilterLayer.noise.dustAndScratches
Tiles Layer|layer.newFilterLayer.pixelate.mosaic
Relief Layer|layer.newFilterLayer.stylize.emboss
Detect Edges Layer|layer.newFilterLayer.stylize.findEdges
Tone Flip Layer|layer.newFilterLayer.stylize.solarize
Detail Pass Layer|layer.newFilterLayer.other.highPass
Expand Darks Layer|layer.newFilterLayer.other.minimum
Expand Lights Layer|layer.newFilterLayer.other.maximum
= Layer/Style and masks
# Layer Style
Blending Options|layer.layerStyle.blendingOptions
Bevel & Emboss|layer.layerStyle.bevelEmboss
Stroke|layer.layerStyle.stroke
Inner Shadow|layer.layerStyle.innerShadow
Inner Glow|layer.layerStyle.innerGlow
Satin|layer.layerStyle.satin
Colour Overlay|layer.layerStyle.colorOverlay
Gradient Overlay|layer.layerStyle.gradientOverlay
Pattern Overlay|layer.layerStyle.patternOverlay
Outer Glow|layer.layerStyle.outerGlow
Drop Shadow|layer.layerStyle.dropShadow
Copy Layer Style|layer.layerStyle.copyLayerStyle
Paste Layer Style|layer.layerStyle.pasteLayerStyle
Clear Layer Style|layer.layerStyle.clear
Global Light|layer.layerStyle.globalLight
Create Layer|layer.layerStyle.createLayer
Hide All Effects|layer.layerStyle.hideAllEffects
Scale Effects|layer.layerStyle.scaleEffects
# Smart Filter
Disable Smart Filters|layer.smartFilter.disableSmartFilters
Delete Filter Mask|layer.smartFilter.deleteFilterMask
Disable Filter Mask|layer.smartFilter.disableFilterMask
Blending Options|layer.smartFilter.blendingOptions
Clear Smart Filters|layer.smartFilter.clearSmartFilters
# Layer Mask
Reveal All|layer.layerMask.revealAll
Hide All|layer.layerMask.hideAll
Reveal Selection|layer.layerMask.revealSelection
Hide Selection|layer.layerMask.hideSelection
From Transparency|layer.layerMask.fromTransparency
Delete|layer.layerMask.delete
Apply|layer.layerMask.apply
Enable Layer Mask|layer.layerMask.enabled
Link Layer Mask|layer.layerMask.linked
# Vector Mask
Reveal All|layer.vectorMask.revealAll
Hide All|layer.vectorMask.hideAll
Current Path|layer.vectorMask.currentPath
Delete|layer.vectorMask.delete
Enable Vector Mask|layer.vectorMask.enabled
Link Vector Mask|layer.vectorMask.linked
= Layer/Smart, video, rasterise
# Smart Objects
Convert to Smart Object|layer.smartObjects.convertToSmartObject
New Smart Object via Copy|layer.smartObjects.newSmartObjectViaCopy
Show in Folder|layer.smartObjects.revealInFinder
Update Modified Content|layer.smartObjects.updateModifiedContent
Update All Modified Content|layer.smartObjects.updateAllModifiedContent
Edit Contents|layer.smartObjects.editContents
Reset Transform|layer.smartObjects.resetTransform
Relink to File|layer.smartObjects.relinkToFile
Replace Contents|layer.smartObjects.replaceContents
Export Contents|layer.smartObjects.exportContents
Embed Linked|layer.smartObjects.convertToEmbedded
Embed All Linked|layer.smartObjects.embedAllLinked
Convert to Linked|layer.smartObjects.convertToLinked
Convert to Layers|layer.smartObjects.convertToLayers
Rasterise|layer.smartObjects.rasterize
# Stack Mode
None|layer.smartObjects.stackMode.none
Entropy|layer.smartObjects.stackMode.entropy
Kurtosis|layer.smartObjects.stackMode.kurtosis
Maximum|layer.smartObjects.stackMode.maximum
Mean|layer.smartObjects.stackMode.mean
Median|layer.smartObjects.stackMode.median
Minimum|layer.smartObjects.stackMode.minimum
Range|layer.smartObjects.stackMode.range
Skewness|layer.smartObjects.stackMode.skewness
Standard Deviation|layer.smartObjects.stackMode.standardDeviation
Summation|layer.smartObjects.stackMode.summation
Variance|layer.smartObjects.stackMode.variance
# Video Layers
New Blank Video Layer|layer.videoLayers.newBlankVideoLayer
New Video Layer from File|layer.videoLayers.newVideoLayerFromFile
Insert Blank Frame|layer.videoLayers.insertBlankFrame
Duplicate Frame|layer.videoLayers.duplicateFrame
Delete Frame|layer.videoLayers.deleteFrame
Replace Footage|layer.videoLayers.replaceFootage
Interpret Footage|layer.videoLayers.interpretFootage
Show Altered Video|layer.videoLayers.showAlteredVideo
Restore Frame|layer.videoLayers.restoreFrame
Restore All Frames|layer.videoLayers.restoreAllFrames
Reload Frame|layer.videoLayers.reloadFrame
Rasterise|layer.videoLayers.rasterize
# Rasterise
Type|layer.rasterize.type
Shape|layer.rasterize.shape
Fill Content|layer.rasterize.fillContent
Vector Mask|layer.rasterize.vectorMask
Smart Object|layer.rasterize.smartObject
Video|layer.rasterize.video
Layer Style|layer.rasterize.layerStyle
Layer|layer.rasterize.layer
All Layers|layer.rasterize.allLayers
= Layer/Arrange
# Arrange
Bring to Front|layer.arrange.bringToFront
Bring Forward|layer.arrange.bringForward
Send Backward|layer.arrange.sendBackward
Send to Back|layer.arrange.sendToBack
Reverse|layer.arrange.reverse
# Combine Shapes
Unite Shapes|layer.combineShapes.unite
Subtract Front Shape|layer.combineShapes.subtractFrontShape
Unite Shapes at Overlap|layer.combineShapes.intersectShapeAreas
Subtract Shapes at Overlap|layer.combineShapes.excludeOverlappingShapes
# Align
Top Edges|layer.align.topEdges
Vertical Centres|layer.align.verticalCenters
Bottom Edges|layer.align.bottomEdges
Left Edges|layer.align.leftEdges
Horizontal Centres|layer.align.horizontalCenters
Right Edges|layer.align.rightEdges
# Distribute
Top Edges|layer.distribute.topEdges
Vertical Centres|layer.distribute.verticalCenters
Bottom Edges|layer.distribute.bottomEdges
Left Edges|layer.distribute.leftEdges
Horizontal Centres|layer.distribute.horizontalCenters
Right Edges|layer.distribute.rightEdges
Horizontally|layer.distribute.horizontally
Vertically|layer.distribute.vertically
# Matting
Colour Decontaminate|layer.matting.colorDecontaminate
Defringe|layer.matting.defringe
Remove Black Matte|layer.matting.removeBlackMatte
Remove White Matte|layer.matting.removeWhiteMatte
# Also here
Merge Shape Components|
Merge Down|
Merge Group|
= Type/Type
# Type
Create Work Path|type.createWorkPath
Convert to Shape|type.convertToShape
Rasterise Type Layer|type.rasterizeTypeLayer
Convert Point and Paragraph Text|type.convertTextShape
Warp Text|type.warpText
Match Font|type.matchFont
Update All Text Layers|type.updateAllTextLayers
Manage Missing Fonts|type.resolveMissingFonts
Paste Lorem Ipsum|type.pasteLoremIpsum
Load Default Type Styles|type.loadDefaultTypeStyles
Save Default Type Styles|type.saveDefaultTypeStyles
# Panels
Character Panel|type.panels.character
Paragraph Panel|type.panels.paragraph
Glyphs Panel|type.panels.glyphs
Character Styles Panel|type.panels.characterStyles
Paragraph Styles Panel|type.panels.paragraphStyles
# Anti-Alias
None|type.antiAlias.none
Sharp|type.antiAlias.sharp
Crisp|type.antiAlias.crisp
Strong|type.antiAlias.strong
Smooth|type.antiAlias.smooth
Windows LCD|type.antiAlias.windowsLcd
Windows|type.antiAlias.windows
# Convert to Dynamic Text
Block|type.dynamicText.block
Circle|type.dynamicText.circle
Arch|type.dynamicText.arch
Bow|type.dynamicText.bow
# Font Preview Size
Small|type.fontPreviewSize.small
Medium|type.fontPreviewSize.medium
Large|type.fontPreviewSize.large
Extra Large|type.fontPreviewSize.extraLarge
Huge|type.fontPreviewSize.huge
# Orientation and Language Options
Horizontal|type.orientation.horizontal
Vertical|type.orientation.vertical
Default Features|type.languageOptions.defaultFeatures
East Asian Features|type.languageOptions.eastAsianFeatures
Middle Eastern Features|type.languageOptions.middleEasternFeatures
Middle Eastern & South Asian Composer|type.languageOptions.middleEasternAndSouthAsianComposer
= Type/OpenType
# OpenType
Standard Ligatures|type.openType.standardLigatures
Contextual Alternates|type.openType.contextualAlternates
Discretionary Ligatures|type.openType.discretionaryLigatures
Swash|type.openType.swash
Oldstyle|type.openType.oldstyle
Stylistic Alternates|type.openType.stylisticAlternates
Titling Alternates|type.openType.titlingAlternates
Ornaments|type.openType.ornaments
Ordinals|type.openType.ordinals
Fractions|type.openType.fractions
Justification Alternates|type.openType.justificationAlternates
Proportional Metrics|type.openType.proportionalMetrics
Kana|type.openType.kana
Roman Italics|type.openType.romanItalics
Japanese 78|type.openType.japanese78
Japanese Expert|type.openType.japaneseExpert
Japanese Traditional|type.openType.japaneseTraditional
# Numerals
Default|type.openType.numerals.default
Lining|type.openType.numerals.lining
Oldstyle|type.openType.numerals.oldstyle
Proportional|type.openType.numerals.proportional
Tabular|type.openType.numerals.tabular
Proportional Lining|type.openType.numerals.proportionalLining
Tabular Lining|type.openType.numerals.tabularLining
Proportional Oldstyle|type.openType.numerals.proportionalOldstyle
Tabular Oldstyle|type.openType.numerals.tabularOldstyle
# Stylistic Sets
Set 1|type.openType.stylisticSets.set1
Set 2|type.openType.stylisticSets.set2
Set 3|type.openType.stylisticSets.set3
Set 4|type.openType.stylisticSets.set4
Set 5|type.openType.stylisticSets.set5
Set 6|type.openType.stylisticSets.set6
Set 7|type.openType.stylisticSets.set7
Set 8|type.openType.stylisticSets.set8
Set 9|type.openType.stylisticSets.set9
Set 10|type.openType.stylisticSets.set10
Set 11|type.openType.stylisticSets.set11
Set 12|type.openType.stylisticSets.set12
Set 13|type.openType.stylisticSets.set13
Set 14|type.openType.stylisticSets.set14
Set 15|type.openType.stylisticSets.set15
Set 16|type.openType.stylisticSets.set16
Set 17|type.openType.stylisticSets.set17
Set 18|type.openType.stylisticSets.set18
Set 19|type.openType.stylisticSets.set19
Set 20|type.openType.stylisticSets.set20
# Fonts and text boxes
Replace All Missing Fonts|
Resolve Missing Fonts|
Convert to Paragraph Text|
Convert to Point Text|
Edit Text|
= Select/
# Select
# Select
All|select.all
Deselect|select.deselect
Reselect|select.reselect
Inverse|select.inverse
Convert to Shape|select.convertToShape
All Layers|select.allLayers
Deselect Layers|select.deselectLayers
Find Layers|select.findLayers
Isolate Layers|select.isolateLayers
Colour Range|select.colorRange
Focus Area|select.focusArea
Subject|select.subject
Sky|select.sky
Select and Mask|select.selectAndMask
Grow|select.grow
Similar|select.similar
Transform Selection|select.transformSelection
Edit in Quick Mask Mode|select.editInQuickMaskMode
Load Selection|select.loadSelection
Save Selection|select.saveSelection
# Modify
Border|select.modify.border
Smooth|select.modify.smooth
Expand|select.modify.expand
Contract|select.modify.contract
Feather|select.modify.feather
# New in brushFlow
Paint with any brush|
Follow a guide|
Hold to snap|
Drag to set the threshold|
Feather with pen pressure|
= Filter/Blur, distort, noise
# Whole screen
Repeat Filter|filter.lastFilter
Convert to Live Filters|filter.convertForSmartFilters
Filter Browser|filter.filterGallery
Raw Develop|filter.cameraRaw
Wide Angle Fix|filter.adaptiveWideAngle
Lens Fix|filter.lensCorrection
Fluid Warp|filter.liquify
Perspective Grid|filter.vanishingPoint
# Blur
Mean Blur|filter.blur.average
Soft Blur|filter.blur.blur
Softer Blur|filter.blur.blurMore
Square Blur|filter.blur.boxBlur
Smooth Blur|filter.blur.gaussianBlur
Optical Blur|filter.blur.lensBlur
Streak Blur|filter.blur.motionBlur
Circular Blur|filter.blur.radialBlur
Shaped Blur|filter.blur.shapeBlur
Adaptive Blur|filter.blur.smartBlur
Edge-Preserving Blur|filter.blur.surfaceBlur
# Focus Blurs
Area Blur|filter.blurGallery.fieldBlur
Aperture Blur|filter.blurGallery.irisBlur
Tilt Focus|filter.blurGallery.tiltShift
Trail Blur|filter.blurGallery.pathBlur
Rotate Blur|filter.blurGallery.spinBlur
# Distort
Displace Map|filter.distort.displace
Squeeze|filter.distort.pinch
Polar Mapping|filter.distort.polarCoordinates
Ripples|filter.distort.ripple
Slant|filter.distort.shear
Bulge|filter.distort.spherize
Swirl|filter.distort.twirl
Waves|filter.distort.wave
Zigzag Waves|filter.distort.zigZag
# Noise
Add Grain|filter.noise.addNoise
Smooth Specks|filter.noise.despeckle
Dust Cleanup|filter.noise.dustAndScratches
Median Smooth|filter.noise.median
Denoise|filter.noise.reduceNoise
= Filter/Pixelate to other
# Pixelate
Dot Screen|filter.pixelate.colorHalftone
Crystal Cells|filter.pixelate.crystallize
Facets|filter.pixelate.facet
Fragments|filter.pixelate.fragment
Stipple|filter.pixelate.mezzotint
Tiles|filter.pixelate.mosaic
Dotify|filter.pixelate.pointillize
# Render
Fire|filter.render.flame
Frame Border|filter.render.pictureFrame
Foliage|filter.render.tree
Cloud Texture|filter.render.clouds
Cloud Contrast|filter.render.differenceClouds
Fibre Texture|filter.render.fibers
Light Flare|filter.render.lensFlare
Light Studio|filter.render.lightingEffects
Relight|filter.render.relight
# Sharpen
Sharpen Detail|filter.sharpen.sharpen
Edge Crisp|filter.sharpen.sharpenEdges
Sharpen Strong|filter.sharpen.sharpenMore
Precision Sharpen|filter.sharpen.smartSharpen
Soft Mask Sharpen|filter.sharpen.unsharpMask
# Stylise
Scatter|filter.stylize.diffuse
Relief|filter.stylize.emboss
Extrude|filter.stylize.extrude
Detect Edges|filter.stylize.findEdges
Oil Paint|filter.stylize.oilPaint
Tone Flip|filter.stylize.solarize
Tiles|filter.stylize.tiles
Contour Lines|filter.stylize.traceContour
Wind Streaks|filter.stylize.wind
# Video and other
De-Interlace|filter.video.deInterlace
Broadcast Colours|filter.video.ntscColors
Custom Kernel|filter.other.custom
HSB/HSL|filter.other.hsbHsl
Detail Pass|filter.other.highPass
Expand Lights|filter.other.maximum
Expand Darks|filter.other.minimum
Offset|filter.other.offset
Colour to Alpha|filter.other.colorToAlpha
Fade|edit.fade
Install Plug-in|plugin.install
= View/Zoom, proof and pixels
# Zoom, colour and extras
Proof Colours|view.proofColors
Gamut Warning|view.gamutWarning
Pixel Aspect Ratio Correction|view.pixelAspectRatioCorrection
32-bit Preview Options|view.thirtyTwoBitPreviewOptions
Zoom In|view.zoomIn
Zoom Out|view.zoomOut
Fit on Screen|view.fitOnScreen
Fit Layer(s) on Screen|view.fitLayersOnScreen
Fit Artboard on Screen|view.fitArtboardOnScreen
100%|view.actualPixels
200%|view.twoHundredPercent
Print Size|view.printSize
Actual Size|view.actualSize
Flip Horizontal|view.flipHorizontal
Extras|view.extras
Rulers|view.rulers
Snap|view.snap
Lock Slices|view.lockSlices
Clear Slices|view.clearSlices
Pattern Preview|view.patternPreview
Pixel Art Preview|view.pixelArtPreview
# Proof Setup
Custom|view.proofSetup.custom
Working CMYK|view.proofSetup.workingCmyk
Working Cyan Plate|view.proofSetup.workingCyanPlate
Working Magenta Plate|view.proofSetup.workingMagentaPlate
Working Yellow Plate|view.proofSetup.workingYellowPlate
Working Black Plate|view.proofSetup.workingBlackPlate
Working CMY Plates|view.proofSetup.workingCmyPlate
Legacy Macintosh RGB (Gamma 1.8)|view.proofSetup.legacyMacintoshRgb
Internet Standard RGB (sRGB)|view.proofSetup.internetStandardRgb
Monitor RGB|view.proofSetup.monitorRgb
Colour Blindness - Protanopia-type|view.proofSetup.colorBlindnessProtanopia
Colour Blindness - Deuteranopia-type|view.proofSetup.colorBlindnessDeuteranopia
# Pixel Aspect Ratio
Custom Pixel Aspect Ratio|view.pixelAspectRatio.custom
Delete Pixel Aspect Ratio|view.pixelAspectRatio.delete
Reset Pixel Aspect Ratios|view.pixelAspectRatio.reset
Square|view.pixelAspectRatio.square
D1/DV NTSC (0.91)|view.pixelAspectRatio.d1DvNtsc
D1/DV PAL (1.09)|view.pixelAspectRatio.d1DvPal
D1/DV NTSC Widescreen (1.21)|view.pixelAspectRatio.d1DvNtscWidescreen
HDV 1080/DVCPRO HD 720 (1.33)|view.pixelAspectRatio.hdv1080
D1/DV PAL Widescreen (1.46)|view.pixelAspectRatio.d1DvPalWidescreen
Anamorphic 2:1 (2)|view.pixelAspectRatio.anamorphic2To1
DVCPRO HD 1080 (1.5)|view.pixelAspectRatio.dvcproHd1080
# Turn the view
Rotate View Left|
Rotate View Right|
Reset View|
Pixel Grid|
Brush Preview|
Select Layer Under Cursor|
= View/Show, snap and guides
# Screen Mode
Standard Screen Mode|view.screenMode.standard
Full Screen Mode With Menu Bar|view.screenMode.fullScreenWithMenuBar
Full Screen Mode|view.screenMode.fullScreen
# Show
Layer Edges|view.show.layerEdges
Selection Edges|view.show.selectionEdges
Target Path|view.show.targetPath
Grid|view.show.grid
Guides|view.show.guides
Canvas Guides|view.show.canvasGuides
Artboard Guides|view.show.artboardGuides
Artboard Names|view.show.artboardNames
Count|view.show.count
Smart Guides|view.show.smartGuides
Slices|view.show.slices
Notes|view.show.notes
Pattern Preview Tile Bounds|view.show.patternPreviewTileBounds
Mesh|view.show.mesh
Edit Pins|view.show.editPins
All|view.show.all
None|view.show.none
Show Extras Options|view.show.showExtrasOptions
# Snap To
Guides|view.snapTo.guides
Grid|view.snapTo.grid
Layers|view.snapTo.layers
Slices|view.snapTo.slices
Document Bounds|view.snapTo.documentBounds
All|view.snapTo.all
None|view.snapTo.none
# Guides
Edit Selected Guides|view.editSelectedGuides
Lock Guides|view.lockGuides
Clear Guides|view.clearGuides
Clear Selected Guides|view.clearSelectedGuides
Clear Selected Artboard Guides|view.clearSelectedArtboardGuides
Clear Canvas Guides|view.clearCanvasGuides
New Guide|view.newGuide
New Guide Layout|view.newGuideLayout
New Guides From Shape|view.newGuidesFromShape
# New in brushFlow
Symmetry|
Perspective guide|
Isometric grid|
2D grid|
Assisted drawing|
Reference picture|
Quick ring|
= Window/Panels and workspaces
# Panels
Actions|window.panel.actions
Adjustments|window.panel.adjustments
Brush Settings|window.panel.brushSettings
Brushes|window.panel.brushes
Channels|window.panel.channels
Character|window.panel.character
Character Styles|window.panel.characterStyles
Clone Source|window.panel.cloneSource
Colour|window.panel.color
Glyphs|window.panel.glyphs
Gradients|window.panel.gradients
Histogram|window.panel.histogram
History|window.panel.history
Info|window.panel.info
Layer Comps|window.panel.layerComps
Layers|window.panel.layers
Measurement Log|window.panel.measurementLog
Modifier Keys|window.panel.modifierKeys
Navigator|window.panel.navigator
Notes|window.panel.notes
Paragraph|window.panel.paragraph
Paragraph Styles|window.panel.paragraphStyles
Paths|window.panel.paths
Patterns|window.panel.patterns
Properties|window.panel.properties
Shapes|window.panel.shapes
Styles|window.panel.styles
Swatches|window.panel.swatches
Timeline|window.panel.timeline
Tool Presets|window.panel.toolPresets
Options|window.panel.options
Tools|window.panel.tools
Contextual Task Bar|window.panel.contextualTaskBar
# Workspace
Essentials (Default)|window.workspace.essentials
Graphic and Web|window.workspace.graphicAndWeb
Motion|window.workspace.motion
Painting|window.workspace.painting
Photography|window.workspace.photography
Pixel Art|window.workspace.pixelArt
Reset Workspace|workspace.reset
New Workspace|workspace.new
Delete Workspace|workspace.delete
Keyboard Shortcuts & Menus|edit.keyboardShortcuts
Lock Workspace|workspace.lock
# New in brushFlow
Drawing guides|
Harmony|
Time-lapse|
Reference picture|
= Window/Several images
# Arrange
Tile All Vertically|window.arrange.tileAllVertically
Tile All Horizontally|window.arrange.tileAllHorizontally
2-up Horizontal|window.arrange.twoUpHorizontal
2-up Vertical|window.arrange.twoUpVertical
3-up Horizontal|window.arrange.threeUpHorizontal
3-up Vertical|window.arrange.threeUpVertical
3-up Stacked|window.arrange.threeUpStacked
4-up|window.arrange.fourUp
6-up|window.arrange.sixUp
Consolidate All to Tabs|window.arrange.consolidateAllToTabs
Cascade|window.arrange.cascade
Tile|window.arrange.tile
Float in Window|window.arrange.floatInWindow
Float All in Windows|window.arrange.floatAllInWindows
Match Zoom|window.arrange.matchZoom
Match Location|window.arrange.matchLocation
Match Rotation|window.arrange.matchRotation
Match All|window.arrange.matchAll
New Window|window.arrange.newWindowForDocument
# Move between images
Next Document|
Previous Document|
Next Mode|
# Panels
Float Panel|
Dock Panel|
Group Panels|
Close Panel|
Minimise all panels|
# Appearance
Studio dark|
Studio light|
Sync with System|
Darken Interface|
Lighten Interface|
More themes|
"""
