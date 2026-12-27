package io.github.ahmadshah2103.rattil

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.os.Build
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread
import org.json.JSONObject

/**
 * Brings the next version of the app from its releases on GitHub (`src/lib/apk.ts` asks for it). It is handed to Android piece by piece, and
 * Android only puts it in the place of this one when it is signed with the same key. So nothing else has to vouch for what was loaded.
 */
class Updates(private val activity: MainActivity, private val page: WebView) : BroadcastReceiver() {
  private val kept = activity.getSharedPreferences("updates", Context.MODE_PRIVATE)
  private val installer = activity.packageManager.packageInstaller
  /** What Android has been handed so far. */
  @Volatile private var session = 0

  init {
    ContextCompat.registerReceiver(activity, this, IntentFilter(ANSWER), ContextCompat.RECEIVER_NOT_EXPORTED)
  }
  fun close() = activity.unregisterReceiver(this)

  /** The page hears everything as the event "release". */
  private fun tell(what: String, vararg more: Pair<String, Any>) {
    val said = JSONObject(mapOf("is" to what, *more))
    activity.runOnUiThread { page.evaluateJavascript("dispatchEvent(new CustomEvent('release', { detail: $said }))", null) }
  }

  /** The kinds of processor this phone has, the best one first. */
  @JavascriptInterface
  fun kinds() = Build.SUPPORTED_ABIS.joinToString(",")

  /** While the project is private, GitHub wants a key that may read it. It stays in this app, and the page cannot read it either. */
  @JavascriptInterface
  fun key(key: String) = kept.edit().putString("key", key.trim()).apply()

  @JavascriptInterface
  fun hasKey() = !kept.getString("key", "").isNullOrEmpty()

  /** Asks for the newest release. */
  @JavascriptInterface
  fun look() {
    thread(name = "look") {
      runCatching {
        val from = open("/latest", "application/vnd.github+json")
        val code = from.responseCode
        tell("latest", "code" to code, "text" to if (code == 200) from.inputStream.bufferedReader().use { it.readText() } else "")
      }.onFailure { tell("latest", "code" to 0, "text" to "") }
    }
  }

  /** Loads one file of a release, by its number there. */
  @JavascriptInterface
  fun load(file: String) {
    thread(name = "load") {
      runCatching {
        drop()
        val from = open("/assets/${file.toLong()}", "application/octet-stream")
        if (from.responseCode != 200) throw IOException("GitHub said ${from.responseCode}")
        val all = from.contentLengthLong
        val about = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
          setAppPackageName(activity.packageName)
          if (all > 0) setSize(all)
          // From the second time on, Android 12 and newer need not ask again.
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        session = installer.createSession(about)
        installer.openSession(session).use { into ->
          into.openWrite("rattil.apk", 0, all).use { out ->
            val piece = ByteArray(1 shl 16)
            var have = 0L
            var said = 0L
            from.inputStream.use {
              while (true) {
                val n = it.read(piece)
                if (n < 0) break
                out.write(piece, 0, n)
                have += n
                if (all > 0 && have * 100 / all > said) {
                  said = have * 100 / all
                  tell("share", "share" to said / 100.0)
                }
              }
            }
            if (all > 0 && have != all) throw IOException("$have of $all bytes")
            into.fsync(out)
          }
        }
        tell("loaded")
      }.onFailure {
        drop()
        tell("failed", "code" to 0, "more" to (it.message ?: it.javaClass.simpleName))
      }
    }
  }

  /** Puts it in the place of this one. Android closes the app for that. */
  @JavascriptInterface
  fun install() = activity.runOnUiThread {
    runCatching {
      // Android writes its answer into this.
      val open = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
      val answer = PendingIntent.getBroadcast(activity, 0, Intent(ANSWER).setPackage(activity.packageName), PendingIntent.FLAG_UPDATE_CURRENT or open)
      installer.openSession(session).use { it.commit(answer.intentSender) }
    }.onFailure {
      drop()
      tell("failed", "code" to 0, "more" to (it.message ?: it.javaClass.simpleName))
    }
  }

  override fun onReceive(context: Context, answer: Intent) {
    when (val code = answer.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
      // It asks them first, and also whether this app may install something at all.
      PackageInstaller.STATUS_PENDING_USER_ACTION -> IntentCompat.getParcelableExtra(answer, Intent.EXTRA_INTENT, Intent::class.java)?.let { activity.startActivity(it) }
      PackageInstaller.STATUS_SUCCESS -> {}
      PackageInstaller.STATUS_FAILURE_ABORTED -> tell("stopped")
      else -> tell("failed", "code" to code, "more" to (answer.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: ""))
    }
  }

  private fun drop() {
    if (session != 0) runCatching { installer.abandonSession(session) }
    session = 0
  }

  /** GitHub sends its files from another place. That one gets no key: it is none of its business, and it would refuse. */
  private fun open(path: String, kind: String): HttpURLConnection {
    val home = URL(BuildConfig.RELEASES)
    var at = URL(BuildConfig.RELEASES + path)
    repeat(5) {
      val to = (at.openConnection() as HttpURLConnection).apply {
        connectTimeout = 20_000
        readTimeout = 40_000
        instanceFollowRedirects = false
        setRequestProperty("Accept", kind)
        setRequestProperty("User-Agent", "Rattil")
        if (at.host == home.host && hasKey()) setRequestProperty("Authorization", "Bearer ${kept.getString("key", "")}")
      }
      if (to.responseCode !in 300..399) return to
      val next = URL(at, to.getHeaderField("Location") ?: throw IOException("GitHub led nowhere"))
      to.disconnect()
      if (next.protocol != home.protocol) throw IOException("GitHub led to $next")
      at = next
    }
    throw IOException("GitHub led in circles")
  }

  private companion object {
    const val ANSWER = "io.github.ahmadshah2103.rattil.INSTALLED"
  }
}
