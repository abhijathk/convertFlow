package app.brushflow

import androidx.compose.runtime.Composable
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.InternalComposeUiApi
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.scene.ComposeScenePointer
import androidx.compose.ui.unit.Density
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.jetbrains.skia.EncodedImageFormat
import java.io.File

/** The real screens on a pretend tablet of [wide] × [high] dp, touched by pretend fingers. Positions are in dp. */
@OptIn(ExperimentalComposeUiApi::class, InternalComposeUiApi::class)
class Stage(val wide: Int, val high: Int, val density: Float, content: @Composable () -> Unit) {
    private val scene = ImageComposeScene((wide * density).toInt(), (high * density).toInt(), Density(density), coroutineContext = Dispatchers.Main, content = content)
    private val start = System.nanoTime()
    private val now get() = System.nanoTime() - start

    /** Lets the app run for a while, drawing every frame. */
    suspend fun run(ms: Long = 400) {
        val end = now + ms * 1_000_000
        do {
            scene.render(now)
            delay(8)
        } while (now < end)
    }

    suspend fun until(what: String, ms: Long = 20_000, done: () -> Boolean) {
        val end = now + ms * 1_000_000
        while (!done()) {
            check(now < end) { "waited too long for: $what" }
            run(10)
        }
        run(60)
    }

    fun shot(name: String) {
        val folder = System.getProperty("shots").ifEmpty { return }
        val image = scene.render(now)
        File(folder).mkdirs()
        File(folder, "$name.png").writeBytes(image.encodeToData(EncodedImageFormat.PNG)!!.bytes)
    }

    fun touch(type: PointerEventType, vararg fingers: Pair<Offset, Boolean>) = scene.sendPointerEvent(
        type,
        fingers.mapIndexed { i, (at, down) -> ComposeScenePointer(PointerId(i + 1L), at * density, down, PointerType.Touch) },
        timeMillis = now / 1_000_000,
    )

    suspend fun tap(x: Float, y: Float, hold: Long = 40) {
        touch(PointerEventType.Press, Offset(x, y) to true)
        run(hold)
        touch(PointerEventType.Release, Offset(x, y) to false)
        run(120)
    }

    /** One finger along [points], [ms] in all. */
    suspend fun drag(points: List<Offset>, steps: Int = 24, ms: Long = 200, lift: Boolean = true) {
        touch(PointerEventType.Press, points[0] to true)
        for ((a, b) in points.zipWithNext()) for (i in 1..steps) {
            touch(PointerEventType.Move, a + (b - a) * (i / steps.toFloat()) to true)
            run(ms / steps / (points.size - 1).coerceAtLeast(1))
        }
        if (lift) {
            touch(PointerEventType.Release, points.last() to false)
            run(60)
        }
    }

    suspend fun drag(from: Offset, to: Offset, steps: Int = 24, ms: Long = 200, lift: Boolean = true) = drag(listOf(from, to), steps, ms, lift)

    /** Fingers that go down together, move from their first to their second place, and lift together. */
    suspend fun fingers(vararg paths: Pair<Offset, Offset>, steps: Int = 10) {
        fun at(t: Float) = paths.map { (a, b) -> a + (b - a) * t }
        for (n in 1..paths.size) touch(PointerEventType.Press, *at(0f).mapIndexed { i, o -> o to (i < n) }.take(n).toTypedArray())
        for (i in 1..steps) {
            touch(PointerEventType.Move, *at(i / steps.toFloat()).map { it to true }.toTypedArray())
            run(8)
        }
        for (n in paths.size - 1 downTo 0) touch(PointerEventType.Release, *at(1f).mapIndexed { i, o -> o to (i < n) }.take(n + 1).toTypedArray())
        run(150)
    }

    fun close() = scene.close()
}

fun onStage(wide: Int = 1280, high: Int = 800, density: Float = 1f, content: @Composable () -> Unit, play: suspend Stage.() -> Unit) = runBlocking {
    withContext(Dispatchers.Main) {
        val s = Stage(wide, high, density, content)
        try {
            s.play()
        } finally {
            s.close()
        }
    }
}

val uiScope = CoroutineScope(Dispatchers.Main)
