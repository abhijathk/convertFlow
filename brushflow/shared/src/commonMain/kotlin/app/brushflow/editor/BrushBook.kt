package app.brushflow.editor

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.brushflow.engine.StrokePoint
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.math.ceil
import kotlin.math.hypot

/** How a stroke gets thin at its ends without a pen. Lengths are in brush sizes, [thin] is the size left at the very end. */
@Serializable
data class Taper(val start: Float = 0f, val end: Float = 0f, val thin: Float = 0f, val fade: Boolean = false) {
    val on get() = start > 0 || end > 0
}

/** A tool with the settings the user wants back later. */
@Serializable
data class ToolPreset(val name: String, val tool: Tool, val settings: ToolSettings)

/** The value at a path such as `shapeDynamics.size.minimum`. */
fun JsonObject.at(path: String): JsonElement? = path.split('.').fold<String, JsonElement?>(this) { v, key -> (v as? JsonObject)?.get(key) }

fun JsonObject.number(path: String, other: Float = 0f) = (at(path) as? JsonPrimitive)?.floatOrNull ?: other
fun JsonObject.on(path: String) = (at(path) as? JsonPrimitive)?.booleanOrNull == true
fun JsonObject.word(path: String) = (at(path) as? JsonPrimitive)?.contentOrNull.orEmpty()

fun JsonObject.with(path: String, value: JsonElement): JsonObject {
    val key = path.substringBefore('.')
    val rest = path.substringAfter('.', "")
    return JsonObject(this + (key to if (rest.isEmpty()) value else ((this[key] as? JsonObject) ?: JsonObject(emptyMap())).with(rest, value)))
}

/** [other] over this, the way the engine lays a brush's changes over the brush. */
fun JsonObject.merged(other: JsonObject): JsonObject = JsonObject(this + other.mapValues { (key, v) ->
    val here = this[key]
    if (here is JsonObject && v is JsonObject) here.merged(v) else v
})

/** The tools that paint with a whole brush and not only a round spot. */
val WholeBrush = setOf(Tool.Brush, Tool.Pencil, Tool.Eraser, Tool.MixerBrush)

/** The tools with a round tip of their own that also work with a brush from the library. */
val Borrowing = setOf(
    Tool.Smudge, Tool.Blur, Tool.Sharpen, Tool.Dodge, Tool.Burn, Tool.Sponge, Tool.SpotHealing, Tool.Remove, Tool.HealingBrush, Tool.CloneStamp,
    Tool.PatternStamp, Tool.HistoryBrush, Tool.ColourReplacement, Tool.BackgroundEraser,
)

/** Whether [t] paints with a whole brush now. */
fun Editor.whole(t: Tool) = t in WholeBrush || t in Borrowing && of(t).brush != null

/** The tools with a size and a stroke, for which the brush settings say something. */
val Tool.hasBrush get() = this in WholeBrush || reach == Reach.Stroke

/** What the engine gets of a brush besides its name. */
fun ToolSettings.patch(): JsonObject {
    // The line ends where the finger does.
    var p = JsonObject(emptyMap()).with("smoothing.catchUpOnEnd", JsonPrimitive(true)).merged(edits)
    if (taper.on) {
        p = p.with("shapeDynamics.enabled", JsonPrimitive(true)).with("shapeDynamics.size.control", JsonPrimitive("penPressure"))
            .with("shapeDynamics.size.minimum", JsonPrimitive(taper.thin))
        if (taper.fade) p = p.with("transfer.enabled", JsonPrimitive(true)).with("transfer.opacity.control", JsonPrimitive("penPressure"))
    }
    return p
}

/** Thins the ends of a stroke through its pressure, point by point as the points come in. */
class Tapering(private val taper: Taper, size: Float) {
    private val start = taper.start * size
    private val end = taper.end * size
    private var last: StrokePoint? = null
    private var way = 0.0
    private val line = mutableListOf<Pair<StrokePoint, Double>>()

    /** More of the stroke, with its start thinned. A long jump gets points in between, so the thinning has its true length. */
    fun next(points: List<StrokePoint>): List<StrokePoint> {
        val out = mutableListOf<StrokePoint>()
        for (p in points) {
            val from = last
            val far = if (from == null) 0.0 else hypot(p.x - from.x, p.y - from.y)
            val near = if (way < start) start / 12.0 else if (end > 0) end / 12.0 else Double.MAX_VALUE
            val steps = if (from == null) 1 else ceil(far / near.coerceAtLeast(1.0)).toInt().coerceIn(1, 64)
            for (i in 1..steps) {
                val t = i.toDouble() / steps
                val q = if (from == null || i == steps) p else StrokePoint(
                    from.x + (p.x - from.x) * t, from.y + (p.y - from.y) * t, from.time + (p.time - from.time) * t,
                    if (p.pressure == null || from.pressure == null) p.pressure else from.pressure + (p.pressure - from.pressure) * t, p.tiltX, p.tiltY, p.rotation,
                )
                val at = way + far * t
                line += q to at
                out += q.pressed(if (start > 0) (at / start).coerceAtMost(1.0) else 1.0)
            }
            way += far
            last = p
        }
        return out
    }

    /** The whole stroke with both ends thinned, or null when what has been drawn is right already. */
    fun whole(): List<StrokePoint>? = if (end <= 0 || line.size < 2) null else line.map { (p, at) ->
        p.pressed(minOf(if (start > 0) at / start else 1.0, (way - at) / end, 1.0))
    }

    private fun StrokePoint.pressed(by: Double) = StrokePoint(x, y, time, (pressure ?: 1.0) * by, tiltX, tiltY, rotation)
}

/** What a stroke over the test sheets looks like in the hand of a pen: light at both ends, firm in the middle. */
fun wave(left: Float, right: Float, middle: Float, high: Float, taper: Taper, size: Float): List<StrokePoint> {
    val points = List(41) { i ->
        val t = i / 40.0
        val swing = kotlin.math.sin(t * 2 * kotlin.math.PI) * (1 - .25 * t)
        StrokePoint(left + (right - left) * t, middle - high * swing - high * .35 * (t - .5), t * 600, .12 + .88 * kotlin.math.sin(t * kotlin.math.PI), 25 * t, 12.0)
    }
    if (!taper.on) return points
    val t = Tapering(taper, size)
    val first = t.next(points.map { StrokePoint(it.x, it.y, it.time) })
    return t.whole() ?: first
}

internal fun List<StrokePoint>.json() = JsonArray(map { p ->
    JsonArray(listOf(p.x, p.y, p.pressure, p.tiltX, p.tiltY, p.rotation, p.time).map(::JsonPrimitive))
})

/** The brushes of the engine: what each is made of, and the user's own ones. */
@Stable
class BrushBook(private val e: Editor) {
    /** The settings of brushes as they come, by name. The plain round one is "". */
    private val known = mutableStateMapOf<String, JsonObject>()

    /** Names by group, as in the engine's library. */
    var groups by mutableStateOf<List<Pair<String, List<String>>>>(emptyList())
        private set
    var own by mutableStateOf<List<String>>(emptyList())
        private set

    /** Brushes with a picture for a tip, which other brushes can borrow. */
    var tips by mutableStateOf<List<String>>(emptyList())
        private set

    /** The user's patterns, by id. */
    var patterns by mutableStateOf<List<Pair<String, String>>>(emptyList())
        private set

    /** What the engine can't keep with a brush of the user. */
    var tapers by mutableStateOf<Map<String, Taper>>(emptyMap())
    var kits by mutableStateOf<List<ToolPreset>>(emptyList())

    /** Keeps the two above for the next start. The app sets it. */
    var keep: () -> Unit = {}

    /** The full settings of the brush in [s], or null until they have been read. */
    fun look(s: ToolSettings): JsonObject? {
        val key = s.brush.orEmpty()
        val base = known[key]
        if (base == null) e.run {
            if (key !in known) {
                val v = e.engine.command("brushflow.brush", buildJsonObject { s.brush?.let { put("preset", it) } }).jsonObject
                withContext(Dispatchers.Main) { known[key] = v }
            }
        }
        return base?.merged(s.edits)
    }

    suspend fun read() {
        val all = e.engine.command("brush.presets.list").jsonObject["presets"]?.jsonArray?.map { it.jsonObject }.orEmpty()
        val names = all.groupBy({ it.word("group").ifEmpty { "Yours" } }, { it.word("name") }).toList()
        val mine = all.filter { !it.on("builtin") }.map { it.word("name") }
        val tiles = e.engine.command("pattern.list").jsonArray.map { it.jsonObject }.filter { it.on("inLibrary") }.map { it.word("id") to it.word("name") }
        withContext(Dispatchers.Main) {
            groups = names
            own = mine
            tips = all.filter { it.word("tip") == "sampled" }.map { it.word("name") }
            patterns = tiles
        }
    }

    /** Keeps the brush in [s] under [name] and gives back what a tool holds that uses it. */
    fun save(name: String, s: ToolSettings, then: (ToolSettings) -> Unit) = e.run {
        e.engine.command("brushflow.saveBrush", buildJsonObject {
            put("name", name)
            s.brush?.let { put("preset", it) }
            put("size", s.size)
            put("opacity", s.opacity / 100)
            put("smoothing", s.smoothing / 100)
            put("brush", s.edits)
        })
        read()
        withContext(Dispatchers.Main) {
            known.remove(name)
            tapers = if (s.taper == Taper()) tapers - name else tapers + (name to s.taper)
            keep()
            then(s.copy(brush = name, edits = JsonObject(emptyMap())))
        }
    }

    fun rename(old: String, new: String) = e.run {
        e.engine.command("brush.presets.rename", buildJsonObject { put("name", old); put("newName", new) })
        read()
        withContext(Dispatchers.Main) {
            tapers[old]?.let { tapers = tapers - old + (new to it); keep() }
            known.remove(old)
            e.swapBrush(old, new)
        }
    }

    fun delete(name: String) = e.run {
        e.engine.command("brush.presets.delete", buildJsonObject { put("name", name) })
        read()
        withContext(Dispatchers.Main) {
            tapers = tapers - name
            keep()
            known.remove(name)
            e.swapBrush(name, null)
        }
    }

    /** The size a brush was made with. */
    suspend fun sizeOf(name: String): Float? =
        e.engine.command("brush.presets.list").jsonObject["presets"]?.jsonArray?.map { it.jsonObject }?.firstOrNull { it.word("name") == name }?.get("size")?.jsonPrimitive?.floatOrNull

    fun keepKit(k: ToolPreset) {
        kits = kits.filter { it.name != k.name } + k
        keep()
    }

    fun dropKit(k: ToolPreset) {
        kits = kits - k
        keep()
    }
}
