package app.brushflow.engine

import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.font.FontFamily

/** An image from premultiplied RGBA bytes, which are copied. */
/** The font in the file [path], or null when this device can't show it. */
expect fun fontOf(path: String): FontFamily?

expect fun imageOf(rgba: ByteArray, width: Int, height: Int): ImageBitmap
