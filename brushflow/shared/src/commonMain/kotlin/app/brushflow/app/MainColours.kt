package app.brushflow.app

import androidx.compose.ui.graphics.Color

/** Twelve colours that stand for a photo: its pixels are halved along their longest side again and again, then averaged. */
fun mainColours(pixels: IntArray): List<Color> {
    fun part(c: Int, k: Int) = c shr (16 - 8 * k) and 255
    var boxes = listOf(pixels.filter { it ushr 24 > 127 })
    if (boxes[0].isEmpty()) return emptyList()
    fun spread(b: List<Int>, k: Int) = b.maxOf { part(it, k) } - b.minOf { part(it, k) }
    while (boxes.size < 12) {
        val widest = boxes.maxBy { b -> if (b.size < 2) -1 else (0..2).maxOf { spread(b, it) } }
        val k = (0..2).maxBy { spread(widest, it) }
        if (widest.size < 2 || spread(widest, k) == 0) break
        val sorted = widest.sortedBy { part(it, k) }
        boxes = boxes.filter { it !== widest } + listOf(sorted.take(sorted.size / 2), sorted.drop(sorted.size / 2))
    }
    fun mean(b: List<Int>, k: Int) = (b.sumOf { part(it, k).toLong() } / b.size).toInt()
    return boxes.map { b -> Color(mean(b, 0), mean(b, 1), mean(b, 2)) }.distinct().sortedBy { it.red * .3f + it.green * .6f + it.blue * .1f }
}
