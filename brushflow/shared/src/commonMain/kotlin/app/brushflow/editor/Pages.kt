package app.brushflow.editor

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.graphics.ImageBitmap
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

/** A square of the picture at one of the zoom steps. */
data class PageKey(val factor: Int, val x: Int, val y: Int)

/**
 * The picture as squares of pixels, kept while they are on the screen and drawn again when the engine changes what is
 * under them.
 */
class Pages(private val engine: Engine, scope: CoroutineScope) {
    private class Page(val image: ImageBitmap, val version: Long)

    private val pages = mutableStateMapOf<PageKey, Page>()
    private val lock = Any()

    // Guarded by `lock`: the version each page must at least have, and the pages the screen shows.
    private var version = 0L
    private var allSince = 0L
    private val since = HashMap<PageKey, Long>()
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
            version++
            when (d) {
                Damage.None -> version--
                Damage.All -> {
                    allSince = version
                    since.clear()
                }
                is Damage.Area -> for (key in pages.keys.toList() + wanted + overview) {
                    val s = SIDE * key.factor
                    if (d.x0 < (key.x + 1) * s && d.x1 > key.x * s && d.y0 < (key.y + 1) * s && d.y1 > key.y * s) since[key] = version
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
            version++
            allSince = version
            since.clear()
            wanted = emptyList()
            overview = emptyList()
        }
        Snapshot.withMutableSnapshot {
            pages.clear()
            shownFactor = 0
            overviewFactor = 0
        }
    }

    private fun stale(key: PageKey) = (pages[key]?.version ?: -1) < max(allSince, since[key] ?: 0)

    /** Renders the next pages and shows them together. False once nothing is left to do. */
    private suspend fun renderSome(): Boolean {
        val (next, at) = locked(lock) {
            val first = wanted.filter { stale(it) || pages[it] == null }
            val rest = overview.filter { stale(it) || pages[it] == null }
            // What changed under the finger comes first and lands in one frame. The overview waits until the rest is done.
            (if (first.isNotEmpty()) first.take(BATCH) else rest.take(BATCH)) to version
        }
        if (next.isEmpty()) {
            tidy()
            return false
        }
        val done = coroutineScope {
            next.map { key ->
                async {
                    val bytes = ByteArray(SIDE * SIDE * 4)
                    if (engine.renderPage(key.factor, key.x, key.y, SIDE, bytes)) key to Page(imageOf(bytes, SIDE, SIDE), at) else null
                }
            }.awaitAll().filterNotNull()
        }
        Snapshot.withMutableSnapshot {
            pages.putAll(done)
            tidy()
        }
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
            since.keys.retainAll(pages.keys + wanted + overview)
        }
    }

    companion object {
        const val SIDE = 256
        private const val BATCH = 24
        private const val KEPT = 160
    }
}
