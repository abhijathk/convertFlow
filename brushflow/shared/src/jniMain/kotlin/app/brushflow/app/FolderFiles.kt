package app.brushflow.app

import androidx.compose.ui.graphics.ImageBitmap
import app.brushflow.engine.EngineJson
import app.brushflow.engine.imageOf
import kotlinx.serialization.encodeToString
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.util.zip.Deflater
import java.util.zip.DeflaterOutputStream
import java.util.zip.InflaterInputStream

/** The gallery as a folder: each picture has a folder of its own with the layered file, a card and a small picture. */
class FolderFiles(root: File, private val temporary: File) : Files {
    private val pictures = File(root, "pictures")
    override val library: String = File(root, "library").path
    private val chosen = File(root, "settings.json")

    init {
        temporary.deleteRecursively()
        temporary.mkdirs()
        pictures.mkdirs()
    }

    private fun of(id: String, name: String) = File(File(pictures, id), name)

    /** All of the text or none of it, whatever happens while writing. */
    private fun put(f: File, write: (File) -> Unit) {
        f.parentFile!!.mkdirs()
        val t = File(f.path + ".new")
        write(t)
        check(t.renameTo(f)) { "Couldn't write ${f.name}" }
    }

    override fun works(): List<Work> = pictures.listFiles().orEmpty().mapNotNull { d ->
        if (!File(d, FILE).exists()) null
        // A picture whose card got lost still shows up.
        else runCatching { EngineJson.decodeFromString<Work>(File(d, CARD).readText()) }.getOrElse { Work(d.name, "Untitled", changed = d.lastModified()) }
    }

    override fun path(id: String): String = of(id, FILE).also { it.parentFile!!.mkdirs() }.path
    override fun write(w: Work) = put(of(w.id, CARD)) { it.writeText(EngineJson.encodeToString(w)) }

    override fun thumbnail(id: String): ImageBitmap? = runCatching {
        DataInputStream(InflaterInputStream(of(id, SMALL).inputStream().buffered())).use { s ->
            val w = s.readInt()
            val h = s.readInt()
            imageOf(ByteArray(w * h * 4).also(s::readFully), w, h)
        }
    }.getOrNull()

    override fun writeThumbnail(id: String, width: Int, height: Int, rgba: ByteArray) = put(of(id, SMALL)) { f ->
        DataOutputStream(DeflaterOutputStream(f.outputStream().buffered(), Deflater(Deflater.BEST_SPEED))).use { s ->
            s.writeInt(width)
            s.writeInt(height)
            s.write(rgba, 0, width * height * 4)
        }
    }

    override fun duplicate(from: String, to: String) {
        File(pictures, from).copyRecursively(File(pictures, to))
    }

    override fun delete(id: String) {
        File(pictures, id).deleteRecursively()
    }

    override fun extra(id: String): String? = of(id, EXTRA).takeIf { it.exists() }?.readText()
    override fun writeExtra(id: String, text: String) = put(of(id, EXTRA)) { it.writeText(text) }
    override fun lapse(id: String): String = of(id, LAPSE).also { it.mkdirs() }.path
    override fun remove(path: String) { File(path).delete() }

    override fun passing(name: String): String = File(temporary, name).path
    override fun clearPassing(): Long {
        val all = temporary.listFiles().orEmpty()
        val size = temporary.walk().filter { it.isFile }.sumOf { it.length() }
        all.forEach { it.deleteRecursively() }
        return size
    }

    private val history = File(root, "history.txt")
    override val logFile: String = history.path
    override fun log(line: String) = history.appendText(line + "\n")
    override fun clearLog() { history.delete() }

    override fun linked(name: String): String = File(File(library).parentFile, "linked").also { it.mkdirs() }.resolve(name).path
    override fun passingFolder(name: String): String = File(temporary, name).also { it.deleteRecursively(); it.mkdirs() }.path
    override fun inside(folder: String) = File(folder).walk().filter { it.isFile }.map { it.path }.sorted().toList()

    override var settings: String
        get() = if (chosen.exists()) chosen.readText() else "{}"
        set(v) = put(chosen) { it.writeText(v) }

    private companion object {
        const val FILE = "picture.pcraft"
        const val EXTRA = "extra.json"
        const val LAPSE = "lapse"
        const val CARD = "card.json"
        const val SMALL = "small.bin"
    }
}
