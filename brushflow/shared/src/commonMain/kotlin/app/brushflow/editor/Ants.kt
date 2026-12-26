package app.brushflow.editor

import androidx.compose.ui.graphics.Path

/**
 * The outline of the selected parts of a mask as closed loops, in mask pixels. Each loop runs along pixel edges with
 * the selected side on its right.
 */
fun outline(mask: ByteArray, width: Int, height: Int): Path {
    val w1 = width + 1
    fun on(x: Int, y: Int) = x in 0 until width && y in 0 until height && mask[y * width + x].toInt() and 255 >= 128
    // Bits of the directions that leave a corner: right, down, left, up.
    val leaving = ByteArray(w1 * (height + 1))
    for (y in 0..height) for (x in 0..width) {
        var bits = 0
        val upLeft = on(x - 1, y - 1)
        val upRight = on(x, y - 1)
        val downLeft = on(x - 1, y)
        val downRight = on(x, y)
        if (downRight && !upRight) bits = bits or 1
        if (downLeft && !downRight) bits = bits or 2
        if (upLeft && !downLeft) bits = bits or 4
        if (upRight && !upLeft) bits = bits or 8
        leaving[y * w1 + x] = bits.toByte()
    }
    val path = Path()
    val dx = intArrayOf(1, 0, -1, 0)
    val dy = intArrayOf(0, 1, 0, -1)
    for (start in leaving.indices) {
        while (leaving[start].toInt() != 0) {
            var x = start % w1
            var y = start / w1
            var way = leaving[start].toInt().countTrailingZeroBits()
            path.moveTo(x.toFloat(), y.toFloat())
            while (true) {
                val at = y * w1 + x
                leaving[at] = (leaving[at].toInt() and (1 shl way).inv()).toByte()
                x += dx[way]
                y += dy[way]
                val here = y * w1 + x
                if (here == start) break
                val bits = leaving[here].toInt()
                // At a corner where two loops touch, turn right to stay on this one.
                val next = intArrayOf((way + 1) % 4, way, (way + 3) % 4).firstOrNull { bits and (1 shl it) != 0 } ?: break
                if (next != way) path.lineTo(x.toFloat(), y.toFloat())
                way = next
            }
            path.close()
        }
    }
    return path
}
