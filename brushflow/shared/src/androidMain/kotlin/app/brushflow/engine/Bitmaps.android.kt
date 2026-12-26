package app.brushflow.engine

import android.graphics.Bitmap
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.graphics.asImageBitmap
import java.nio.ByteBuffer

actual fun fontOf(path: String): FontFamily? = runCatching { FontFamily(Font(java.io.File(path))) }.getOrNull()

actual fun imageOf(rgba: ByteArray, width: Int, height: Int): ImageBitmap {
    val b = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    b.copyPixelsFromBuffer(ByteBuffer.wrap(rgba, 0, width * height * 4))
    return b.asImageBitmap()
}
