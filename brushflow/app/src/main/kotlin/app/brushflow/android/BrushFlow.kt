package app.brushflow.android

import android.app.Application
import app.brushflow.app.App
import app.brushflow.app.FolderFiles
import app.brushflow.engine.RustEngine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import java.io.File

/** Holds the open picture, so it outlives the activity when the tablet turns or the window changes. */
class BrushFlow : Application() {
    lateinit var tablet: Tablet
        private set
    lateinit var app: App
        private set

    override fun onCreate() {
        super.onCreate()
        System.loadLibrary("brushflow_engine")
        val passing = File(cacheDir, "passing")
        tablet = Tablet(this, passing)
        app = App(RustEngine(), FolderFiles(filesDir, passing), tablet, CoroutineScope(SupervisorJob() + Dispatchers.Main))
        val m = resources.displayMetrics
        app.screenSize = maxOf(m.widthPixels, m.heightPixels) to minOf(m.widthPixels, m.heightPixels)
    }
}
