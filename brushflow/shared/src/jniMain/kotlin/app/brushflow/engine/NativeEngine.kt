package app.brushflow.engine

import androidx.compose.ui.unit.IntRect
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long

/** The Rust engine through JNI. The native library must be loaded before the first use. */
class RustEngine : Engine, AutoCloseable {
    private var handle = NativeEngine.create().also { if (it == 0L) throw EngineError("The picture engine could not start") }

    override fun command(id: String, params: JsonObject): JsonElement = answer(NativeEngine.command(handle, id, params.toString()))

    override fun inspect(): Picture? = when (val r = answer(NativeEngine.inspect(handle))) {
        is JsonNull -> null
        else -> EngineJson.decodeFromJsonElement(Picture.serializer(), r)
    }

    override fun commands(): List<Command> =
        EngineJson.decodeFromJsonElement(ListSerializer(Command.serializer()), answer(NativeEngine.commands(handle)))

    override fun open(path: String, name: String) {
        answer(NativeEngine.open(handle, path, name))
    }

    override fun closeAll() = NativeEngine.closeAll(handle)

    override fun save(path: String) {
        answer(NativeEngine.save(handle, path))
    }

    override fun export(path: String, format: String, how: JsonObject): Long =
        answer(NativeEngine.export(handle, path, format, how.toString())).jsonObject.getValue("bytes").jsonPrimitive.long

    override fun strokeBegin(command: String, params: JsonObject, points: List<StrokePoint>): Damage {
        val r = answer(NativeEngine.strokeBegin(handle, command, params.toString(), flat(points)))
        return damage(IntArray(r.jsonArray.size) { r.jsonArray[it].jsonPrimitive.int })
    }

    override fun strokePush(points: List<StrokePoint>) = damage(NativeEngine.strokePush(handle, flat(points)))
    override fun strokeEnd(): JsonElement = answer(NativeEngine.strokeEnd(handle))
    override fun strokeCancel() = NativeEngine.strokeCancel(handle)
    override fun takeDamage() = damage(NativeEngine.takeDamage(handle))

    override fun renderPage(factor: Int, px: Int, py: Int, side: Int, part: IntRect, out: ByteArray) =
        NativeEngine.renderPage(handle, factor, px, py, side, part.left, part.top, part.right, part.bottom, out)

    override fun selectionPage(factor: Int, px: Int, py: Int, side: Int, out: ByteArray) =
        NativeEngine.selectionPage(handle, factor, px, py, side, out)

    override fun thumbnail(layer: Long?, side: Int, out: ByteArray): Pair<Int, Int>? {
        val size = NativeEngine.thumbnail(handle, layer ?: -1, side, out)
        return if (size == 0) null else (size ushr 16) to (size and 0xFFFF)
    }

    override fun still(how: JsonObject, side: Int, out: ByteArray): Pair<Int, Int>? {
        val size = NativeEngine.still(handle, how.toString(), side, out)
        return if (size == 0) null else (size ushr 16) to (size and 0xFFFF)
    }

    override fun make(how: JsonObject): JsonObject = answer(NativeEngine.make(handle, how.toString())).jsonObject

    override fun colourAt(x: Int, y: Int): Int? = NativeEngine.colourAt(handle, x, y)?.let { (r, g, b, a) ->
        (a.toInt() and 255 shl 24) or (r.toInt() and 255 shl 16) or (g.toInt() and 255 shl 8) or (b.toInt() and 255)
    }

    override fun pad(params: JsonObject, width: Int, height: Int, out: ByteArray) {
        answer(NativeEngine.pad(handle, params.toString(), width, height, out))
    }

    override fun close() {
        NativeEngine.destroy(handle)
        handle = 0
    }

    private fun flat(points: List<StrokePoint>) = DoubleArray(points.size * 7).also { a ->
        points.forEachIndexed { i, p ->
            a[i * 7] = p.x
            a[i * 7 + 1] = p.y
            a[i * 7 + 2] = p.pressure ?: -1.0
            a[i * 7 + 3] = p.tiltX
            a[i * 7 + 4] = p.tiltY
            a[i * 7 + 5] = p.rotation
            a[i * 7 + 6] = p.time
        }
    }

    private fun damage(a: IntArray?): Damage = when (a?.get(0)) {
        null -> throw EngineError("This stroke can't go on")
        0 -> Damage.None
        1 -> Damage.Area(a[1], a[2], a[3], a[4])
        else -> Damage.All
    }
}

internal object NativeEngine {
    @JvmStatic external fun create(): Long
    @JvmStatic external fun destroy(handle: Long)
    @JvmStatic external fun command(handle: Long, id: String, params: String): String
    @JvmStatic external fun inspect(handle: Long): String
    @JvmStatic external fun commands(handle: Long): String
    @JvmStatic external fun open(handle: Long, path: String, name: String): String
    @JvmStatic external fun closeAll(handle: Long)
    @JvmStatic external fun save(handle: Long, path: String): String
    @JvmStatic external fun export(handle: Long, path: String, format: String, how: String): String
    @JvmStatic external fun strokeBegin(handle: Long, command: String, params: String, points: DoubleArray): String
    @JvmStatic external fun strokePush(handle: Long, points: DoubleArray): IntArray?
    @JvmStatic external fun strokeEnd(handle: Long): String
    @JvmStatic external fun strokeCancel(handle: Long)
    @JvmStatic external fun takeDamage(handle: Long): IntArray?
    @JvmStatic external fun renderPage(
        handle: Long, factor: Int, px: Int, py: Int, side: Int, x0: Int, y0: Int, x1: Int, y1: Int, out: ByteArray,
    ): Boolean
    @JvmStatic external fun selectionPage(handle: Long, factor: Int, px: Int, py: Int, side: Int, out: ByteArray): Boolean
    @JvmStatic external fun make(handle: Long, how: String): String
    @JvmStatic external fun still(handle: Long, how: String, side: Int, out: ByteArray): Int
    @JvmStatic external fun thumbnail(handle: Long, layer: Long, side: Int, out: ByteArray): Int
    @JvmStatic external fun pad(handle: Long, params: String, width: Int, height: Int, out: ByteArray): String
    @JvmStatic external fun colourAt(handle: Long, x: Int, y: Int): ByteArray?
}
