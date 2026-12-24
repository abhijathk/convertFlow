// Writes the section app's native Android pieces into the generated project (src-tauri/gen is not committed):
//   - MainActivity with an `AndroidBars` bridge the web UI calls: system-bar icon colour, real safe-area insets,
//     the native share sheet, haptic feedback and screen orientation (e.g. the periodic table in landscape).
//   - AndroidManifest without the INTERNET permission, unless the app has tools that fetch live data (ONLINE_FLAVORS).
//   - shareFile: saves or sends files the app makes (invoices, feeds) through the share sheet.
// usage: node scripts/apply-android-native.mjs units
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const flavor = process.argv[2];
if (!flavor) { console.error('usage: apply-android-native.mjs <flavor>'); process.exit(1); }
const id = JSON.parse(readFileSync(join('src-tauri', `tauri.${flavor}.conf.json`), 'utf8')).identifier;
const main = join('src-tauri', 'gen', 'android', 'app', 'src', 'main');

writeFileSync(join(main, 'java', ...id.split('.'), 'MainActivity.kt'), `package ${id}

import android.content.Intent
import android.content.pm.ActivityInfo
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var web: WebView? = null
  @Volatile private var insets = "0,0,0,0"

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // Keep the real status-bar, cutout and gesture-bar sizes (in CSS pixels) and hand them to the page whenever they change.
    ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { v, wi ->
      val i = wi.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val d = resources.displayMetrics.density
      insets = "\${i.top / d},\${i.bottom / d},\${i.left / d},\${i.right / d}"
      web?.post { web?.evaluateJavascript("window.__setInsets&&window.__setInsets('\$insets')", null) }
      ViewCompat.onApplyWindowInsets(v, wi)
    }
  }

  // Back on the first screen sends the app to the background (as most single-screen apps do) instead of closing it.
  @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
  override fun onBackPressed() {
    moveTaskToBack(true)
  }

  // Tauri's Android runtime aborts ("pthread_mutex_lock called on a destroyed mutex") when the process is torn down the normal way,
  // which Google Play would count as a crash. Ending the process directly avoids that shutdown path.
  override fun onDestroy() {
    android.os.Process.killProcess(android.os.Process.myPid())
    super.onDestroy()
  }

  override fun onWebViewCreate(webView: WebView) {
    web = webView
    webView.addJavascriptInterface(SystemBars(), "AndroidBars")
  }

  inner class SystemBars {
    // The page has its own day/night switch, so it tells Android which colour the bar icons should be.
    @JavascriptInterface
    fun setDark(dark: Boolean) {
      runOnUiThread {
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        bars.isAppearanceLightStatusBars = !dark
        bars.isAppearanceLightNavigationBars = !dark
      }
    }

    @JavascriptInterface
    fun insets(): String = insets

    // Opens Android's own share sheet (Messages, WhatsApp, email…).
    @JavascriptInterface
    fun share(text: String) {
      runOnUiThread {
        val send = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text) }
        startActivity(Intent.createChooser(send, null))
      }
    }

    // Shares a PNG (base64) with a caption; the project's FileProvider serves it from the cache folder.
    @JavascriptInterface
    fun shareImage(base64: String, text: String) {
      runOnUiThread {
        try {
          val dir = java.io.File(cacheDir, "shared").apply { mkdirs() }
          val file = java.io.File(dir, "conversion.png")
          file.writeBytes(android.util.Base64.decode(base64, android.util.Base64.DEFAULT))
          val uri = androidx.core.content.FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", file)
          val send = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"; putExtra(Intent.EXTRA_STREAM, uri); putExtra(Intent.EXTRA_TEXT, text); clipData = android.content.ClipData.newRawUri("", uri); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          startActivity(Intent.createChooser(send, null))
        } catch (e: Exception) {
          val send = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text) }
          startActivity(Intent.createChooser(send, null))
        }
      }
    }

    // Saves or sends a file the app made (an invoice PDF, a feed): Android's share sheet offers Files, Drive, email and the rest.
    @JavascriptInterface
    fun shareFile(base64: String, name: String, mime: String) {
      runOnUiThread {
        try {
          val dir = java.io.File(cacheDir, "shared").apply { mkdirs() }
          val file = java.io.File(dir, name.replace(Regex("[^A-Za-z0-9._-]"), "_").ifBlank { "file" })
          file.writeBytes(android.util.Base64.decode(base64, android.util.Base64.DEFAULT))
          val uri = androidx.core.content.FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", file)
          val send = Intent(Intent.ACTION_SEND).apply {
            type = mime.ifBlank { "application/octet-stream" }; putExtra(Intent.EXTRA_STREAM, uri); clipData = android.content.ClipData.newRawUri("", uri); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          startActivity(Intent.createChooser(send, name))
        } catch (e: Exception) {
          android.widget.Toast.makeText(this@MainActivity, "Could not share the file", android.widget.Toast.LENGTH_SHORT).show()
        }
      }
    }

    // A light tick; needs no permission.
    @JavascriptInterface
    fun haptic() {
      runOnUiThread { window.decorView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
    }

    // "landscape" turns the screen sideways (either way, following the sensor); anything else gives control back
    // to the phone's own rotation setting. Used by wide views such as the periodic table.
    @JavascriptInterface
    fun setOrientation(mode: String) {
      runOnUiThread {
        requestedOrientation = if (mode == "landscape") ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
      }
    }
  }
}
`);

// Apps whose tools fetch live data keep the internet permission (see ONLINE_MODES in src/lib/flavor.ts); the rest ship without it.
const ONLINE_FLAVORS = new Set(['business']);
const mf = join(main, 'AndroidManifest.xml');
if (!ONLINE_FLAVORS.has(flavor)) writeFileSync(mf, readFileSync(mf, 'utf8').replace(/^\s*<uses-permission android:name="android\.permission\.INTERNET"\s*\/>\s*\n/m, ''));
console.log(`Android native pieces written for ${id}`);
