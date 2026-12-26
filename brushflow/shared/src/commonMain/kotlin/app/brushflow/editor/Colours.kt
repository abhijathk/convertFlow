package app.brushflow.editor

import kotlin.math.cbrt
import kotlin.math.pow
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

/** Cyan, magenta, yellow and black in percent, as plain arithmetic gives them. A CMYK picture has its own profile for this. */
fun Color.inks(): List<Float> {
    val k = 1 - maxOf(red, green, blue)
    return if (k >= .999f) listOf(0f, 0f, 0f, 100f) else listOf(red, green, blue).map { (1 - it - k) / (1 - k) * 100 } + k * 100
}

fun ofInks(v: List<Float>): Color {
    fun part(i: Int) = ((1 - v[i] / 100) * (1 - v[3] / 100)).coerceIn(0f, 1f)
    return Color(part(0), part(1), part(2))
}

/** Lightness, green to red and blue to yellow (CIE Lab, D65). */
fun Color.lab(): List<Float> {
    fun line(v: Float) = if (v <= .04045f) v / 12.92f else ((v + .055f) / 1.055f).pow(2.4f)
    val (r, g, b) = listOf(line(red), line(green), line(blue))
    fun f(t: Float) = if (t > .008856f) cbrt(t) else 7.787f * t + 16f / 116
    val x = f((.4124f * r + .3576f * g + .1805f * b) / .9505f)
    val y = f(.2126f * r + .7152f * g + .0722f * b)
    val z = f((.0193f * r + .1192f * g + .9505f * b) / 1.089f)
    return listOf(116 * y - 16, 500 * (x - y), 200 * (y - z))
}

fun ofLab(v: List<Float>): Color {
    val fy = (v[0] + 16) / 116
    fun back(t: Float) = if (t > .2069f) t * t * t else (t - 16f / 116) / 7.787f
    val x = .9505f * back(fy + v[1] / 500)
    val y = back(fy)
    val z = 1.089f * back(fy - v[2] / 200)
    fun part(l: Float) = (if (l <= .0031308f) 12.92f * l else 1.055f * l.pow(1 / 2.4f) - .055f).coerceIn(0f, 1f)
    return Color(part(3.2406f * x - 1.5372f * y - .4986f * z), part(-.9689f * x + 1.8758f * y + .0415f * z), part(.0557f * x - .2040f * y + 1.0570f * z))
}
