package app.brushflow.editor

import androidx.compose.ui.graphics.Color
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Hue 0..360, saturation and brightness 0..1. Kept as picked, so grey and black remember their hue. */
data class Hsb(val hue: Float, val saturation: Float, val brightness: Float) {
    val colour get() = Color.hsv(hue.mod(360f), saturation.coerceIn(0f, 1f), brightness.coerceIn(0f, 1f))
}

fun Color.hsb(like: Hsb? = null): Hsb {
    val high = max(red, max(green, blue))
    val low = min(red, min(green, blue))
    val d = high - low
    val hue = when {
        d < 1e-5f -> like?.hue ?: 0f
        high == red -> 60 * ((green - blue) / d)
        high == green -> 60 * ((blue - red) / d + 2)
        else -> 60 * ((red - green) / d + 4)
    }.mod(360f)
    return Hsb(hue, if (high < 1e-5f) like?.saturation ?: 0f else d / high, high)
}

val Color.hex: String
    get() = "#" + listOf(red, green, blue).joinToString("") { (it * 255).roundToInt().toString(16).padStart(2, '0') }

fun colourOf(hex: String): Color? = hex.removePrefix("#").takeIf { it.length == 6 }?.toLongOrNull(16)?.let { Color(0xFF000000 or it) }
