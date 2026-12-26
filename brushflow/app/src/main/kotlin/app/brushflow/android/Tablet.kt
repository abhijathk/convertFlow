package app.brushflow.android

import android.content.ActivityNotFoundException
import android.app.ActivityManager
import android.content.ClipData
import android.content.ContentUris
import android.provider.DocumentsContract
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.media.RingtoneManager
import android.net.Uri
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Debug
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia.ImageOnly
import androidx.core.content.FileProvider
import app.brushflow.app.Device
import app.brushflow.app.Picked
import app.brushflow.engine.EngineError
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

/** Photos, files, the camera and sharing on Android. */
class Tablet(private val context: Context, private val passing: File) : Device {
    /** The activity that can ask the user for something. */
    var activity: MainActivity? = null
    private var then: ((Picked) -> Unit)? = null
    private var photo: File? = null

    override fun pickPhoto(then: (Picked) -> Unit) = ask(then) { it.photos.launch(PickVisualMediaRequest(ImageOnly)) }
    override fun pickFile(then: (Picked) -> Unit) = ask(then) { it.files.launch(arrayOf("*/*")) }

    override fun takePhoto(then: (Picked) -> Unit) = ask(then) {
        val f = File(passing.apply { mkdirs() }, "Photo.jpg")
        photo = f
        it.camera.launch(shared(f))
    }

    private var several: ((List<Picked>) -> Unit)? = null
    private var deep = false

    override fun pickMany(then: (List<Picked>) -> Unit) {
        several = then
        ask({}) { it.many.launch(arrayOf("image/*", "application/octet-stream")) }
    }

    override fun pickFolder(inside: Boolean, then: (List<Picked>) -> Unit) {
        several = then
        deep = inside
        ask({}) { it.folder.launch(null) }
    }

    /** Copies all of [uris] to where the engine reads them. Those of the same name get a number. */
    fun pickedMany(uris: List<Uri>) {
        val next = several ?: return
        several = null
        val main = activity ?: return
        if (uris.isEmpty()) return
        thread {
            val home = File(passing, "chosen").apply { mkdirs() }
            val all = uris.mapNotNull { uri ->
                runCatching {
                    val name = nameOf(uri)
                    val f = generateSequence(1) { it + 1 }.map { n -> File(home, if (n == 1) name else "${name.substringBeforeLast('.')} $n.${name.substringAfterLast('.')}") }.first { !it.exists() }
                    (context.contentResolver.openInputStream(uri) ?: throw IOException("no data")).use { i -> f.outputStream().use(i::copyTo) }
                    val g = if (f.extension.lowercase() in listOf("heic", "heif", "avif")) decoded(f) else f
                    Picked(g.path, g.name)
                }.getOrNull()
            }
            main.runOnUiThread {
                next(all)
                if (all.size < uris.size) main.say("${uris.size - all.size} files couldn't be read")
            }
        }
    }

    fun pickedFolder(tree: Uri?) {
        if (tree == null) return
        thread {
            val found = mutableListOf<Uri>()
            fun look(id: String, depth: Int) {
                val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, id)
                val columns = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_DISPLAY_NAME)
                context.contentResolver.query(children, columns, null, null, null)?.use { c ->
                    while (c.moveToNext()) {
                        val type = c.getString(1).orEmpty()
                        if (type == DocumentsContract.Document.MIME_TYPE_DIR) { if (deep && depth < 32) look(c.getString(0), depth + 1) }
                        else if (type.startsWith("image/") || c.getString(2).orEmpty().substringAfterLast('.').lowercase() in Layered) found += DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0))
                    }
                }
            }
            val ok = runCatching { look(DocumentsContract.getTreeDocumentId(tree), 0) }
            activity?.runOnUiThread { if (ok.isFailure || found.isEmpty()) activity?.say("This folder holds no images") else pickedMany(found) }
        }
    }

    private fun ask(then: (Picked) -> Unit, launch: (MainActivity) -> Unit) {
        val a = activity ?: return
        this.then = then
        try {
            launch(a)
        } catch (_: ActivityNotFoundException) {
            a.say("This tablet has no app for that")
        }
    }

    fun taken(done: Boolean) {
        val f = photo ?: return
        if (done) give(Picked(f.path, f.name))
    }

    /** Copies what the user picked to where the engine can read it, then hands it on. */
    fun picked(uri: Uri?) {
        if (uri == null) return
        val next = then
        then = null
        bring(uri) { next?.invoke(it) }
    }

    fun bring(uri: Uri, done: (Picked) -> Unit) {
        val main = activity
        thread {
            val r = runCatching {
                val name = nameOf(uri)
                val f = File(passing.apply { mkdirs() }, name)
                (context.contentResolver.openInputStream(uri) ?: throw IOException("no data")).use { i -> f.outputStream().use(i::copyTo) }
                if (f.extension.lowercase() in listOf("heic", "heif", "avif")) decoded(f) else f
            }
            main?.runOnUiThread { r.fold({ done(Picked(it.path, it.name)) }, { main.say("This file can't be read") }) }
        }
    }

    private fun give(p: Picked) {
        then?.invoke(p)
        then = null
    }

    private fun nameOf(uri: Uri): String {
        val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
        val clean = name.orEmpty().substringAfterLast('/').ifBlank { "Picture" }
        if ('.' in clean) return clean
        return "$clean.${MimeTypeMap.getSingleton().getExtensionFromMimeType(context.contentResolver.getType(uri)) ?: "png"}"
    }

    /** Formats Android reads and the engine doesn't, as PNG. */
    private fun decoded(f: File): File {
        val b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(f)) { d, _, _ -> d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE }
        return File(f.path.substringBeforeLast('.') + ".png").also { o -> o.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
    }

    override fun photo(path: String, side: Int): Triple<IntArray, Int, Int>? {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, o)
        if (o.outWidth <= 0) return null
        o.inJustDecodeBounds = false
        while (maxOf(o.outWidth, o.outHeight) / (o.inSampleSize.coerceAtLeast(1) * 2) >= side) o.inSampleSize = o.inSampleSize.coerceAtLeast(1) * 2
        val b = BitmapFactory.decodeFile(path, o) ?: return null
        return Triple(IntArray(b.width * b.height).also { b.getPixels(it, 0, b.width, 0, 0, b.width, b.height) }, b.width, b.height)
    }

    override fun memory(): Pair<Long, Long> {
        val all = ActivityManager.MemoryInfo().also { context.getSystemService(ActivityManager::class.java).getMemoryInfo(it) }.totalMem
        // The pictures lie outside the part Java counts.
        return Debug.getNativeHeapAllocatedSize() + Runtime.getRuntime().let { it.totalMemory() - it.freeMemory() } to all
    }

    private fun shared(f: File): Uri = FileProvider.getUriForFile(context, "${context.packageName}.passing", f)
    private fun mime(f: File) = MimeTypeMap.getSingleton().getMimeTypeFromExtension(f.extension.lowercase()) ?: "application/octet-stream"

    override fun share(paths: List<String>) {
        val a = activity ?: return
        val all = ArrayList(paths.map { shared(File(it)) })
        val send = if (all.size == 1) Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, all[0])
        else Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, all)
        send.type = paths.map { mime(File(it)) }.distinct().singleOrNull() ?: "*/*"
        send.clipData = ClipData.newRawUri(null, all[0]).apply { all.drop(1).forEach { addItem(ClipData.Item(it)) } }
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        a.startActivity(Intent.createChooser(send, null))
    }

    override fun print(path: String, name: String) {
        val a = activity ?: return
        val f = File(path)
        a.getSystemService(PrintManager::class.java).print(name, object : PrintDocumentAdapter() {
            override fun onLayout(old: PrintAttributes?, new: PrintAttributes, stop: CancellationSignal, done: LayoutResultCallback, extras: Bundle?) {
                if (stop.isCanceled) return done.onLayoutCancelled()
                val info = PrintDocumentInfo.Builder("$name.pdf").setContentType(PrintDocumentInfo.CONTENT_TYPE_PHOTO)
                done.onLayoutFinished(info.setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN).build(), old != new)
            }

            override fun onWrite(pages: Array<out PageRange>, to: ParcelFileDescriptor, stop: CancellationSignal, done: WriteResultCallback) {
                try {
                    f.inputStream().use { i -> ParcelFileDescriptor.AutoCloseOutputStream(to).use(i::copyTo) }
                    done.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: IOException) {
                    done.onWriteFailed(e.message)
                }
            }
        }, null)
    }

    override fun film(path: String, width: Int, height: Int, fps: Float, count: Int, picture: (Int) -> IntArray?): Boolean = writeFilm(path, width, height, fps, count, picture)
    override fun frames(path: String, folder: String, fps: Float, side: Int, most: Int): Int = readFilm(path, File(folder), fps, side, most)

    override fun ding() {
        val sound = RingtoneManager.getRingtone(context, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)) ?: return
        sound.play()
    }

    override fun storage(): Pair<Long, Long> =
        context.filesDir.usableSpace to listOf(context.filesDir, context.cacheDir).sumOf { d -> d.walk().filter { it.isFile }.sumOf { it.length() } }

    private var asked: Pair<File, () -> Unit>? = null

    override fun ask(path: String, done: () -> Unit) {
        val f = File(path)
        asked = f to done
        try {
            activity?.place?.launch(mime(f) to f.name)
        } catch (_: ActivityNotFoundException) {
            asked = null
            activity?.say("This tablet has no app for that")
        }
    }

    /** The user chose [to] for the file that waits, or nothing. */
    fun placed(to: Uri?) {
        val (f, done) = asked ?: return
        asked = null
        val main = activity ?: return
        if (to == null) return
        thread {
            val ok = runCatching { (context.contentResolver.openOutputStream(to) ?: throw IOException("no place")).use { o -> f.inputStream().use { it.copyTo(o) } } }
            main.runOnUiThread { if (ok.isSuccess) done() else main.say("The file couldn't be written there") }
        }
    }

    override fun size(path: String): Pair<Int, Int>? {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, o)
        return if (o.outWidth > 0) o.outWidth to o.outHeight else null
    }

    override fun keep(path: String, place: String, folder: String, replace: Boolean): String {
        val f = File(path)
        val type = mime(f)
        // The gallery takes what it can show. The rest goes where files go.
        val image = type in listOf("image/png", "image/jpeg", "image/webp", "image/gif")
        val film = type.startsWith("video/") && place == "Pictures"
        val home = (if (film) "Movies/brushFlow" else if (image && place == "Pictures") "Pictures/brushFlow" else "Download/brushFlow") + if (folder.isEmpty()) "" else "/${folder.filter { it !in "\\/:*?\"<>|" }}"
        val table = if (film) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else if (home.startsWith("Pictures")) MediaStore.Images.Media.EXTERNAL_CONTENT_URI else MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val resolver = context.contentResolver
        // Only the app's own files are seen here, so nothing of another app is written over.
        val old = if (!replace) null else resolver.query(
            table, arrayOf(MediaStore.MediaColumns._ID), "${MediaStore.MediaColumns.DISPLAY_NAME}=? AND ${MediaStore.MediaColumns.RELATIVE_PATH}=?", arrayOf(f.name, "$home/"), null,
        )?.use { if (it.moveToFirst()) ContentUris.withAppendedId(table, it.getLong(0)) else null }
        if (old != null) {
            (resolver.openOutputStream(old, "wt") ?: throw EngineError("The tablet didn't take the file")).use { o -> f.inputStream().use { it.copyTo(o) } }
            return home
        }
        val row = resolver.insert(table, ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, f.name)
            put(MediaStore.MediaColumns.MIME_TYPE, type)
            put(MediaStore.MediaColumns.RELATIVE_PATH, home)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }) ?: throw EngineError("The tablet didn't take the file")
        try {
            resolver.openOutputStream(row)!!.use { o -> f.inputStream().use { it.copyTo(o) } }
            resolver.update(row, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (e: IOException) {
            resolver.delete(row, null, null)
            throw EngineError("The tablet couldn't store the file. Is there space left?")
        }
        return home
    }

    private companion object {
        /** Picture files that Android gives no image type. */
        val Layered = listOf("psd", "psb", "tif", "tiff", "dng", "cr2", "cr3", "nef", "arw", "orf", "rw2", "raf", "exr", "hdr", "ora", "kra", "svg", "tga", "pcraft")
    }
}
