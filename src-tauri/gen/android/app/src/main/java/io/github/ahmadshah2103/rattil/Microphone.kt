package io.github.ahmadshah2103.rattil

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Hands the sound of the microphone to the page (`src/lib/sound.ts`) as it is.
 * What the web view records has often been made louder, evened out and cut by the phone, which is bad for judging how long and how a sound was
 * said. For the source that speech recognition uses, Android asks every phone to leave all of that off (Compatibility Definition, 5.4.2).
 */
class Microphone(private val activity: MainActivity) : WebViewCompat.WebMessageListener {
  /** The recording that is running. Only touched on the main thread. */
  private var running: Recording? = null

  /** The page finds this as `Microphone`. On an old web view it is missing, and the page records by itself. */
  fun offer(page: WebView) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) return
    WebViewCompat.addWebMessageListener(page, "Microphone", setOf("http://tauri.localhost", "https://tauri.localhost"), this)
  }

  /** "open" is answered with the samples in a second, or with why there is no sound: "denied" or "busy". Then the sound follows. */
  override fun onPostMessage(view: WebView, message: WebMessageCompat, sourceOrigin: Uri, isMainFrame: Boolean, replyProxy: JavaScriptReplyProxy) {
    if (!isMainFrame) return
    close()
    if (message.data != "open") return
    if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) open(replyProxy)
    else activity.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO)) { yes -> if (yes == true) open(replyProxy) else replyProxy.postMessage("denied") }
  }

  fun close() {
    running?.on = false
    running = null
  }

  private fun open(page: JavaScriptReplyProxy) {
    close()
    val input = recorder()
    if (input == null) page.postMessage("busy") else {
      page.postMessage("$RATE")
      running = Recording(input, page).also { it.start() }
    }
  }

  @SuppressLint("MissingPermission") // it was asked for just before
  private fun recorder(): AudioRecord? {
    val form = AudioFormat.Builder().setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build()
    // Room for a second: a busy phone may be late to fetch the sound, and nothing of it may be lost.
    val room = maxOf(AudioRecord.getMinBufferSize(RATE, form.channelMask, form.encoding), RATE * 2)
    val input = runCatching { AudioRecord.Builder().setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION).setAudioFormat(form).setBufferSizeInBytes(room).build() }.getOrNull() ?: return null
    runCatching { input.startRecording() }
    if (input.recordingState == AudioRecord.RECORDSTATE_RECORDING) return input
    input.release()
    return null
  }

  private inner class Recording(private val input: AudioRecord, private val page: JavaScriptReplyProxy) : Thread("microphone") {
    @Volatile var on = true

    override fun run() {
      val sound = ShortArray(PIECE)
      while (on) {
        val n = input.read(sound, 0, PIECE)
        if (n < 0) break // the page notices that nothing comes any more, and opens it again
        val bytes = ByteBuffer.allocate(n * 2).order(ByteOrder.LITTLE_ENDIAN).apply { asShortBuffer().put(sound, 0, n) }.array()
        activity.runOnUiThread { if (on) runCatching { page.postMessage(bytes) } }
      }
      runCatching { input.stop() }
      input.release()
    }
  }

  private companion object {
    /** Every phone records with this many samples in a second, or with 44,100, and converts well between the two. */
    const val RATE = 48000
    /** 40 ms. */
    const val PIECE = RATE / 25
  }
}
