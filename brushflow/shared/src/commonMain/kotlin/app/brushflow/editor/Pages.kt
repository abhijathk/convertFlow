package app.brushflow.editor

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.unit.IntRect
import app.brushflow.engine.Damage
import app.brushflow.engine.Engine
import app.brushflow.engine.imageOf
import app.brushflow.util.locked
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/** A square of the picture at one of the zoom steps. */
data class PageKey(val factor: Int, val x: Int, val y: Int)

/**
 * The picture as squares of pixels, kept while they are on the screen and drawn again when the engine changes what is
 * under them.
 */
class Pages(private val engine: Engine, scope: CoroutineScope) {
    private class Page(val image: ImageBitmap, val bytes: ByteArray)

    private val pages = mutableStateMapOf<PageKey, Page>()
    private val lock = Any()

    // Guarded by `lock`: the part of each page that must be drawn again, the pages being drawn, and what the screen shows.
    private val dirty = HashMap<PageKey, IntRect>()
    private var drawing: List<PageKey> = emptyList()
    private var cleared = 0
    private var wanted: List<PageKey> = emptyList()
    private var overview: List<PageKey> = emptyList()
    private val work = Channel<Unit>(Channel.CONFLATED)

    /** The zoom step whose pages are complete, so a change of zoom never shows gaps. */
    var shownFactor by mutableStateOf(0)
        private set
    var overviewFactor by mutableStateOf(0)
        private set

    init {
        scope.launch(Dispatchers.Default) { for (x in work) while (renderSome()) Unit }
    }

    operator fun get(key: PageKey): ImageBitmap? = pages[key]?.image

    fun damage(d: Damage) {
        locked(lock) {
            if (d != Damage.None) for (key in pages.keys + wanted + overview + drawing) {
                val f = key.factor
                val part = when (d) {
                    is Damage.Area -> IntRect(
                        (d.x0.floorDiv(f) - key.x * SIDE).coerceIn(0, SIDE), (d.y0.floorDiv(f) - key.y * SIDE).coerceIn(0, SIDE),
                        ((d.x1 - 1).floorDiv(f) + 1 - key.x * SIDE).coerceIn(0, SIDE), ((d.y1 - 1).floorDiv(f) + 1 - key.y * SIDE).coerceIn(0, SIDE),
                    )
                    else -> WHOLE
                }
                if (part.width <= 0 || part.height <= 0) continue
                val old = dirty[key]
                dirty[key] = if (old == null) part else {
                    IntRect(min(old.left, part.left), min(old.top, part.top), max(old.right, part.right), max(old.bottom, part.bottom))
                }
            }
        }
        work.trySend(Unit)
    }

    fun look(view: Viewport) {
        val f = view.factor
        val r = view.visible
        val s = (SIDE * f).toFloat()
        val list = if (r.width <= 0 || r.height <= 0) emptyList() else buildList {
            for (y in (r.top / s).toInt()..((ceil(r.bottom / s).toInt() - 1).coerceAtLeast(0))) {
                for (x in (r.left / s).toInt()..((ceil(r.right / s).toInt() - 1).coerceAtLeast(0))) add(PageKey(f, x, y))
            }
        }
        val middle = r.center / s
        var coarse = 1
        while (max(view.picture.width, view.picture.height) / coarse > SIDE * 2) coarse *= 2
        locked(lock) {
            wanted = list.sortedBy { (it.x + .5f - middle.x).let { d -> d * d } + (it.y + .5f - middle.y).let { d -> d * d } }
            val c = SIDE * coarse
            overview = buildList {
                for (y in 0..((view.picture.height.toInt() - 1) / c)) for (x in 0..((view.picture.width.toInt() - 1) / c)) add(PageKey(coarse, x, y))
            }
        }
        work.trySend(Unit)
    }

    fun clear() {
        locked(lock) {
            cleared++
            dirty.clear()
            wanted = emptyList()
            overview = emptyList()
        }
        Snapshot.withMutableSnapshot {
            pages.clear()
            shownFactor = 0
            overviewFactor = 0
        }
    }

    /** Draws the next pages and shows them together. False once nothing is left to do. */
    private suspend fun renderSome(): Boolean {
        var at = 0
        val next = locked(lock) {
            at = cleared
            fun missing(list: List<PageKey>) = list.filter { it in dirty || pages[it] == null }
            val first = missing(wanted)
            val rest = missing(overview)
            // A picture that has just opened shows coarse first. Later, what changed under the finger comes first and
            // lands in one frame, and the overview waits until the rest is done.
            val list = if (rest.isNotEmpty() && (first.isEmpty() || overviewFactor == 0)) rest else first
            list.take(BATCH).map { it to (dirty.remove(it).takeIf { _ -> pages[it] != null } ?: WHOLE) }.also { l -> drawing = l.map { it.first } }
        }
        if (next.isEmpty()) {
            tidy()
            return false
        }
        val done = coroutineScope {
            next.map { (key, part) ->
                async {
                    val bytes = pages[key]?.bytes ?: ByteArray(SIDE * SIDE * 4)
                    if (engine.renderPage(key.factor, key.x, key.y, SIDE, part, bytes)) key to Page(imageOf(bytes, SIDE, SIDE), bytes) else null
                }
            }.awaitAll().filterNotNull()
        }
        locked(lock) {
            drawing = emptyList()
            // Another picture may have opened meanwhile.
            if (at == cleared) Snapshot.withMutableSnapshot { pages.putAll(done) }
        }
        Snapshot.withMutableSnapshot { tidy() }
        return done.isNotEmpty()
    }

    private fun tidy() {
        locked(lock) {
            val factor = wanted.firstOrNull()?.factor ?: return@locked
            if (shownFactor != factor && wanted.all { pages[it] != null }) shownFactor = factor
            overview.firstOrNull()?.let { o -> if (overviewFactor != o.factor && overview.all { pages[it] != null }) overviewFactor = o.factor }
            if (pages.size > KEPT) {
                val keep = wanted.toSet() + overview
                pages.keys.filter { it !in keep && it.factor != shownFactor }.forEach(pages::remove)
                if (pages.size > KEPT * 2) pages.keys.filter { it !in keep }.forEach(pages::remove)
            }
            dirty.keys.retainAll(pages.keys + wanted + overview)
        }
    }

    companion object {
        const val SIDE = 256
        private val WHOLE = IntRect(0, 0, SIDE, SIDE)
        private const val BATCH = 24
        private const val KEPT = 160
    }
}
