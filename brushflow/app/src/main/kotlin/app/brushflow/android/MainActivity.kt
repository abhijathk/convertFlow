package app.brushflow.android

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import app.brushflow.app.AppScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : ComponentActivity() {
    private val home get() = application as BrushFlow
    val photos = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { home.tablet.picked(it) }
    val files = registerForActivityResult(ActivityResultContracts.OpenDocument()) { home.tablet.picked(it) }
    val camera = registerForActivityResult(ActivityResultContracts.TakePicture()) { home.tablet.taken(it) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        home.tablet.activity = this
        enableEdgeToEdge()
        setContent {
            BackHandler(home.app.goesBack) { home.app.back() }
            AppScreen(home.app)
        }
        if (savedInstanceState == null) open(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        open(intent)
    }

    /** A picture another app sent or asked to show. */
    @Suppress("DEPRECATION")
    private fun open(i: Intent) {
        val uri = i.data ?: i.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri ?: return
        home.tablet.bring(uri, home.app::bring)
    }

    /** The whole screen is for the picture. The system's bars come back with a swipe from the edge. */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) WindowCompat.getInsetsController(window, window.decorView).run {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    override fun onStop() {
        super.onStop()
        home.app.saveNow()
    }

    override fun onDestroy() {
        if (home.tablet.activity === this) home.tablet.activity = null
        super.onDestroy()
    }

    fun say(text: String) = home.app.editor.say(text)
}
