package app.brushflow.engine

import androidx.compose.ui.graphics.ImageBitmap

/** An image from premultiplied RGBA bytes, which are copied. */
expect fun imageOf(rgba: ByteArray, width: Int, height: Int): ImageBitmap
