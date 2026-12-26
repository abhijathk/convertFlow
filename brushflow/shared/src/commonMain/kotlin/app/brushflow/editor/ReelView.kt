package app.brushflow.editor

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Tabs
import app.brushflow.ui.Toggle
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.tap
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

/** What can be made of an animation. */
enum class Film { Video, Gif, Files }

/** True while the timeline or the frames have the side panel. Tools and tasks with a panel of their own come first. */
val Editor.showsReel get() = reel.on && pane == null && task == null && !showsBrush && !showsTools && picture?.quickMask != true

@Composable
fun ColumnScope.ReelSide(e: Editor) {
    ReelTabs(e)
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(13.dp)) {
        when (e.reel.tab) {
            ReelTab.Video -> { VideoWork(e); VideoMore(e) }
            ReelTab.Frame -> { FrameWork(e); Onions(e); FrameMore(e) }
            ReelTab.Layers -> LayerTabBody(e)
        }
    }
}

/** The same upright, in two columns. */
@Composable
fun WideReel(e: Editor) = Column(Modifier.fillMaxSize(), Arrangement.spacedBy(13.dp)) {
    ReelTabs(e)
    @Composable
    fun part(content: @Composable ColumnScope.() -> Unit) = Modifier.verticalScroll(rememberScrollState()).let { it to content }
    Row(Modifier.weight(1f), Arrangement.spacedBy(18.dp)) {
        val (one, a) = part { when (e.reel.tab) { ReelTab.Video -> VideoWork(e); ReelTab.Frame -> { FrameWork(e); FrameMore(e) }; ReelTab.Layers -> LayerRows(e) } }
        val (two, b) = part { when (e.reel.tab) { ReelTab.Video -> VideoMore(e); ReelTab.Frame -> Onions(e); ReelTab.Layers -> LayerSettings(e) } }
        Column(Modifier.weight(1f).then(one), Arrangement.spacedBy(11.dp), content = a)
        Column(Modifier.weight(1f).then(two), Arrangement.spacedBy(11.dp), content = b)
    }
}

@Composable
private fun ReelTabs(e: Editor) = Tabs(ReelTab.entries, e.reel.tab, Modifier.fillMaxWidth()) { e.reel.choose(it) }

@Composable
private fun LayerTabBody(e: Editor) {
    LayerRows(e)
    Heading("Selected layer")
    LayerSettings(e)
}

// --- frames ---

@Composable
private fun FrameWork(e: Editor) {
    val r = e.reel
    val place = r.placeInHand()
    val held = r.current?.let(r::hold) ?: 1
    Heading(
        when {
            place == Place.Background -> "Background"
            place == Place.Front -> "In front"
            r.at < 0 -> "No frames yet"
            else -> "Frame ${r.at + 1}"
        },
    )
    val any = r.at >= 0
    Acts(2,
        Act("Insert Blank Frame") { r.add() }, Act("Duplicate Frame", any) { r.duplicate() },
        Act("Delete Frame", any) { r.delete() }, Act("Hold 2 frames", any, on = held == 2, new = true) { r.holdFor(if (held == 2) 1 else 2) },
    )
    if (held > 1) {
        var v by remember(r.current, held) { mutableStateOf(held.toFloat()) }
        ValueSlider("Stays for", v, 1f..24f, Modifier.fillMaxWidth(), text = { it.roundToInt().let { n -> if (n == 1) "1 frame" else "$n frames" } }, onDone = { r.holdFor(v.roundToInt()) }) { v = it }
    }
}

@Composable
private fun Onions(e: Editor) {
    val r = e.reel
    Heading("Onion Skins")
    ValueSlider("Frames each side", r.notes.onion.toFloat(), 0f..MOST_ONIONS, Modifier.fillMaxWidth(), text = { if (it < .5f) "Off" else "${it.roundToInt()}" }) { v ->
        if (v.roundToInt() != r.notes.onion) r.change { copy(onion = v.roundToInt()) }
    }
    ValueSlider("Strength", r.notes.strength, 0f..100f, Modifier.fillMaxWidth()) { v -> r.change { copy(strength = v) } }
    Toggle("Colour before and after", r.notes.coloured) { on -> r.change { copy(coloured = on) } }
    Toggle("Loop back and forth", r.notes.bounce) { on -> r.change { copy(bounce = on) } }
}

@Composable
private fun FrameMore(e: Editor) {
    val r = e.reel
    Heading("Change")
    Acts(2,
        Act("All frames", on = r.notes.all, new = true) { r.change { copy(all = true) } },
        Act("This frame", on = !r.notes.all, new = true) { r.change { copy(all = false) } },
    )
    Heading("Background and front")
    val place = r.placeInHand()
    Acts(2,
        Act("Keep as background", place != null, on = place == Place.Background, new = true) { r.place(Place.Background) },
        Act("Keep in front", place != null, on = place == Place.Front, new = true) { r.place(Place.Front) },
    )
    Heading("Send out")
    val any = r.frames().isNotEmpty()
    Acts(2,
        Act("Render Video", any) { film(e, Film.Video) }, Act("Export GIF", any, new = true) { film(e, Film.Gif) },
        Act("Frames to Files", any) { film(e, Film.Files) }, Act("Layers to Files") { e.menu("file.export.layersToFiles") },
    )
}

private fun film(e: Editor, kind: Film) {
    e.reel.stop()
    val once = e.reel.beats()
    val row = if (e.reel.notes.bounce && !e.reel.video && kind != Film.Files && once.size > 2) once + once.asReversed().drop(1).dropLast(1) else once
    e.links?.film?.invoke(kind, row, e.reel.rate)
}

private const val MOST_ONIONS = 5f

// --- video ---

@Composable
private fun VideoWork(e: Editor) {
    val can = e.can()
    @Composable
    fun act(name: String, id: String) = Act(name, can(id)) { e.command(id) }
    Heading("Video Layers")
    Acts(2,
        act("New Blank Video Layer", "layer.videoLayers.newBlankVideoLayer"),
        Act("New Video Layer from File") { e.links?.footage?.invoke { path -> e.command("layer.videoLayers.newVideoLayerFromFile", one("path", path)) } },
        Act("Video Frames to Layers") { e.links?.footage?.invoke { path -> e.command("file.import.videoFramesToLayers", one("path", path)) } },
        act("Rasterise", "layer.videoLayers.rasterize"),
    )
    Heading("Frames")
    Acts(2,
        act("Insert Blank Frame", "layer.videoLayers.insertBlankFrame"), act("Duplicate Frame", "layer.videoLayers.duplicateFrame"),
        act("Delete Frame", "layer.videoLayers.deleteFrame"), act("Restore Frame", "layer.videoLayers.restoreFrame"),
        act("Restore All Frames", "layer.videoLayers.restoreAllFrames"), act("Reload Frame", "layer.videoLayers.reloadFrame"),
    )
}

@Composable
private fun VideoMore(e: Editor) {
    val can = e.can()
    val footage = e.picture?.active?.video == true
    var rate by remember { mutableStateOf(false) }
    Heading("Footage")
    Acts(2,
        Act("Replace Footage", footage) { e.links?.footage?.invoke { path -> e.command("layer.videoLayers.replaceFootage", one("path", path)) } },
        Act("Interpret Footage", can("layer.videoLayers.interpretFootage")) { rate = true },
    )
    if (rate) NameWindow("Interpret Footage", "Frames each second of this footage. The timeline follows it.", "${e.reel.timeline?.fps?.let(::number) ?: 30}".removeSuffix(".0"), { rate = false }, "Apply") { t ->
        val v = t.toFloatOrNull()
        if (v == null) e.say("Type a number") else e.command("layer.videoLayers.interpretFootage") { put("fps", v) }
    }
    Toggle("Show Altered Video", e.picture?.active?.altered == true, enabled = footage) { e.command("layer.videoLayers.showAlteredVideo") }
    Heading("Send out")
    Acts(2, Act("Render Video") { film(e, Film.Video) }, Act("Export GIF", new = true) { film(e, Film.Gif) })
}

// --- the bar below the picture ---

@Composable
fun ReelBar(e: Editor, modifier: Modifier, plain: Boolean) {
    val p = LocalPalette.current
    val r = e.reel
    val look = if (plain) modifier else modifier.clip(RoundedCornerShape(23.dp)).background(p.panel).padding(horizontal = 14.dp, vertical = if (r.video) 10.dp else 12.dp)
    Column(look, Arrangement.spacedBy(if (r.video) 6.dp else 12.dp)) { if (r.video) Tracks(e, plain) else Strip(e, plain) }
}

@Composable
private fun PlayButton(r: Reel) {
    val p = LocalPalette.current
    IconButton(if (r.playing) Lines.Pause else Lines.Play, if (r.playing) "Pause" else "Play", ground = p.accent, ink = p.onAccent) { r.play() }
}

@Composable
private fun Strip(e: Editor, plain: Boolean) {
    val r = e.reel
    val all = r.frames()
    val p = LocalPalette.current
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        IconButton(Lines.SkipBack, "First frame") { all.firstOrNull()?.let { r.pick(it.base.id) } }
        PlayButton(r)
        IconButton(Lines.SkipForward, "Last frame") { all.lastOrNull()?.let { r.pick(it.base.id) } }
        IconButton(Lines.Repeat, "Loop", ink = if (r.notes.loop) p.text else p.secondary.copy(alpha = .5f)) { r.change { copy(loop = !loop) } }
        ValueSlider("Speed", r.notes.fps, 1f..30f, Modifier.weight(1f), text = { it.roundToInt().let { n -> if (n == 1) "1 frame a second" else "$n frames a second" } }) { v ->
            if (v.roundToInt() != r.notes.fps.roundToInt()) r.change { copy(fps = v.roundToInt().toFloat()) }
        }
        if (!plain) {
            ValueSlider("Onion skin", r.notes.onion.toFloat(), 0f..MOST_ONIONS, Modifier.weight(1f), text = { it.roundToInt().let { n -> if (n == 0) "Off" else if (n == 1) "1 frame each side" else "$n frames each side" } }) { v ->
                if (v.roundToInt() != r.notes.onion) r.change { copy(onion = v.roundToInt()) }
            }
            Choice("Add frame", icon = Lines.Plus, side = 16.dp) { r.add(last = true) }
        }
    }
    val state = rememberLazyListState()
    val now = if (r.playing) r.playedAt else r.at
    LaunchedEffect(now) { if (now >= 0 && state.layoutInfo.visibleItemsInfo.none { it.index == now && it.offset >= 0 && it.offset + it.size <= state.layoutInfo.viewportEndOffset }) state.animateScrollToItem((now - 1).coerceAtLeast(0)) }
    LazyRow(Modifier.fillMaxWidth().heightIn(min = 90.dp), state, horizontalArrangement = Arrangement.spacedBy(12.dp), contentPadding = androidx.compose.foundation.layout.PaddingValues(3.dp)) {
        items(all, { it.base.id }) { f ->
            val i = all.indexOf(f)
            Column(
                Modifier.width(96.dp).semantics { selected = i == now }.tap("Frame ${i + 1}") { r.pick(f.base.id) },
                Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally,
            ) {
                Box(Modifier.size(96.dp, 64.dp).drawBehind { if (i == now) drawRoundRect(p.accent, Offset(-3.dp.toPx(), -3.dp.toPx()), Size(size.width + 6.dp.toPx(), size.height + 6.dp.toPx()), CornerRadius(15.dp.toPx())) }.clip(RoundedCornerShape(12.dp)).background(p.control)) {
                    r.small[f.base.id]?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
                }
                val long = r.hold(f.base.id)
                Label(if (long > 1) "${i + 1} × $long" else "${i + 1}", size = 13, weight = FontWeight.SemiBold)
            }
        }
        if (plain) item {
            Box(Modifier.size(96.dp, 64.dp).clip(RoundedCornerShape(12.dp)).background(p.control).tap("Add frame") { r.add(last = true) }, Alignment.Center) { LineIcon(Lines.Plus, p.text) }
        }
    }
}

private fun time(frame: Int, fps: Float): String {
    val tenths = (frame / fps * 10).toInt()
    return "${tenths / 600}:${(tenths / 10 % 60).toString().padStart(2, '0')}.${tenths % 10}"
}

@Composable
private fun Tracks(e: Editor, plain: Boolean) {
    val r = e.reel
    val p = LocalPalette.current
    val t = r.timeline ?: Timeline()
    var length by remember { mutableStateOf(false) }
    val now = if (r.playing) r.playedAt else t.current
    LaunchedEffect(r.videoOnion, t.current, e.picture?.revision, r.playing) { if (!r.playing) r.drawVideoOnions() }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        IconButton(Lines.SkipBack, "First frame") { r.stop(); r.scrub(0) }
        PlayButton(r)
        IconButton(Lines.SkipForward, "Last frame") { r.stop(); r.scrub(t.duration - 1) }
        Box(Modifier.height(48.dp).tap("Set the length") { length = true }.padding(horizontal = 10.dp), Alignment.Center) {
            Label("${time(now, t.fps)} of ${time(t.duration, t.fps)}", weight = FontWeight.SemiBold)
        }
        var rate by remember(t.fps) { mutableStateOf(t.fps) }
        ValueSlider("Frame Rate", rate, 1f..60f, Modifier.weight(1f), text = { it.roundToInt().toString() }, onDone = { r.setTimeline { put("fps", rate.roundToInt()) } }) { rate = it }
        ValueSlider("Onion Skins", r.videoOnion.toFloat(), 0f..MOST_ONIONS, Modifier.weight(1f), text = { if (it < .5f) "Off" else it.roundToInt().toString() }) { r.videoOnion = it.roundToInt() }
    }
    if (length) NameWindow("Length", "How many seconds the timeline runs.", number(t.duration / t.fps).toString().removeSuffix(".0"), { length = false }, "Apply") { typed ->
        val v = typed.toFloatOrNull()
        if (v == null || v <= 0) e.say("Type a number of seconds") else r.setTimeline { put("duration", (v * t.fps).roundToInt().coerceAtLeast(1)) }
    }
    val rows = t.tracks.filter { it.kind == "video" }
    val names = if (plain) 120.dp else 104.dp
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val wide = maxWidth - names - 10.dp
        val scrub by rememberUpdatedState<(Float) -> Unit> { x -> r.stop(); r.scrub((x * t.duration).toInt()) }
        Column(Modifier.heightIn(max = 144.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
            if (rows.isEmpty()) Box(Modifier.height(44.dp), Alignment.CenterStart) { Label("Every layer above the background gets a track here.", size = 13, colour = p.secondary) }
            for (row in rows) {
                val l = e.picture?.layers?.firstOrNull { it.id == row.layer }
                Row(Modifier.fillMaxWidth().height(44.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                    Row(Modifier.width(names).height(44.dp).tap("Track ${row.name}") { row.layer?.let { id -> e.command("layer.select") { put("layer", id) } } }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                        LineIcon(if (l == null) Lines.Image else if (l.video) Lines.Film else iconOf(l), p.text, 16.dp)
                        Label(row.name, size = 13, weight = FontWeight.SemiBold, colour = if (l?.selected == true) p.accent else p.text)
                    }
                    Box(Modifier.weight(1f).height(36.dp).clip(RoundedCornerShape(10.dp)).background(p.control)) {
                        val clip = row.clip ?: Timeline.Clip(0, t.duration)
                        val k = wide / t.duration
                        Box(Modifier.offset(x = k * clip.start).width(k * clip.length).fillMaxHeight().clip(RoundedCornerShape(10.dp)).background(trackColour(l)))
                    }
                }
            }
        }
        Box(Modifier.padding(start = names + 10.dp).matchParentSize().semantics { contentDescription = "Playhead" }.pointerInput(Unit) {
            awaitEachGesture {
                val d = awaitFirstDown()
                scrub((d.position.x / size.width).coerceIn(0f, 1f))
                drag(d.id) { it.consume(); scrub((it.position.x / size.width).coerceIn(0f, 1f)) }
            }
        }) {
            Box(Modifier.offset(x = wide * (now / t.duration.toFloat())).width(3.dp).fillMaxHeight().clip(RoundedCornerShape(2.dp)).background(p.accent))
        }
    }
}

private fun trackColour(l: app.brushflow.engine.Layer?) = when {
    l?.video == true -> Color(0xFF2F8F94)
    l?.kind == "Type" || l?.kind == "Text" || l?.kind == "Shape" -> Color(0xFF5B62B8)
    else -> Color(0xFFA86A2C)
}

/** The frames around the one in hand, or the picture of the moment while playing, over the picture. */
internal fun DrawScope.reel(e: Editor) {
    val r = e.reel
    if (!r.on) return
    val size = e.view.picture
    val to = IntSize(size.width.roundToInt(), size.height.roundToInt())
    withTransform({ transform(e.view.matrix) }) {
        val film = r.shown
        if (film != null) drawImage(film, dstOffset = IntOffset.Zero, dstSize = to, filterQuality = FilterQuality.Low)
        else for (o in r.onions) drawImage(
            o.image, dstOffset = IntOffset.Zero, dstSize = to, alpha = o.alpha, filterQuality = FilterQuality.Low,
            colorFilter = o.tint?.let { ColorFilter.tint(it.copy(alpha = .75f), BlendMode.SrcAtop) },
        )
    }
}
