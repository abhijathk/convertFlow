package app.brushflow.engine

import androidx.compose.ui.unit.IntRect
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** What the engine says when an action can't be done, in words for the user. */
class EngineError(message: String) : Exception(message)

/** The part of the picture that has to be drawn again. */
sealed interface Damage {
    data object None : Damage
    data object All : Damage
    data class Area(val x0: Int, val y0: Int, val x1: Int, val y1: Int) : Damage
}

/** A place on a stroke, in picture pixels. */
class StrokePoint(
    val x: Double,
    val y: Double,
    val time: Double,
    /** Null for a finger: it has no pressure to speak of. */
    val pressure: Double? = null,
    val tiltX: Double = 0.0,
    val tiltY: Double = 0.0,
    val rotation: Double = 0.0,
)

/**
 * The picture engine, one open picture at a time. Android and the computer reach it through JNI; an iOS or web version
 * brings its own implementation. Calls that change something must come from one thread at a time.
 */
interface Engine {
    fun command(id: String, params: JsonObject = JsonObject(emptyMap())): JsonElement
    fun inspect(): Picture?
    fun commands(): List<Command>
    fun open(path: String, name: String)
    fun closeAll()
    fun save(path: String)
    
    /** Writes a copy. [how] holds quality, width, height, resample, transparency, srgb, profile, contact and small. Returns its size in bytes. */
    fun export(path: String, format: String, how: JsonObject): Long

    fun strokeBegin(command: String, params: JsonObject, points: List<StrokePoint>): Damage
    fun strokePush(points: List<StrokePoint>): Damage
    fun strokeEnd(): JsonElement
    fun strokeCancel()
    fun takeDamage(): Damage

    /** A square of the shown picture as premultiplied RGBA. One pixel stands for [factor] picture pixels. */
    fun renderPage(factor: Int, px: Int, py: Int, side: Int, part: IntRect, out: ByteArray): Boolean

    /** How far each pixel of a page is selected, 0..255. False without a selection. */
    fun selectionPage(factor: Int, px: Int, py: Int, side: Int, out: ByteArray): Boolean

    /** A small picture of a layer, or of everything for null, that fits in [side]. Returns width and height. */
    fun thumbnail(layer: Long?, side: Int, out: ByteArray): Pair<Int, Int>?

    /**
     * A picture that fits in [side], as premultiplied RGBA, of the layers and the frame that [how] names: `show`, `hide`,
     * `only` and `frame`. May be asked for from any thread. Returns width and height.
     */
    fun still(how: JsonObject, side: Int, out: ByteArray): Pair<Int, Int>?

    /** Writes what [still] shows to the file `path`, as PNG or JPEG, or an animated GIF of `frames`. Any thread may ask. */
    fun make(how: JsonObject): JsonObject
    fun colourAt(x: Int, y: Int): Int?

    /** Trial strokes on a sheet of their own, as premultiplied RGBA. [params] are those of a stroke, with `strokes` of `points` and `color`. */
    fun pad(params: JsonObject, width: Int, height: Int, out: ByteArray)
}

@Serializable
data class Picture(
    val name: String,
    val width: Int,
    val height: Int,
    val mode: String = "Rgb",
    val depth: Int = 8,
    val resolution: Double = 72.0,
    val layers: List<Layer> = emptyList(),
    val activeLayer: Long? = null,
    val canUndo: Boolean = false,
    val canRedo: Boolean = false,
    val history: List<String> = emptyList(),
    /** The steps with those that were taken back. */
    val historySelection: Steps = Steps(),
    val hasSelection: Boolean = false,
    val selectionBounds: List<Double>? = null,
    val quickMask: Boolean = false,
    val channels: ChannelState = ChannelState(),
    val revision: Long = 0,
    val guides: Guides = Guides(),
    /** Where the rulers start counting, in picture pixels. */
    val zero: List<Double> = listOf(0.0, 0.0),
    /** The name of the colour profile inside the picture. */
    val profile: String? = null,
    val proofColors: Boolean = false,
    val gamutWarning: Boolean = false,
) {
    /** Strokes go into a mask or a saved selection, where only light and dark count. */
    val masking get() = quickMask || channels.target.kind.let { it != "composite" && it != "color" }
    val active get() = layers.firstOrNull { it.id == activeLayer }
}

@Serializable
data class ChannelState(val target: ChannelHeld = ChannelHeld())

@Serializable
data class ChannelHeld(val kind: String = "composite")

@Serializable
data class Steps(val rows: List<Step> = emptyList())

@Serializable
data class Step(val label: String, val current: Boolean = false)

@Serializable
data class Guides(val vertical: List<Guide> = emptyList(), val horizontal: List<Guide> = emptyList())

@Serializable
data class Guide(val at: Double, val colour: String? = null)

@Serializable
data class Layer(
    val id: Long,
    val name: String,
    val kind: String,
    val visible: Boolean = true,
    val opacity: Float = 1f,
    val fill: Float = 1f,
    val blend: String = "Normal",
    val clipped: Boolean = false,
    val hasMask: Boolean = false,
    val selected: Boolean = false,
    val alphaLocked: Boolean = false,
    val locked: Boolean = false,
    val depth: Int = 0,
    /** It has a picture for each frame of the timeline. */
    val video: Boolean = false,
    /** Its changed pictures show, not the footage as it came. */
    val altered: Boolean = false,
    /** The locked sheet at the very back. */
    val background: Boolean = false,
    /** Left, top, width and height of what is on it. */
    val bounds: List<Double> = emptyList(),
    val expanded: Boolean = true,
    val labelColor: String = "none",
    /** `{"kind", "params"}` of an adjustment layer. */
    val adjustment: JsonObject? = null,
    val maskEnabled: Boolean? = null,
    val maskLinked: Boolean? = null,
    val hasVectorMask: Boolean = false,
    val vectorMaskEnabled: Boolean? = null,
    val vectorMaskLinked: Boolean? = null,
    /** `{"fileName", "kind"}` of a smart object. */
    val smartSource: JsonObject? = null,
    val smartFilters: List<SmartFilter> = emptyList(),
    val smartFiltersEnabled: Boolean? = null,
    val stackMode: String? = null,
) {
    val smart get() = kind == "Smart Object"
}

/** A filter that lies on a smart object. */
@Serializable
data class SmartFilter(val command: String, val params: JsonObject? = null, val visible: Boolean = true, val opacity: Float = 1f, val blend: String = "Normal")

@Serializable
data class Command(
    val id: String,
    val label: String,
    val menu: List<String> = emptyList(),
    val enabled: Boolean = true,
    val params: String = "",
)

val EngineJson = Json { ignoreUnknownKeys = true; coerceInputValues = true }

/** Unwraps `{"ok": …}` and `{"error": …}`. */
fun answer(text: String): JsonElement {
    val o = EngineJson.parseToJsonElement(text).jsonObject
    o["error"]?.let { throw EngineError(it.jsonPrimitive.content) }
    return o.getValue("ok")
}
