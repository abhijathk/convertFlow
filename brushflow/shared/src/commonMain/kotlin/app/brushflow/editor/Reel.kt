package app.brushflow.editor

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import app.brushflow.engine.EngineJson
import app.brushflow.engine.Layer
import app.brushflow.engine.Picture
import app.brushflow.engine.imageOf
import app.brushflow.util.nowMillis
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** What an outer layer is to an animation: one of its frames, or something that stays behind or in front of them all. */
@Serializable
enum class Place { Frame, Background, Front }

/** What an animation is besides its layers. It is kept beside the picture. */
@Serializable
data class ReelNotes(
    /** The layers are frames for good, not only while the panel is open. */
    val animated: Boolean = false,
    val fps: Float = 12f,
    /** How many frames before and after show through, and how strongly in percent. */
    val onion: Int = 1,
    val strength: Float = 26f,
    val coloured: Boolean = true,
    val bounce: Boolean = false,
    val loop: Boolean = true,
    /** Filters and adjustments change every frame, not only the one in hand. */
    val all: Boolean = true,
    /** Layers by their number, where they are something else than their kind suggests. */
    val places: Map<Long, Place> = emptyMap(),
    /** How many frames long a layer stays, where that is more than one. */
    val holds: Map<Long, Int> = emptyMap(),
)

enum class ReelTab { Video, Frame, Layers }

/** An outer layer with those clipped to it. */
class FrameUnit(val base: Layer, val parts: List<Layer>)

/** The timeline of PhotoCraft with its tracks. */
@Serializable
data class Timeline(
    val current: Int = 0, val duration: Int = 1, val fps: Float = 30f, val tracks: List<Track> = emptyList(),
) {
    @Serializable
    data class Track(val kind: String = "video", val name: String = "", val layer: Long? = null, val clip: Clip? = null)

    @Serializable
    data class Clip(val start: Int = 0, val length: Int = 1)
}

/** Another frame that shows through the one in hand. */
class Onion(val image: ImageBitmap, val tint: Color?, val alpha: Float)

/**
 * Animation. The Frame tab takes each outer layer of the picture for a frame and shows one at a time. The Video tab is
 * PhotoCraft's timeline with its video layers.
 */
@Stable
class Reel(private val e: Editor, private val scope: CoroutineScope) {
    var on by mutableStateOf(false)
        private set
    var tab by mutableStateOf(ReelTab.Video)
        private set

    /** The timeline is below the picture, not the row of frames. */
    var video by mutableStateOf(true)
        private set
    var notes by mutableStateOf(ReelNotes())
        private set

    /** The number of the layer that is the frame in hand. */
    var current by mutableStateOf<Long?>(null)
        private set
    val small = mutableStateMapOf<Long, ImageBitmap>()
    var onions by mutableStateOf<List<Onion>>(emptyList())
        private set
    var timeline by mutableStateOf<Timeline?>(null)
        private set

    val turning get() = on && !video

    fun change(how: ReelNotes.() -> ReelNotes) {
        notes = notes.how()
        e.touch()
        align()
        draw()
    }

    /** Another picture has opened. */
    fun load(kept: ReelNotes?) {
        stop()
        on = false
        notes = kept ?: ReelNotes()
        current = null
        before = emptyMap()
        lastIn.clear()
        small.clear()
        alone.clear()
        onions = emptyList()
        timeline = null
        if (notes.animated) open()
    }

    // --- which layers are frames ---

    private fun units(p: Picture): List<FrameUnit> {
        val made = mutableListOf<MutableList<Layer>>()
        for (l in p.layers.filter { it.depth == 0 }.asReversed()) if (l.clipped && made.isNotEmpty()) made.last() += l else made += mutableListOf(l)
        return made.map { FrameUnit(it[0], it) }
    }

    private fun placeOf(l: Layer, first: Boolean) = notes.places[l.id] ?: when {
        first && (l.background || l.kind == "Fill") -> Place.Background
        l.kind == "Adjustment" -> Place.Front
        else -> Place.Frame
    }

    fun frames(p: Picture? = e.picture): List<FrameUnit> = p?.let { x -> units(x).let { all -> all.filterIndexed { i, u -> placeOf(u.base, i == 0) == Place.Frame } } }.orEmpty()

    /** The outer layer that holds the layer in hand. */
    fun inHand(p: Picture? = e.picture): FrameUnit? {
        p ?: return null
        val at = p.layers.indexOfFirst { it.id == p.activeLayer }
        if (at < 0) return null
        val outer = (at downTo 0).first { p.layers[it].depth == 0 }.let { p.layers[it].id }
        return units(p).firstOrNull { u -> u.parts.any { it.id == outer } }
    }

    fun placeInHand(): Place? = e.picture?.let { p -> inHand(p)?.let { u -> placeOf(u.base, units(p).first().base.id == u.base.id) } }

    val at get() = frames().indexOfFirst { it.base.id == current }
    fun hold(id: Long) = notes.holds[id] ?: 1

    // --- opening and closing ---

    private var before: Map<Long, Boolean> = emptyMap()

    /** The layer painted on last in each frame. */
    private val lastIn = HashMap<Long, Long>()

    fun open(to: ReelTab = if (notes.animated) ReelTab.Frame else ReelTab.Video) {
        if (e.picture == null) return
        e.leaveTask()
        e.pane = null
        e.toolsOpen = false
        e.brushEditing = false
        e.panelShown = true
        e.barShown = true
        on = true
        choose(to)
    }

    fun close() {
        stop()
        if (!video) leave()
        on = false
        onions = emptyList()
    }

    fun choose(t: ReelTab) {
        stop()
        tab = t
        if (t == ReelTab.Layers) return
        val was = turning && before.isNotEmpty()
        video = t == ReelTab.Video
        if (video) {
            if (was) leave()
            onions = emptyList()
            // PhotoCraft's own start: a picture has no timeline until one is made.
            e.command("timeline.info", { r -> if ((r as? JsonObject)?.get("timeline") !is JsonObject) e.engine.command("timeline.create", buildJsonObject { put("duration", 180); put("fps", 30) }) })
        } else if (!was) {
            before = e.picture?.layers.orEmpty().filter { it.depth == 0 }.associate { it.id to it.visible }
            current = null
            seen(e.picture ?: return, null)
        }
    }

    /** Layers that only looked like frames show again as they did. */
    private fun leave() {
        val back = before
        before = emptyMap()
        if (notes.animated) return
        val now = e.picture?.layers.orEmpty().filter { it.id in back }
        turn(now.filter { back[it.id] == true }.map { it.id }, now.filter { back[it.id] == false }.map { it.id })
    }

    private fun turn(show: List<Long>, hide: List<Long>) {
        val l = e.picture?.layers.orEmpty().associate { it.id to it.visible }
        if (show.all { l[it] != false } && hide.all { l[it] != true }) return
        e.command("brushflow.turn") {
            putJsonArray("show") { show.forEach { add(it) } }
            putJsonArray("hide") { hide.forEach { add(it) } }
        }
    }

    /** Shows the frame in hand and no other. */
    private fun align() {
        if (!turning) return
        val all = frames()
        turn(all.filter { it.base.id == current }.map { it.base.id }, all.filter { it.base.id != current }.map { it.base.id })
    }

    // --- following the picture ---

    private var known: Picture? = null

    /** The picture is now [p], after [was]. */
    fun seen(p: Picture, was: Picture?) {
        if (!on) return
        if (video) {
            if (p.revision != was?.revision || timeline == null) scope.launch { timeline = e.ask { readTimeline() } }
            return
        }
        val all = frames(p)
        val held = inHand(p)?.base?.id
        val old = known?.takeIf { was != null }
        val oldAt = old?.let { frames(it).indexOfFirst { f -> f.base.id == current } } ?: -1
        if (held != null && all.any { it.base.id == held }) {
            current = held
            if (p.active?.kind == "Pixel") p.activeLayer?.let { lastIn[held] = it }
        } else if (all.none { it.base.id == current }) {
            // The frame in hand is gone: its neighbour comes up, and the brush goes with it.
            current = all.getOrNull(oldAt.coerceAtMost(all.lastIndex))?.base?.id ?: all.lastOrNull()?.base?.id
            if (old != null && held == null) current?.let(::pick)
        }
        fun shape(x: Picture) = x.layers.map { l -> listOf(l.id, l.depth, l.clipped, l.blend, l.opacity, l.hasMask) }
        val mine = all.any { it.base.id == held }
        if (old == null || shape(old) != shape(p) || !mine || p.history.size < old.history.size) stale = null
        else if (p.revision != old.revision) current?.let { c -> stale = stale?.plus(c) }
        if (old != null && all.size > 1) p.layers.firstOrNull { l -> l.kind == "Adjustment" && l.depth == 0 && !l.clipped && l.id !in notes.places && old.layers.none { it.id == l.id } }?.let { made(it, p) }
        known = p
        align()
        draw()
    }

    /** A new adjustment changes this frame alone, or lies above them all. */
    private fun made(l: Layer, p: Picture) {
        if (!notes.all) e.props(l.id) { put("clipped", true) }
        else p.layers.first { it.depth == 0 }.let { top -> if (top.id != l.id) e.command("layer.moveTo") { put("layer", l.id); put("target", top.id); put("position", "above") } }
    }

    /** With All frames on, what a filter has to do to the other frames as well. Null when it is for this one alone. */
    fun spread(steps: List<Pair<String, JsonObject>>): List<Pair<String, JsonObject>>? {
        if (!turning || !notes.all || steps.none { (id, _) -> id.startsWith("filter.") && id != "filter.convertForSmartFilters" || id.startsWith("image.adjustments.") }) return null
        val p = e.picture ?: return null
        val here = inHand(p)?.takeIf { it.base.id == current } ?: return null
        val outer = frames(p).filter { it.base.id != here.base.id }.flatMap { it.parts }.map { it.id }
        val others = mutableListOf<Long>()
        var owner = -1L
        for (l in p.layers) {
            if (l.depth == 0) owner = l.id
            if (owner in outer && l.kind == "Pixel" && l.bounds.size == 4 && l.bounds[2] > 0) others += l.id
        }
        if (others.isEmpty()) return null
        stale = null
        fun hold(id: Long) = "layer.select" to buildJsonObject { put("layer", id) }
        return steps + others.flatMap { listOf(hold(it)) + steps } + hold(p.activeLayer ?: return null)
    }

    // --- working on frames ---

    fun pick(id: Long) {
        stop()
        val p = e.picture ?: return
        val inside = lastIn[id]?.takeIf { l -> p.layers.any { it.id == l } } ?: run {
            val from = p.layers.indexOfFirst { it.id == id }
            if (from < 0) return
            val end = (from + 1..p.layers.lastIndex).firstOrNull { p.layers[it].depth == 0 } ?: p.layers.size
            p.layers.subList(from, end).firstOrNull { it.kind == "Pixel" }?.id ?: id
        }
        if (p.activeLayer == inside) { current = id; align(); draw() } else e.command("layer.select") { put("layer", inside) }
    }

    fun step(by: Int) = frames().getOrNull(at + by)?.let { pick(it.base.id) }

    private fun ids(list: List<Long>) = buildJsonObject { putJsonArray("layers") { list.forEach { add(it) } } }

    /** An empty frame behind the one in hand, or behind the last one. */
    fun add(last: Boolean = false) {
        stop()
        notes = notes.copy(animated = true)
        val all = frames()
        val over = (if (last) all.lastOrNull() else all.getOrNull(at)) ?: all.lastOrNull()
        val steps = buildList {
            if (over != null) add("layer.select" to buildJsonObject { put("layer", over.parts.last().id) })
            add("layer.new.layer" to buildJsonObject { put("name", "Frame ${all.size + 1}") })
        }
        bundle(steps)
    }

    fun duplicate() {
        val f = frames().getOrNull(at) ?: return
        stop()
        val long = hold(f.base.id)
        val old = e.picture?.layers.orEmpty().map { it.id }.toSet()
        notes = notes.copy(animated = true)
        bundle(listOf("layer.select" to ids(f.parts.map { it.id }), "layer.duplicate" to JsonObject(emptyMap()))) {
            val made = frames().firstOrNull { it.base.id !in old } ?: return@bundle
            if (long > 1) notes = notes.copy(holds = notes.holds + (made.base.id to long))
            pick(made.base.id)
        }
    }

    fun delete() {
        val f = frames().getOrNull(at) ?: return
        stop()
        val next = (frames().getOrNull(at + 1) ?: frames().getOrNull(at - 1))?.base?.id
        bundle(listOf("layer.select" to ids(f.parts.map { it.id }), "layer.delete" to JsonObject(emptyMap()))) { next?.let(::pick) }
    }

    fun holdFor(n: Int) {
        val id = current ?: return
        change { copy(animated = true, holds = if (n <= 1) holds - id else holds + (id to n)) }
    }

    /** Puts the layer in hand behind or in front of every frame, or makes it a frame again. */
    fun place(where: Place) {
        val u = inHand() ?: return
        val p = e.picture ?: return
        val to = if (placeInHand() == where) Place.Frame else where
        stale = null
        notes = notes.copy(animated = true, places = notes.places + (u.base.id to to))
        e.touch()
        val outer = p.layers.filter { it.depth == 0 && u.parts.none { x -> x.id == it.id } }
        val target = if (to == Place.Front) outer.firstOrNull() else outer.lastOrNull { !(it.background) }
        val move = if (to == Place.Frame || target == null || u.parts.size > 1) emptyList()
        else listOf("layer.moveTo" to buildJsonObject { put("layer", u.base.id); put("target", target.id); put("position", if (to == Place.Front) "above" else "below") })
        turn(listOf(u.base.id), emptyList())
        if (move.isNotEmpty()) bundle(move) { frames().lastOrNull()?.let { if (current == u.base.id) current = it.base.id }; align(); draw() }
        else {
            if (to != Place.Frame) current = frames().lastOrNull()?.base?.id
            seen(e.picture ?: return, known)
        }
    }

    private fun bundle(steps: List<Pair<String, JsonObject>>, then: () -> Unit = {}) = e.run {
        try {
            e.together(steps)
        } finally {
            e.refresh()
        }
        withContext(Dispatchers.Main) { then() }
    }

    // --- pictures of frames ---

    /** What [Engine.still][app.brushflow.engine.Engine.still] needs to show this frame with everything around it. */
    fun how(f: FrameUnit, all: List<FrameUnit> = frames()): JsonObject = buildJsonObject {
        putJsonArray("show") { add(f.base.id) }
        putJsonArray("hide") { all.forEach { if (it.base.id != f.base.id) add(it.base.id) } }
    }

    /** Frames whose small pictures are old. Null: all of them. */
    private var stale: Set<Long>? = null
    private val alone = HashMap<Long, ImageBitmap>()
    private var drawing: Job? = null

    private fun still(how: JsonObject, side: Int): ImageBitmap? {
        val bytes = ByteArray(side * side * 4)
        return e.engine.still(how, side, bytes)?.let { (w, h) -> imageOf(bytes, w, h) }
    }

    private fun draw() {
        drawing?.cancel()
        if (!turning) return
        val all = frames()
        val here = at
        val n = notes
        drawing = scope.launch(Dispatchers.Default) {
            delay(120)
            val old = stale
            stale = emptySet()
            if (old == null) alone.clear() else old.forEach(alone::remove)
            // The neighbours first: the finger waits for them.
            val around = (1..n.onion).flatMap { d -> listOf(d to here - d, d to here + d) }.mapNotNull { (d, i) -> all.getOrNull(i)?.let { Triple(d, i < here, it) } }
            val seen = around.mapNotNull { (d, past, f) ->
                ensureActive()
                val image = alone.getOrPut(f.base.id) {
                    still(buildJsonObject {
                        putJsonArray("only") { f.parts.forEach { add(it.id) } }
                        putJsonArray("show") { add(f.base.id) }
                    }, ONION) ?: return@mapNotNull null
                }
                Onion(image, if (!n.coloured) null else if (past) Before else After, n.strength / 100 * (1 - (d - 1f) / (n.onion + 1)))
            }
            withContext(Dispatchers.Main) { onions = seen.asReversed() }
            for (f in all) if (old == null || f.base.id in old || small[f.base.id] == null) {
                val image = still(how(f, all), SMALL) ?: continue
                try {
                    ensureActive()
                } catch (c: kotlinx.coroutines.CancellationException) {
                    stale = if (old == null || stale == null) null else old + stale.orEmpty()
                    throw c
                }
                withContext(Dispatchers.Main) { small[f.base.id] = image }
            }
            withContext(Dispatchers.Main) { small.keys.retainAll(all.map { it.base.id }.toSet()) }
        }
    }

    // --- the timeline ---

    private fun readTimeline() = ((e.engine.command("timeline.info") as? JsonObject)?.get("timeline") as? JsonObject)?.let { EngineJson.decodeFromJsonElement<Timeline>(it) }

    private var wanted: Int? = null

    /** Moves the playhead. While the engine is busy only the last place counts. */
    fun scrub(frame: Int) {
        val t = timeline ?: return
        val to = frame.coerceIn(0, t.duration - 1)
        timeline = t.copy(current = to)
        val waiting = wanted != null
        wanted = to
        if (!waiting) e.run {
            val f = withContext(Dispatchers.Main) { wanted.also { wanted = null } } ?: return@run
            e.engine.command("timeline.setFrame", buildJsonObject { put("frame", f) })
            e.refresh()
        }
    }

    fun setTimeline(change: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit) = e.command("timeline.setProps", params = change)

    /** Other frames of the timeline that show through. */
    fun drawVideoOnions() {
        drawing?.cancel()
        val t = timeline ?: return
        val n = videoOnion
        val layer = t.tracks.firstOrNull { it.layer == e.picture?.activeLayer }?.layer
        drawing = scope.launch(Dispatchers.Default) {
            delay(120)
            val list = (1..n).flatMap { d -> listOf(d to t.current - d, d to t.current + d) }.filter { it.second in 0 until t.duration }.mapNotNull { (d, i) ->
                ensureActive()
                still(buildJsonObject { put("frame", i); layer?.let { putJsonArray("only") { add(it) } } }, ONION)
                    ?.let { Onion(it, if (!notes.coloured) null else if (i < t.current) Before else After, notes.strength / 100 * (1 - (d - 1f) / (n + 1))) }
            }
            withContext(Dispatchers.Main) { onions = list.asReversed() }
        }
    }

    var videoOnion by mutableStateOf(0)

    // --- playing ---

    var playing by mutableStateOf(false)
        private set
    var shown by mutableStateOf<ImageBitmap?>(null)
        private set

    /** The frame on screen while playing. */
    var playedAt by mutableStateOf(0)
        private set
    private var player: Job? = null

    /** Every picture of the animation with how many beats it stays. */
    fun beats(): List<Pair<JsonObject, Int>> {
        if (!video) {
            val all = frames()
            return all.map { how(it, all) to hold(it.base.id) }
        }
        val t = timeline ?: return emptyList()
        // Only footage changes with time.
        val moving = t.tracks.any { it.kind == "video" && it.layer in videoLayers }
        return if (!moving) listOf(buildJsonObject { put("frame", 0) } to t.duration) else (0 until t.duration).map { buildJsonObject { put("frame", it) } to 1 }
    }

    val rate get() = if (video) timeline?.fps ?: 30f else notes.fps

    /** Layers that hold frames of their own. */
    val videoLayers get() = e.picture?.layers.orEmpty().filter { it.video }.map { it.id }.toSet()

    fun play() {
        if (playing) return stop()
        val all = beats()
        if (all.isEmpty()) return
        val p = e.picture ?: return
        playing = true
        player = scope.launch {
            val ratio = min(p.width, p.height).toFloat() / max(p.width, p.height)
            val side = min(PLAY.toFloat(), sqrt(ROOM / 4f / all.size / ratio)).toInt().coerceAtLeast(200)
            val began = nowMillis()
            val images = withContext(Dispatchers.Default) {
                all.mapNotNull { (how, _) ->
                    ensureActive()
                    if (nowMillis() - began in 700..900) withContext(Dispatchers.Main) { e.say("Getting the frames ready") }
                    still(how, side)
                }
            }
            if (images.size < all.size) return@launch stop()
            // A beat for each time a picture shows; back and forth turns round at both ends.
            val once = all.flatMapIndexed { i, (_, n) -> List(n) { i } }
            val row = if (notes.bounce && !video && once.size > 2) once + once.asReversed().drop(1).dropLast(1) else once
            val start = nowMillis()
            while (true) {
                val beat = ((nowMillis() - start) * rate / 1000).toLong()
                if (beat >= row.size && !notes.loop) break
                val i = (beat % row.size).toInt()
                playedAt = if (video) i else row[i]
                shown = images[row[i]]
                delay(6)
            }
            stop()
        }
    }

    fun stop() {
        player?.cancel()
        player = null
        playing = false
        shown = null
    }

    companion object {
        private val Before = Color(0xFFFF5F52)
        private val After = Color(0xFF45B3B6)
        private const val ONION = 1400
        private const val SMALL = 192
        private const val PLAY = 1400

        /** What all pictures of a playing animation may take together, in bytes. */
        private const val ROOM = 256_000_000f
    }
}
