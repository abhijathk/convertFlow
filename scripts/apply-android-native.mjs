// Writes the section app's native Android pieces into the generated project (src-tauri/gen is not committed):
//   - MainActivity with an `AndroidBars` bridge the web UI calls: system-bar icon colour, real safe-area insets,
//     the native share sheet and haptic feedback.
//   - AndroidManifest without the INTERNET permission, unless the app has tools that fetch live data (ONLINE_FLAVORS).
//   - shareFile: saves or sends files the app makes (invoices, feeds) through the share sheet.
//   - keepScreenOn: holds the screen on while a tool streams live data.
//   - USB serial (USB_FLAVORS, hardwareFlow): reads a USB serial adapter through Android's USB host API with the
//     usb-serial-for-android library and streams the bytes to the bus simulator (src/lib/android-serial.ts).
// usage: node scripts/apply-android-native.mjs units
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const flavor = process.argv[2];
if (!flavor) { console.error('usage: apply-android-native.mjs <flavor>'); process.exit(1); }
const id = JSON.parse(readFileSync(join('src-tauri', `tauri.${flavor}.conf.json`), 'utf8')).identifier;
const main = join('src-tauri', 'gen', 'android', 'app', 'src', 'main');
const USB_FLAVORS = new Set(['hardware']);
const usb = USB_FLAVORS.has(flavor);
// Kotlin for the USB serial bridge. Kept free of string templates so this JS template literal stays plain.
const usbFields = usb ? `
  // ── USB serial: read an adapter that is already streaming and hand its bytes to the page ──
  private var usbPort: UsbSerialPort? = null
  private var usbIo: SerialInputOutputManager? = null
  private val usbAction by lazy { packageName + ".USB_PERMISSION" }

  private fun usbEvent(type: String, msg: String) {
    val q = org.json.JSONObject.quote(msg)
    web?.post { web?.evaluateJavascript("window.__usbSerialEvent&&window.__usbSerialEvent('" + type + "'," + q + ")", null) }
  }

  private fun usbOpen(baud: Int, dataBits: Int, stopBits: Int, parity: String) {
    val manager = getSystemService(android.content.Context.USB_SERVICE) as android.hardware.usb.UsbManager
    val driver = UsbSerialProber.getDefaultProber().findAllDrivers(manager).firstOrNull()
    if (driver == null) { usbEvent("error", "No USB serial adapter found. Connect one with a USB OTG cable and try again."); return }
    if (!manager.hasPermission(driver.device)) {
      val receiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(c: android.content.Context, i: Intent) {
          try { unregisterReceiver(this) } catch (_: Exception) {}
          if (i.getBooleanExtra(android.hardware.usb.UsbManager.EXTRA_PERMISSION_GRANTED, false)) usbOpen(baud, dataBits, stopBits, parity)
          else usbEvent("error", "USB access was not allowed.")
        }
      }
      androidx.core.content.ContextCompat.registerReceiver(this, receiver, android.content.IntentFilter(usbAction), androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED)
      val flags = if (android.os.Build.VERSION.SDK_INT >= 31) android.app.PendingIntent.FLAG_MUTABLE else 0
      manager.requestPermission(driver.device, android.app.PendingIntent.getBroadcast(this, 0, Intent(usbAction).setPackage(packageName), flags))
      return
    }
    try {
      val conn = manager.openDevice(driver.device) ?: throw Exception("Could not open the USB adapter.")
      val port = driver.ports[0]
      port.open(conn)
      val stop = if (stopBits == 2) UsbSerialPort.STOPBITS_2 else UsbSerialPort.STOPBITS_1
      val par = when (parity) { "even" -> UsbSerialPort.PARITY_EVEN; "odd" -> UsbSerialPort.PARITY_ODD; else -> UsbSerialPort.PARITY_NONE }
      port.setParameters(baud, dataBits, stop, par)
      usbPort = port
      val io = SerialInputOutputManager(port, object : SerialInputOutputManager.Listener {
        override fun onNewData(data: ByteArray) {
          val b = android.util.Base64.encodeToString(data, android.util.Base64.NO_WRAP)
          web?.post { web?.evaluateJavascript("window.__usbSerialData&&window.__usbSerialData('" + b + "')", null) }
        }
        override fun onRunError(e: Exception) { runOnUiThread { usbEvent("error", "The USB adapter stopped: " + (e.message ?: "disconnected")); usbClose() } }
      })
      usbIo = io
      io.start()
      usbEvent("open", String.format("%04x:%04x", driver.device.vendorId, driver.device.productId))
    } catch (e: Exception) { usbClose(); usbEvent("error", e.message ?: "Could not open the USB adapter.") }
  }

  private fun usbClose() {
    try { usbIo?.stop() } catch (_: Exception) {}
    usbIo = null
    val had = usbPort != null
    try { usbPort?.close() } catch (_: Exception) {}
    usbPort = null
    if (had) usbEvent("closed", "")
  }
` : '';
const usbBridge = usb ? `
    @JavascriptInterface
    fun usbSerialAvailable(): Boolean = packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_USB_HOST)

    @JavascriptInterface
    fun usbSerialOpen(baud: Int, dataBits: Int, stopBits: Int, parity: String) { runOnUiThread { usbClose(); usbOpen(baud, dataBits, stopBits, parity) } }

    @JavascriptInterface
    fun usbSerialClose() { runOnUiThread { usbClose() } }
` : '';

writeFileSync(join(main, 'java', ...id.split('.'), 'MainActivity.kt'), `package ${id}

import android.content.Intent
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
${usb ? 'import com.hoho.android.usbserial.driver.UsbSerialPort\nimport com.hoho.android.usbserial.driver.UsbSerialProber\nimport com.hoho.android.usbserial.util.SerialInputOutputManager\n' : ''}
class MainActivity : TauriActivity() {
  private var web: WebView? = null
  @Volatile private var insets = "0,0,0,0"
${usbFields}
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
${usb ? '    usbClose()\n' : ''}    android.os.Process.killProcess(android.os.Process.myPid())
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

    // Keeps the screen on while a tool streams live data (the bus simulator's USB receive).
    @JavascriptInterface
    fun keepScreenOn(on: Boolean) {
      runOnUiThread { if (on) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
${usbBridge}
    // A light tick; needs no permission.
    @JavascriptInterface
    fun haptic() {
      runOnUiThread { window.decorView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
    }
  }
}
`);

// Apps whose tools fetch live data keep the internet permission (see ONLINE_MODES in src/lib/flavor.ts); the rest ship without it.
const ONLINE_FLAVORS = new Set(['business']);
const mf = join(main, 'AndroidManifest.xml');
if (!ONLINE_FLAVORS.has(flavor)) writeFileSync(mf, readFileSync(mf, 'utf8').replace(/^\s*<uses-permission android:name="android\.permission\.INTERNET"\s*\/>\s*\n/m, ''));

// USB serial: the phone may act as USB host (not required to install), and the usb-serial-for-android library
// comes from JitPack. Tauri's generated Gradle files are patched in place; the script says if it cannot.
if (usb) {
  let m = readFileSync(mf, 'utf8');
  if (!m.includes('android.hardware.usb.host')) m = m.replace(/(\s*)<application/, '$1<uses-feature android:name="android.hardware.usb.host" android:required="false" />$1<application');
  writeFileSync(mf, m);
  const root = join('src-tauri', 'gen', 'android');
  const patch = (file, test, from, to, what) => {
    let t; try { t = readFileSync(file, 'utf8'); } catch { console.warn(`! ${file} not found: add ${what} by hand`); return; }
    if (t.includes(test)) return;
    const n = t.replace(from, to);
    if (n === t) console.warn(`! could not add ${what} to ${file}: add it by hand`); else writeFileSync(file, n);
  };
  // Libraries resolve from allprojects { repositories }, so JitPack goes there (and in buildscript, for plugins):
  // replacing only the first mavenCentral() put it in buildscript alone and the USB library was not found.
  { const f = join(root, 'build.gradle.kts'), t = readFileSync(f, 'utf8');
    const n = t.replace(/(repositories\s*\{[^}]*?mavenCentral\(\))(?![^}]*jitpack\.io)/g, '$1\n        maven { url = uri("https://jitpack.io") }');
    if (!/allprojects\s*\{\s*repositories\s*\{[^}]*jitpack\.io/.test(n)) console.warn(`! could not add the JitPack repository to ${f}: add it by hand`); else if (n !== t) writeFileSync(f, n); }
  // Projects that declare repositories in settings.gradle get JitPack there too (optional, so no warning).
  for (const f of ['settings.gradle', 'settings.gradle.kts']) { try { const t = readFileSync(join(root, f), 'utf8'); if (!t.includes('jitpack.io') && /dependencyResolutionManagement\s*\{\s*repositories\s*\{/.test(t)) writeFileSync(join(root, f), t.replace(/dependencyResolutionManagement\s*\{\s*repositories\s*\{/, (x) => x + '\n        maven { url = uri("https://jitpack.io") }')); } catch { /* not there */ } }
  patch(join(root, 'app', 'build.gradle.kts'), 'usb-serial-for-android', /dependencies\s*\{/, 'dependencies {\n    implementation("com.github.mik3y:usb-serial-for-android:3.8.1")', 'implementation("com.github.mik3y:usb-serial-for-android:3.8.1")');
}
console.log(`Android native pieces written for ${id}${usb ? ' (with USB serial)' : ''}`);
