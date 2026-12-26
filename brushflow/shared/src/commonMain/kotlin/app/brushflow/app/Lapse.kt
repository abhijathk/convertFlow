package app.brushflow.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.brushflow.editor.TopBar
import app.brushflow.editor.pictureOf
import app.brushflow.engine.Picture
import app.brushflow.icons.Lines
import app.brushflow.ui.Choice
import app.brushflow.ui.Grid
import app.brushflow.ui.Heading
import app.brushflow.ui.IconButton
import app.brushflow.ui.Label
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.MainButton
import app.brushflow.ui.ValueSlider
import app.brushflow.util.nowMillis
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class LapseShape(val label: String) { Canvas("Canvas"), Square("Square"), Tall("Tall") }

/** The time-lapse of the open picture: one JPEG for each step of the work, in a folder beside the picture. */
@Stable
class Lapse(private val app: App, private val scope: CoroutineScope) {
    private val disk = Dispatchers.Default.limitedParallelism(1)
    private var folder: String? = null

    /** The pictures so far, oldest first, and how long the history was at each one of this session. */
    private var shots: List<String> = emptyList()
    private val at = HashMap<String, Int>()
    private var last: List<String>? = null
    private var next = 0
    private val wanted = Channel<Unit>(Channel.CONFLATED)

    var count by mutableStateOf(0)
        private set

    init {
        scope.launch(disk) { for (x in wanted) shoot() }
    }

    /** Another picture has opened. */
    fun load(id: String?) {
        stop()
        folder = null
        last = app.editor.picture?.history
        scope.launch(disk) {
            at.clear()
            shots = id?.let { app.files.inside(app.files.lapse(it)) }.orEmpty().filter { it.endsWith(".jpg") }
            next = shots.lastOrNull()?.substringAfterLast('/')?.substringBefore('.')?.toIntOrNull()?.plus(1) ?: 0
            withContext(Dispatchers.Main) {
                folder = id?.let(app.files::lapse)
                count = shots.size
                if (shots.isEmpty()) follow(true)
            }
        }
    }

    /** Looks whether the picture took a step, and keeps it. Turning to another frame is none. */
    fun follow(first: Boolean = false) {
        val p = app.editor.picture ?: return
        val new = p.history
        val old = last
        last = new
        if (folder == null || !app.settings.lapse) return
        if (first || new != old || p.revision != revision && !app.editor.reel.on) wanted.trySend(Unit)
        revision = p.revision
    }

    private var revision = -1L

    private fun shoot() {
        val home = folder ?: return
        val p: Picture = app.editor.picture ?: return
        if ((app.device.storage()?.first ?: Long.MAX_VALUE) < LEAST) return
        val steps = p.history.size
        // What was undone leaves the film too.
        val undone = shots.filter { (at[it] ?: 0) > steps }
        undone.forEach { app.files.remove(it); at.remove(it) }
        shots = shots - undone.toSet()
        val path = "$home/${(next++).toString().padStart(6, '0')}.jpg"
        try {
            app.editor.engine.make(buildJsonObject {
                put("path", path)
                put("side", if (app.settings.lapse4k) 3840 else 1920)
                put("quality", 80)
                putJsonArray("hide") { app.editor.hiddenFromReplay.forEach { add(it) } }
            })
        } catch (_: app.brushflow.engine.EngineError) {
            return
        }
        at[path] = steps
        shots = shots + path
        if (shots.size > MOST) {
            // Half of the pictures of the older half go. The film keeps its whole length of work.
            val drop = shots.take(MOST / 2).filterIndexed { i, _ -> i % 2 == 1 }.toSet()
            drop.forEach { app.files.remove(it); at.remove(it) }
            shots = shots.filter { it !in drop }
        }
        scope.launch(Dispatchers.Main) { count = shots.size }
    }

    // --- the replay ---

    var short by mutableStateOf(true)
    var shape by mutableStateOf(LapseShape.Canvas)
    var image by mutableStateOf<ImageBitmap?>(null)
        private set
    var progress by mutableStateOf(0f)
        private set
    var playing by mutableStateOf(false)
        private set
    private var player: Job? = null

    /** How long the film runs in seconds: ten steps each second, or all of them within half a minute. */
    val length get() = (count / 10f).coerceAtLeast(.1f).let { if (short) min(it, 30f) else it }

    private fun picture(part: Float) = shots.getOrNull((part * shots.size).toInt().coerceIn(0, max(0, shots.lastIndex)))

    fun play() {
        if (playing) return stop()
        if (count == 0) return
        if (progress >= 1) progress = 0f
        playing = true
        player = scope.launch {
            var from = nowMillis() - (progress * length * 1000).toLong()
            var shown: String? = null
            while (true) {
                val part = ((nowMillis() - from) / 1000f / length).coerceAtMost(1f)
                val path = picture(part)
                if (path != shown && path != null) show(path)
                shown = path
                progress = part
                if (part >= 1) break
                delay(12)
                if (shown == null) from = nowMillis()
            }
            playing = false
        }
    }

    fun stop() {
        player?.cancel()
        playing = false
    }

    fun seek(part: Float) {
        stop()
        progress = part
        player = scope.launch { picture(part)?.let { show(it) } }
    }

    private suspend fun show(path: String) {
        val made = withContext(Dispatchers.Default) { app.device.photo(path, 1920)?.let { (px, w, h) -> pictureOf(px, w, h) } }
        if (made != null) image = made
    }

    fun begin() {
        progress = 0f
        image = null
        if (count > 0) play()
    }

    fun forget() {
        stop()
        image = null
        val old = shots
        shots = emptyList()
        count = 0
        scope.launch(disk) { old.forEach(app.files::remove) }
    }

    /** The film as a file. */
    fun save() {
        stop()
        val all = shots
        if (all.isEmpty()) return
        val p = app.editor.picture ?: return
        val side = if (app.settings.lapse4k) 3840 else 1920
        val ratio = when (shape) { LapseShape.Canvas -> p.width.toFloat() / p.height; LapseShape.Square -> 1f; LapseShape.Tall -> 9 / 16f }
        val (w, h) = even(ratio, side)
        val beats = (length * FPS).roundToInt().coerceAtLeast(1)
        var had: Pair<String, IntArray>? = null
        app.film("${app.fileName("").removeSuffix(".")} time-lapse.mp4", w, h, FPS, beats) { i ->
            val path = all[(i.toLong() * all.size / beats).toInt()]
            had?.takeIf { it.first == path }?.second ?: app.device.photo(path, side * 2)?.let { (px, pw, ph) -> filled(px, pw, ph, w, h) }?.also { had = path to it }
        }
    }

    companion object {
        private const val FPS = 30f
        private const val MOST = 2400

        /** Below this much free storage nothing more is kept. */
        private const val LEAST = 500_000_000L

        /** Width and height of a film with this ratio: even numbers, the longer one no more than [side]. */
        fun even(ratio: Float, side: Int): Pair<Int, Int> {
            fun e(v: Float) = (v / 2).roundToInt().coerceAtLeast(8) * 2
            return if (ratio >= 1) side to e(side / ratio) else e(side * ratio) to side
        }

        /** [px] made to fill [w] × [h], cut at the longer sides. */
        fun filled(px: IntArray, pw: Int, ph: Int, w: Int, h: Int): IntArray {
            val k = max(w.toFloat() / pw, h.toFloat() / ph)
            val left = (pw - w / k) / 2
            val top = (ph - h / k) / 2
            val out = IntArray(w * h)
            for (y in 0 until h) {
                val fy = ((y + .5f) / k + top - .5f).coerceIn(0f, ph - 1f)
                val y0 = fy.toInt()
                val y1 = min(y0 + 1, ph - 1)
                val ty = ((fy - y0) * 256).toInt()
                for (x in 0 until w) {
                    val fx = ((x + .5f) / k + left - .5f).coerceIn(0f, pw - 1f)
                    val x0 = fx.toInt()
                    val x1 = min(x0 + 1, pw - 1)
                    val tx = ((fx - x0) * 256).toInt()
                    var c = 255 shl 24
                    for (s in 0..16 step 8) {
                        fun v(i: Int) = px[i] shr s and 255
                        val a = v(y0 * pw + x0) * (256 - tx) + v(y0 * pw + x1) * tx
                        val b = v(y1 * pw + x0) * (256 - tx) + v(y1 * pw + x1) * tx
                        c = c or ((a * (256 - ty) + b * ty) shr 16 shl s)
                    }
                    out[y * w + x] = c
                }
            }
            return out
        }
    }
}

@Composable
fun ReplayScreen(app: App, upright: Boolean) {
    val p = LocalPalette.current
    val l = app.lapse
    DisposableEffect(Unit) { l.begin(); onDispose { l.stop() } }
    Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
        TopBar(app.editor.picture?.name.orEmpty(), "Time-lapse · recorded on this tablet", Lines.ChevronLeft, "Back to the picture", { app.back() }) {
            MainButton("Save video", Lines.Download, enabled = l.count > 0) { l.save() }
        }
        val film: @Composable (Modifier) -> Unit = { m ->
            Box(m.clip(RoundedCornerShape(23.dp)).background(p.surround)) {
                val image = l.image
                if (image != null) Box(Modifier.fillMaxSize().padding(top = 24.dp, bottom = 104.dp, start = 20.dp, end = 20.dp), Alignment.Center) {
                    val ratio = when (l.shape) { LapseShape.Canvas -> image.width.toFloat() / image.height; LapseShape.Square -> 1f; LapseShape.Tall -> 9 / 16f }
                    Image(image, "Time-lapse", Modifier.aspectRatio(ratio), contentScale = ContentScale.Crop)
                } else if (l.count == 0) Label(
                    if (app.settings.lapse) "Draw something first. Each step you make is kept for the time-lapse." else "Recording is off. Turn it on and draw.",
                    Modifier.align(Alignment.Center), size = 15,
                )
                Row(
                    Modifier.align(Alignment.BottomCenter).padding(16.dp).fillMaxWidth().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(horizontal = 12.dp, vertical = 10.dp),
                    Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
                ) {
                    IconButton(if (l.playing) Lines.Pause else Lines.Play, if (l.playing) "Pause" else "Play", ground = p.accent, ink = p.onAccent, enabled = l.count > 0) { l.play() }
                    Label("${clock(l.progress * l.length)} of ${clock(l.length)}", weight = FontWeight.SemiBold)
                    ValueSlider("Progress", l.progress * 100, 0f..100f, Modifier.weight(1f)) { l.seek(it / 100) }
                }
            }
        }
        val length: @Composable () -> Unit = {
            Heading("Length")
            Grid(listOf(true to "30 seconds", false to "Full length"), 2) { (v, n), m -> Choice(n, m, on = l.short == v) { l.short = v } }
            Heading("Size")
            Grid(listOf(false to "1080p", true to "4K"), 2) { (v, n), m -> Choice(n, m, on = app.settings.lapse4k == v) { app.set { copy(lapse4k = v) } } }
        }
        val rest: @Composable () -> Unit = {
            Heading("Shape")
            Grid(LapseShape.entries, 3) { s, m -> Choice(s.label, m, on = l.shape == s) { l.shape = s } }
            Heading("Recording")
            Choice("Record new work", Modifier.fillMaxWidth(), on = app.settings.lapse, icon = if (app.settings.lapse) Lines.Check else null) { app.set { copy(lapse = !lapse) } }
            Label("Recording uses storage while you draw. Turn it off here for very large canvases. What you draw from now on is kept in the size chosen above.", colour = p.secondary, lines = 6)
            if (l.count > 0) Choice("Delete this recording", Modifier.fillMaxWidth()) { l.forget() }
        }
        if (upright) {
            film(Modifier.weight(1f).fillMaxWidth())
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(18.dp), Arrangement.spacedBy(18.dp)) {
                Column(Modifier.weight(1f), Arrangement.spacedBy(13.dp)) { length() }
                Column(Modifier.weight(1f), Arrangement.spacedBy(13.dp)) { rest() }
            }
        } else Row(Modifier.weight(1f), Arrangement.spacedBy(14.dp)) {
            film(Modifier.weight(1f).fillMaxHeight())
            Column(Modifier.width(320.dp).fillMaxHeight().clip(RoundedCornerShape(23.dp)).background(p.panel).padding(18.dp), Arrangement.spacedBy(13.dp)) { length(); rest() }
        }
    }
}

private fun clock(seconds: Float) = seconds.roundToInt().let { "${it / 60}:${(it % 60).toString().padStart(2, '0')}" }
