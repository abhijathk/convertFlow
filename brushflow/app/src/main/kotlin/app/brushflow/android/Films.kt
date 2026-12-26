package app.brushflow.android

import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val WAIT = 10_000L

/** Writes an H.264 film without sound. [picture] gives each frame as ARGB, or null to stop. */
internal fun writeFilm(path: String, width: Int, height: Int, fps: Float, count: Int, picture: (Int) -> IntArray?): Boolean {
    // The size is even already. Some encoders want more than that and round by themselves.
    val format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height).apply {
        setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
        setInteger(MediaFormat.KEY_BIT_RATE, (width.toLong() * height * 6).coerceIn(2_000_000, 60_000_000).toInt())
        setInteger(MediaFormat.KEY_FRAME_RATE, fps.roundToInt().coerceAtLeast(1))
        setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
        setInteger(MediaFormat.KEY_COLOR_STANDARD, MediaFormat.COLOR_STANDARD_BT709)
        setInteger(MediaFormat.KEY_COLOR_RANGE, MediaFormat.COLOR_RANGE_LIMITED)
        setInteger(MediaFormat.KEY_COLOR_TRANSFER, MediaFormat.COLOR_TRANSFER_SDR_VIDEO)
    }
    // The search for an encoder takes a format without a frame rate only.
    val asked = MediaFormat(format).apply { setString(MediaFormat.KEY_FRAME_RATE, null) }
    val name = MediaCodecList(MediaCodecList.REGULAR_CODECS).findEncoderForFormat(asked) ?: return false
    val codec = MediaCodec.createByCodecName(name)
    var muxer: MediaMuxer? = null
    var going = true
    try {
        codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        codec.start()
        val out = MediaMuxer(path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4).also { muxer = it }
        val info = MediaCodec.BufferInfo()
        var track = -1
        var next = 0
        while (true) {
            if (next <= count) {
                val i = codec.dequeueInputBuffer(WAIT)
                if (i >= 0) {
                    val time = (next * 1_000_000L / fps).toLong()
                    val px = if (next < count && going) picture(next) else null
                    if (px == null) {
                        if (next < count) going = false
                        codec.queueInputBuffer(i, 0, 0, time, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                        next = count + 1
                    } else {
                        val image = codec.getInputImage(i) ?: return false
                        fill(image, px, width, height)
                        codec.queueInputBuffer(i, 0, width * height * 3 / 2, time, 0)
                        next++
                    }
                }
            }
            val o = codec.dequeueOutputBuffer(info, if (next > count) WAIT else 0)
            if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                track = out.addTrack(codec.outputFormat)
                out.start()
            } else if (o >= 0) {
                val data = codec.getOutputBuffer(o)
                if (data != null && info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) out.writeSampleData(track, data, info)
                codec.releaseOutputBuffer(o, false)
                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
            }
        }
        if (track >= 0) out.stop()
        return going && track >= 0
    } finally {
        runCatching { codec.stop() }
        codec.release()
        runCatching { muxer?.release() }
        if (!going) File(path).delete()
    }
}

/** ARGB as the encoder's YUV, with the numbers of HD television. */
private fun fill(image: Image, px: IntArray, width: Int, height: Int) {
    check(image.format == ImageFormat.YUV_420_888)
    val (yy, uu, vv) = image.planes
    val row = ByteArray(yy.rowStride)
    for (y in 0 until height) {
        for (x in 0 until width) {
            val c = px[y * width + x]
            val l = 47 * (c shr 16 and 255) + 157 * (c shr 8 and 255) + 16 * (c and 255)
            row[x * yy.pixelStride] = (16 + (l + 128 shr 8)).toByte()
        }
        yy.buffer.position(y * yy.rowStride)
        yy.buffer.put(row, 0, (width - 1) * yy.pixelStride + 1)
    }
    for (y in 0 until height / 2) for (x in 0 until width / 2) {
        var r = 0
        var g = 0
        var b = 0
        for (k in 0..3) {
            val c = px[(y * 2 + k / 2) * width + x * 2 + k % 2]
            r += c shr 16 and 255
            g += c shr 8 and 255
            b += c and 255
        }
        uu.buffer.put(y * uu.rowStride + x * uu.pixelStride, (128 + (-26 * r - 86 * g + 112 * b + 512 shr 10)).toByte())
        vv.buffer.put(y * vv.rowStride + x * vv.pixelStride, (128 + (112 * r - 102 * g - 10 * b + 512 shr 10)).toByte())
    }
}

/** Takes a film apart into JPEG files, [fps] of them for each second. */
internal fun readFilm(path: String, folder: File, fps: Float, side: Int, most: Int): Int {
    val film = MediaMetadataRetriever()
    try {
        film.setDataSource(path)
        fun number(key: Int) = film.extractMetadata(key)?.toLongOrNull() ?: 0
        val millis = number(MediaMetadataRetriever.METADATA_KEY_DURATION)
        val w = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH).toInt()
        val h = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT).toInt()
        if (millis <= 0 || w <= 0 || h <= 0) return 0
        val k = min(1f, side.toFloat() / max(w, h))
        folder.mkdirs()
        val count = min(most, max(1, (millis * fps / 1000).toInt()))
        var made = 0
        for (i in 0 until count) {
            val at = (i * 1_000_000L / fps).toLong()
            val b = film.getScaledFrameAtTime(at, MediaMetadataRetriever.OPTION_CLOSEST, max(1, (w * k).roundToInt()), max(1, (h * k).roundToInt())) ?: continue
            File(folder, "%05d.jpg".format(i)).outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 95, it) }
            b.recycle()
            made++
        }
        return made
    } finally {
        film.release()
    }
}
