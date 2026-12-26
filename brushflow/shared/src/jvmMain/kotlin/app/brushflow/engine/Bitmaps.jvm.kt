package app.brushflow.engine

import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.platform.Font
import androidx.compose.ui.graphics.toComposeImageBitmap
import org.jetbrains.skia.ColorAlphaType
import org.jetbrains.skia.ColorType
import org.jetbrains.skia.Image
import org.jetbrains.skia.ImageInfo

actual fun fontOf(path: String): FontFamily? = runCatching { FontFamily(Font(java.io.File(path))) }.getOrNull()

actual fun imageOf(rgba: ByteArray, width: Int, height: Int): ImageBitmap =
    Image.makeRaster(ImageInfo(width, height, ColorType.RGBA_8888, ColorAlphaType.PREMUL), rgba, width * 4).toComposeImageBitmap()
