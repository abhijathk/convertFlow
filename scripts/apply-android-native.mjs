// Writes the section app's native Android pieces into the generated project (src-tauri/gen is not committed):
//   - MainActivity with an `AndroidBars` bridge the web UI calls: system-bar icon colour, real safe-area insets,
//     the native share sheet and haptic feedback.
//   - AndroidManifest without the INTERNET permission, unless the app has tools that fetch live data (ONLINE_FLAVORS).
//   - shareFile: saves or sends files the app makes (invoices, feeds) through the share sheet.
//   - keepScreenOn: holds the screen on while a tool streams live data.
//   - USB serial (USB_FLAVORS, hardwareFlow): reads a USB serial adapter through Android's USB host API with the
//     usb-serial-for-android library and streams the bytes to the bus simulator (src/lib/android-serial.ts).
//   - Clipboard clearing (CLIP_FLAVORS, securityFlow): copySecret copies a secret marked sensitive (Android 13+ hides
//     it in the clipboard preview) and a WorkManager job clears the clipboard after the set time, also while the app
//     is in the background, where the web view's timers pause (src/lib/android-native.ts).
//   - Lab timer alarms (TIMER_FLAVORS, chemistryFlow): timerSchedule shows a countdown notification and sets an alarm
//     that posts "finished" with a sound at the end time, even with the app in the background or the screen off.
// usage: node scripts/apply-android-native.mjs units
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const flavor = process.argv[2];
if (!flavor) { console.error('usage: apply-android-native.mjs <flavor>'); process.exit(1); }
const id = JSON.parse(readFileSync(join('src-tauri', `tauri.${flavor}.conf.json`), 'utf8')).identifier;
const main = join('src-tauri', 'gen', 'android', 'app', 'src', 'main');
const USB_FLAVORS = new Set(['hardware']);
const usb = USB_FLAVORS.has(flavor);
const CLIP_FLAVORS = new Set(['security']), TIMER_FLAVORS = new Set(['chemistry']);
const clip = CLIP_FLAVORS.has(flavor), timers = TIMER_FLAVORS.has(flavor);
const pkgDir = join(main, 'java', ...id.split('.'));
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
const clipBridge = clip ? `
    // Copies a secret marked sensitive, then has WorkManager clear the clipboard after the set time (0 = keep it).
    @JavascriptInterface
    fun copySecret(text: String, clearAfterSeconds: Int) {
      runOnUiThread {
        val cm = getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
        val data = android.content.ClipData.newPlainText("${flavor}Flow", text)
        val key = if (android.os.Build.VERSION.SDK_INT >= 33) android.content.ClipDescription.EXTRA_IS_SENSITIVE else "android.content.extra.IS_SENSITIVE"
        data.description.extras = android.os.PersistableBundle().apply { putBoolean(key, true) }
        cm.setPrimaryClip(data)
        val wm = androidx.work.WorkManager.getInstance(applicationContext)
        if (clearAfterSeconds > 0) {
          val job = androidx.work.OneTimeWorkRequestBuilder<ClipClearWorker>().setInitialDelay(clearAfterSeconds.toLong(), java.util.concurrent.TimeUnit.SECONDS).build()
          wm.enqueueUniqueWork("clear-clipboard", androidx.work.ExistingWorkPolicy.REPLACE, job)
        } else wm.cancelUniqueWork("clear-clipboard")
      }
    }
` : '';
const timerBridge = timers ? `
    // Lab timers: a countdown notification now, and an alarm that posts "finished" at the end time.
    @JavascriptInterface
    fun timerSchedule(id: Int, endEpochMs: Double, title: String, sound: Boolean) {
      runOnUiThread {
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
          requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 7)
        TimerAlarms.schedule(this@MainActivity, id, endEpochMs.toLong(), title, sound)
      }
    }

    @JavascriptInterface
    fun timerCancel(id: Int) { runOnUiThread { TimerAlarms.cancel(this@MainActivity, id) } }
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

${timers ? `  override fun onResume() { super.onResume(); TimerAlarms.foreground = true }
  override fun onPause() { TimerAlarms.foreground = false; super.onPause() }

` : ''}  override fun onWebViewCreate(webView: WebView) {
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
${usbBridge}${clipBridge}${timerBridge}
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
  patch(join(root, 'build.gradle.kts'), 'jitpack.io', /mavenCentral\(\)/, 'mavenCentral()\n        maven { url = uri("https://jitpack.io") }', 'the JitPack repository (maven { url = uri("https://jitpack.io") })');
  // Projects that declare repositories in settings.gradle get JitPack there too (optional, so no warning).
  for (const f of ['settings.gradle', 'settings.gradle.kts']) { try { const t = readFileSync(join(root, f), 'utf8'); if (!t.includes('jitpack.io') && /dependencyResolutionManagement\s*\{\s*repositories\s*\{/.test(t)) writeFileSync(join(root, f), t.replace(/dependencyResolutionManagement\s*\{\s*repositories\s*\{/, (x) => x + '\n        maven { url = uri("https://jitpack.io") }')); } catch { /* not there */ } }
  patch(join(root, 'app', 'build.gradle.kts'), 'usb-serial-for-android', /dependencies\s*\{/, 'dependencies {\n    implementation("com.github.mik3y:usb-serial-for-android:3.8.1")', 'implementation("com.github.mik3y:usb-serial-for-android:3.8.1")');
}
// Gradle and manifest patches shared by the native pieces below.
const root = join('src-tauri', 'gen', 'android');
const patchFile = (file, test, from, to, what) => {
  let t; try { t = readFileSync(file, 'utf8'); } catch { console.warn(`! ${file} not found: add ${what} by hand`); return; }
  if (t.includes(test)) return;
  const n = t.replace(from, to);
  if (n === t) console.warn(`! could not add ${what} to ${file}: add it by hand`); else writeFileSync(file, n);
};
const manifestAdd = (test, before, xml) => { let m = readFileSync(mf, 'utf8'); if (!m.includes(test)) { m = before === 'application-end' ? m.replace(/(\s*)<\/application>/, `$1    ${xml}$1</application>`) : m.replace(/(\s*)<application/, `$1${xml}$1<application`); writeFileSync(mf, m); } };

if (clip) {
  writeFileSync(join(pkgDir, 'ClipClearWorker.kt'), `package ${id}

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

// Clears the clipboard once the time set in Settings has passed, on the main thread where ClipboardManager lives.
class ClipClearWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    val done = CountDownLatch(1)
    Handler(Looper.getMainLooper()).post {
      try {
        val cm = applicationContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        if (android.os.Build.VERSION.SDK_INT >= 28) cm.clearPrimaryClip() else cm.setPrimaryClip(ClipData.newPlainText("", ""))
      } catch (_: Exception) {}
      done.countDown()
    }
    done.await(5, TimeUnit.SECONDS)
    return Result.success()
  }
}
`);
  patchFile(join(root, 'app', 'build.gradle.kts'), 'androidx.work:work-runtime', /dependencies\s*\{/, 'dependencies {\n    implementation("androidx.work:work-runtime-ktx:2.9.1")', 'implementation("androidx.work:work-runtime-ktx:2.9.1")');
}

if (timers) {
  writeFileSync(join(pkgDir, 'TimerAlarms.kt'), `package ${id}

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

// Lab timers that ring on time with the app in the background: a countdown notification while a timer runs, and an
// alarm that replaces it with "finished" (with a sound) at the end time. Without the exact-alarm permission
// (off by default on Android 14 and later) Android may deliver the alarm a little late while the phone is idle.
object TimerAlarms {
  @Volatile var foreground = false
  private const val RUNNING = "lab_timer_running"
  private const val DONE = "lab_timer_done"

  private fun channels(c: Context) {
    if (Build.VERSION.SDK_INT < 26) return
    val nm = c.getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(NotificationChannel(RUNNING, "Running timers", NotificationManager.IMPORTANCE_LOW))
    nm.createNotificationChannel(NotificationChannel(DONE, "Finished timers", NotificationManager.IMPORTANCE_HIGH))
  }

  private fun alarmIntent(c: Context, id: Int, title: String, sound: Boolean): PendingIntent {
    val i = Intent(c, TimerAlarmReceiver::class.java).putExtra("id", id).putExtra("title", title).putExtra("sound", sound)
    return PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun openApp(c: Context, id: Int): PendingIntent? {
    val launch = c.packageManager.getLaunchIntentForPackage(c.packageName) ?: return null
    return PendingIntent.getActivity(c, 10000 + id, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun schedule(c: Context, id: Int, endMs: Long, title: String, sound: Boolean) {
    channels(c)
    val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = alarmIntent(c, id, title, sound)
    val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
    if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endMs, pi) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endMs, pi)
    val n = NotificationCompat.Builder(c, RUNNING).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title).setContentText("Timer running")
      .setWhen(endMs).setUsesChronometer(true).setChronometerCountDown(true).setShowWhen(true).setOngoing(true).setSilent(true).setContentIntent(openApp(c, id)).build()
    try { NotificationManagerCompat.from(c).notify(id, n) } catch (_: SecurityException) {}
  }

  fun cancel(c: Context, id: Int) {
    (c.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(alarmIntent(c, id, "", false))
    NotificationManagerCompat.from(c).cancel(id)
  }

  fun finished(c: Context, id: Int, title: String, sound: Boolean) {
    channels(c)
    val n = NotificationCompat.Builder(c, DONE).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title + " finished").setContentText("Your lab timer is done")
      .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(openApp(c, id))
      // the page already plays its own tone while it is on screen
      .setSilent(!sound || foreground).build()
    try { NotificationManagerCompat.from(c).notify(id, n) } catch (_: SecurityException) {}
  }
}

class TimerAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    TimerAlarms.finished(c, i.getIntExtra("id", 0), i.getStringExtra("title") ?: "Timer", i.getBooleanExtra("sound", true))
  }
}
`);
  manifestAdd('POST_NOTIFICATIONS', 'top', '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />');
  manifestAdd('SCHEDULE_EXACT_ALARM', 'top', '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />');
  manifestAdd('TimerAlarmReceiver', 'application-end', '<receiver android:name=".TimerAlarmReceiver" android:exported="false" />');
}
console.log(`Android native pieces written for ${id}${usb ? ' (with USB serial)' : ''}${clip ? ' (with clipboard clearing)' : ''}${timers ? ' (with lab timer alarms)' : ''}`);
