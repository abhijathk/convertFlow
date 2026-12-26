package app.brushflow.app

import androidx.compose.ui.graphics.ImageBitmap
import kotlinx.serialization.Serializable

/** A picture in the gallery. */
@Serializable
data class Work(
    val id: String,
    val name: String,
    val width: Int = 0,
    val height: Int = 0,
    val layers: Int = 1,
    val frames: Int = 0,
    val changed: Long = 0,
    val folder: String? = null,
)

/** Where pictures and settings are kept. Calls may take a while: keep them off the main thread. */
interface Files {
    fun works(): List<Work>

    /** The file of a picture, in the engine's own format. */
    fun path(id: String): String
    fun write(w: Work)
    fun thumbnail(id: String): ImageBitmap?
    fun writeThumbnail(id: String, width: Int, height: Int, rgba: ByteArray)
    fun duplicate(from: String, to: String)
    fun delete(id: String)

    /** The folder of the user's own brushes and other presets. */
    val library: String

    /** A file for passing something on, emptied at the next start. */
    fun passing(name: String): String

    /** Removes all of those files. Gives how many bytes they took. */
    fun clearPassing(): Long

    /** A line for the history log, and the file it is in. */
    fun log(line: String)
    val logFile: String
    fun clearLog()

    /** Where a file lives that a picture links to. It stays there. */
    fun linked(name: String): String

    /** What belongs to a picture besides itself, as text. */
    fun extra(id: String): String?
    fun writeExtra(id: String, text: String)

    /** The folder with the steps of a picture's time-lapse. */
    fun lapse(id: String): String
    fun remove(path: String)

    /** An empty folder for passing something on. */
    fun passingFolder(name: String): String
    fun inside(folder: String): List<String>
    var settings: String
}

class Picked(val path: String, val name: String)

/** What the tablet itself does. */
interface Device {
    fun pickPhoto(then: (Picked) -> Unit)
    fun pickFile(then: (Picked) -> Unit)
    /** Several files at once. */
    fun pickMany(then: (List<Picked>) -> Unit) = pickFile { then(listOf(it)) }

    /** The images of a folder, with those of the folders [inside] it if wanted. */
    fun pickFolder(inside: Boolean, then: (List<Picked>) -> Unit) = pickMany(then)
    fun takePhoto(then: (Picked) -> Unit)
    /** The pixels of a photo as ARGB, made to fit in [side], or null when it can't be read. */
    fun pixels(path: String, side: Int): IntArray? = photo(path, side)?.first

    /** The same with its width and height. */
    fun photo(path: String, side: Int): Triple<IntArray, Int, Int>? = null
    /** How large the image in a file is, or null when only the engine can read it. */
    fun size(path: String): Pair<Int, Int>? = null
    fun share(paths: List<String>)

    /** Memory in use and at hand, in bytes. */
    fun memory(): Pair<Long, Long>? = null

    /** Hands a finished PDF to the tablet's print screen. */
    fun print(path: String, name: String) = share(listOf(path))

    /**
     * Puts a finished file where the user's other files are and says where that is. Pictures go to the folder [place].
     * With [folder] they get a folder of their own there. [replace] writes over a file of the same name.
     */
    fun keep(path: String, place: String = "Pictures", folder: String = "", replace: Boolean = false): String

    /** Lets the user say where a finished file goes. */
    fun ask(path: String, done: () -> Unit) {
        keep(path)
        done()
    }

    /**
     * Writes an MP4 film of [count] pictures of [width] × [height]. [picture] gives each as ARGB, or null to stop. False
     * when the tablet can't, or when it was stopped.
     */
    fun film(path: String, width: Int, height: Int, fps: Float, count: Int, picture: (Int) -> IntArray?): Boolean = false

    /** Writes the pictures of a film into [folder], [fps] of them for each second, made to fit in [side]. Gives how many. */
    fun frames(path: String, folder: String, fps: Float, side: Int, most: Int): Int = 0

    /** A short sound: something is done. */
    fun ding() = Unit

    /** Free and used storage of the app, in bytes. */
    fun storage(): Pair<Long, Long>? = null
}
