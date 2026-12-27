package io.github.ahmadshah2103.rattil

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Rect
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.location.LocationManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.File

class MainActivity : TauriActivity() {
  /** What the system covers at the top, right, bottom and left, in pixels of the page, and the height of the keyboard. */
  @Volatile private var covered = "0,0,0,0,0"
  private val microphone = Microphone(this)
  private var updates: Updates? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  /** Out of sight, nothing is recorded. The page opens the microphone again when it is back. */
  override fun onStop() {
    microphone.close()
    super.onStop()
  }

  override fun onDestroy() {
    updates?.close()
    super.onDestroy()
  }

  /** The page reaches behind the bars of the system. It asks how much they cover, and hears about it when that changes. */
  override fun onWebViewCreate(webView: WebView) {
    webView.setBackgroundColor(Color.TRANSPARENT) // until the page is there, the ground of the window shows
    webView.settings.textZoom = 100 // the page fits whole lines to the width, and has its own setting for their size
    webView.addJavascriptInterface(Phone(webView), "Phone")
    updates?.close()
    updates = Updates(this, webView).also { webView.addJavascriptInterface(it, "Updates") }
    microphone.offer(webView)
    ViewCompat.setOnApplyWindowInsetsListener(webView) { view, all ->
      // Also while its bars are hidden, so that the page stays where it is when they come and go.
      val bars = all.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val keys = all.getInsets(WindowInsetsCompat.Type.ime())
      val dot = resources.displayMetrics.density
      // The keyboard makes the page shorter, so that the field that is written in stays in view.
      (view.layoutParams as? ViewGroup.MarginLayoutParams)?.let {
        if (it.bottomMargin != keys.bottom) {
          it.bottomMargin = keys.bottom
          view.layoutParams = it
        }
      }
      covered = listOf(bars.top, bars.right, if (keys.bottom > 0) 0 else bars.bottom, bars.left, keys.bottom).joinToString(",") { (it / dot).toString() }
      webView.evaluateJavascript("dispatchEvent(new Event('covered'))", null)
      WindowInsetsCompat.CONSUMED
    }
  }

  /** What the page (`src/lib/native.ts`) may ask of the phone. */
  inner class Phone(private val page: WebView) {
    @JavascriptInterface
    fun covered() = covered

    /** The clock and the battery are drawn dark on a light page, and light on a dark one. */
    @JavascriptInterface
    fun theme(dark: Boolean) = runOnUiThread {
      val bars = WindowCompat.getInsetsController(window, page)
      bars.isAppearanceLightStatusBars = !dark
      bars.isAppearanceLightNavigationBars = !dark
    }

    /** A page of the mushaf has the whole screen. A swipe from the edge shows the bars for a moment. */
    @JavascriptInterface
    fun immersed(on: Boolean) = runOnUiThread {
      val bars = WindowCompat.getInsetsController(window, page)
      bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      if (on) bars.hide(WindowInsetsCompat.Type.systemBars()) else bars.show(WindowInsetsCompat.Type.systemBars())
      // Then a swipe from the side turns the page, and does not mean “Back”.
      val far = maxOf(page.width, page.height)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) page.systemGestureExclusionRects = if (on) listOf(Rect(0, 0, far, far)) else emptyList()
    }

    /** The screen stays on while somebody recites or listens. */
    @JavascriptInterface
    fun awake(on: Boolean) = runOnUiThread { page.keepScreenOn = on }

    /** Whether the app may use the microphone. */
    @JavascriptInterface
    fun hears() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    /** Opens the page of the system that says what this app may do. When the phone tells no app where it is, that is what has to change. */
    @JavascriptInterface
    fun settings(what: String) = runOnUiThread {
      val app = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
      val off = what == "location" && !LocationManagerCompat.isLocationEnabled(getSystemService(Context.LOCATION_SERVICE) as LocationManager)
      // A phone need not have every one of these pages.
      runCatching { startActivity(if (off) Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS) else app) }.onFailure { runCatching { startActivity(Intent(Settings.ACTION_SETTINGS)) } }
    }

    /**
     * Asks whether the app may know about where the phone is. The page hears the answer as the event "place".
     * The web view could ask by itself. But the question hides the page for a moment, and a page that comes back asks again: after a "no", without end.
     */
    @JavascriptInterface
    fun place() = runOnUiThread {
      requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION)) { yes ->
        page.evaluateJavascript("dispatchEvent(new CustomEvent('place', { detail: ${yes == true} }))", null)
      }
    }

    /** Puts a file into the downloads. Before Android 10 that takes a permission, so there it goes into the folder of the app. */
    @JavascriptInterface
    fun save(name: String, type: String, data: String): String {
      val bytes = Base64.decode(data, Base64.DEFAULT)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        val file = File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name)
        file.writeBytes(bytes)
        return file.path
      }
      val about = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, name)
        put(MediaStore.Downloads.MIME_TYPE, type)
      }
      val file = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, about) ?: return ""
      contentResolver.openOutputStream(file)?.use { it.write(bytes) } ?: return ""
      return name
    }
  }
}
