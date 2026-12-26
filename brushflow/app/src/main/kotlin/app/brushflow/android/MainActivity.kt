package app.brushflow.android

import android.content.Intent
import androidx.activity.result.contract.ActivityResultContract
import android.view.KeyEvent
import android.content.Context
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
    val many = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { home.tablet.pickedMany(it) }
    val folder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { home.tablet.pickedFolder(it) }
    val camera = registerForActivityResult(ActivityResultContracts.TakePicture()) { home.tablet.taken(it) }

    val place = registerForActivityResult(object : ActivityResultContract<Pair<String, String>, Uri?>() {
        override fun createIntent(context: Context, input: Pair<String, String>): Intent =
            Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(input.first).putExtra(Intent.EXTRA_TITLE, input.second)

        override fun parseResult(resultCode: Int, intent: Intent?) = intent?.data.takeIf { resultCode == RESULT_OK }
    }) { home.tablet.placed(it) }

    /** What has the focus gets a key first, so letters go into a field that is typed in. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val keys = if (event.action == KeyEvent.ACTION_DOWN) nameOf(event) else null
        if (keys != null && home.app.keys.asked != null) return home.app.keys.press(keys)
        return super.dispatchKeyEvent(event) || keys != null && home.app.keys.press(keys)
    }

    /** `Ctrl Shift Z`, or null for a key that means nothing alone. */
    private fun nameOf(e: KeyEvent): String? {
        val key = when (val c = e.keyCode) {
            in KeyEvent.KEYCODE_F1..KeyEvent.KEYCODE_F12 -> "F${c - KeyEvent.KEYCODE_F1 + 1}"
            KeyEvent.KEYCODE_FORWARD_DEL, KeyEvent.KEYCODE_DEL -> "Delete"
            KeyEvent.KEYCODE_SPACE -> "Space"
            KeyEvent.KEYCODE_DPAD_LEFT -> "Left"
            KeyEvent.KEYCODE_DPAD_RIGHT -> "Right"
            KeyEvent.KEYCODE_DPAD_UP -> "Up"
            KeyEvent.KEYCODE_DPAD_DOWN -> "Down"
            else -> e.getUnicodeChar(0).takeIf { it > 32 }?.toChar()?.uppercase() ?: return null
        }
        return listOfNotNull("Ctrl".takeIf { e.isCtrlPressed || e.isMetaPressed }, "Alt".takeIf { e.isAltPressed }, "Shift".takeIf { e.isShiftPressed }, key).joinToString(" ")
    }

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
