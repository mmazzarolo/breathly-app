package app.breathly.session

import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.media.*
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.*
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.concurrent.thread

// All mutations and MediaPlayer calls happen on main. The service owns playback
// even while React Native is suspended. Ignore commands from a previous mount.
private object Transport {
  var owner: GuideService? = null
  var id = ""
  var state = "stopped"
  var position = 0

  fun command(token: String, action: String) {
    if (token != id) return
    when (action) {
      "play" -> if (state == "paused") owner?.play()
      "pause" -> owner?.pause()
      "stop" -> owner?.end("stopped") ?: run { state = "stopped" }
    }
  }
}

class BreathlySessionModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BreathlySession")
    Constant("flowerView") { true }
    Constant("ribbonDrift") { true }
    View(BreathArtView::class) {
      Prop("palette") { view, colors: IntArray -> view.colors(colors) }
      Prop("pose") { view, pose: List<Double> -> view.pose(pose) }
      Prop("strandPath") { view, path: String -> view.strandPath = path }
      Prop("factors") { view, factors: List<Double> -> view.factors = factors }
      Prop("drift") { view, drift: RibbonDrift -> view.drift(drift) }
      OnViewDidUpdateProps { view -> view.invalidate() }
    }
    AsyncFunction("start") { id: String, voice: String, times: List<Int>, indices: List<Int> ->
      val context = requireNotNull(appContext.reactContext)
      Transport.owner?.end("stopped")
      Transport.id = id
      Transport.position = 0
      Transport.state = "preparing"
      val intent = Intent(context, GuideService::class.java).apply {
        putExtra("id", id)
        putExtra("voice", voice)
        putExtra("times", times.toIntArray())
        putExtra("indices", indices.toIntArray())
      }
      try {
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent)
        else context.startService(intent)
      } catch (e: Exception) { Transport.state = "failed" }
      Unit
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("control") { id: String, action: String ->
      Transport.command(id, action)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("snapshot") { id: String ->
      mapOf("state" to (if (Transport.id == id) Transport.state else "stopped"),
            "ms" to (Transport.owner?.position() ?: Transport.position))
    }.runOnQueue(Queues.MAIN)
  }
}

// See prepare-cues.sh. Sparse ranges are intentional time between instructions.
private fun render(context: Context, file: File, intent: Intent) {
  val times = requireNotNull(intent.getIntArrayExtra("times"))
  val indices = requireNotNull(intent.getIntArrayExtra("indices"))
  require(times.size == indices.size && times.size >= 2 && indices.last() == 4 && times.last() in 3000..3900000)
  val names = when (val voice = intent.getStringExtra("voice")) {
    "bell" -> listOf("cuebell1", "holdbell", "cuebell2", "holdbell")
    "laura", "paul", "maya", "theo" -> listOf("inhale", "hold", "exhale", "hold").map { voice + it }
    else -> error("Invalid guide")
  }
  val cues = (names + "endingbell1").map { name ->
    context.assets.open("$name.pcm").use { it.readBytes() }
  }
  val size = times.last() * 32 + cues.last().size
  val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
    put("RIFF".toByteArray()); putInt(size + 36); put("WAVEfmt ".toByteArray())
    putInt(16); putShort(1); putShort(1); putInt(16000); putInt(32000)
    putShort(2); putShort(16); put("data".toByteArray()); putInt(size)
  }
  RandomAccessFile(file, "rw").use { out ->
    out.write(header.array())
    times.forEachIndexed { index, ms ->
      require(ms in 0..times.last() && 44L + ms * 32 >= out.filePointer)
      out.seek(44L + ms * 32)
      out.write(cues[indices[index]])
    }
  }
}

@Suppress("DEPRECATION")
class GuideService : Service() {
  private val main = Handler(Looper.getMainLooper())
  private val audio by lazy { requireNotNull(getSystemService(AudioManager::class.java)) }
  private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
  private var focus: AudioFocusRequest? = null
  private val focusListener = AudioManager.OnAudioFocusChangeListener { change ->
    if (change < 0) pause()
  }
  private var player: MediaPlayer? = null
  private var session: MediaSession? = null
  private var track: File? = null
  private var bellStart = 0
  private var registered = false
  private val noisy = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) { pause() }
  }
  private val expire = Runnable { if (Transport.owner === this && Transport.state == "paused") end("stopped") }
  private val channel = "guided_playback"

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val id = intent?.getStringExtra("id") ?: ""
    val requested = intent != null && id == Transport.id && Transport.state == "preparing"
    val accepted = try {
      acceptGuideStart(
        hasOwner = Transport.owner != null,
        requested = requested,
        promote = ::promote,
        stopIfLatest = { stopSelfResult(startId) },
        removeNotification = { stopForeground(STOP_FOREGROUND_REMOVE) }
      )
    } catch (e: Exception) {
      if (requested) Transport.state = "failed"
      stopSelfResult(startId)
      return START_NOT_STICKY
    }
    if (!accepted || intent == null) return START_NOT_STICKY
    Transport.owner = this
    try {
      bellStart = requireNotNull(intent.getIntArrayExtra("times")).last()
      val media = MediaSession(this, "Breathly")
      session = media
      media.setCallback(object : MediaSession.Callback() {
        override fun onPlay() = Transport.command(id, "play")
        override fun onPause() = Transport.command(id, "pause")
        override fun onStop() = Transport.command(id, "stop")
      }, main)
      media.isActive = true
      val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
      if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, RECEIVER_NOT_EXPORTED)
      else registerReceiver(noisy, filter)
      registered = true
      val dir = File(cacheDir, "breathly-guides").apply { mkdirs() }
      dir.listFiles()?.forEach { it.delete() }
      val f = File.createTempFile("session-", ".wav", dir)
      track = f
      thread(name = "BreathlyRender") {
        val result = runCatching { render(applicationContext, f, intent) }
        main.post {
          if (track != f || Transport.id != id || Transport.owner !== this) f.delete()
          else if (result.isFailure) end("failed")
          else prepare(f)
        }
      }
    } catch (e: Exception) { end("failed") }
    return START_NOT_STICKY
  }

  private fun promote() {
    if (Build.VERSION.SDK_INT >= 26) {
      requireNotNull(getSystemService(NotificationManager::class.java)).createNotificationChannel(
        NotificationChannel(channel, "Breathing sessions", NotificationManager.IMPORTANCE_LOW))
    }
    // MediaSession construction and track preparation can fail or take time.
    // Publish controls on the same notification as soon as playback starts.
    val n = notificationBuilder().setContentTitle("Preparing breathing session").setOngoing(true).build()
    if (Build.VERSION.SDK_INT >= 29) startForeground(33, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    else startForeground(33, n)
  }

  private fun baseIntent(action: String): PendingIntent {
    // PendingIntent identity ignores extras. A late tap from an old session
    // must keep its old token even if the next session has the same actions.
    val intent = Intent(this, GuideAction::class.java).setAction(action)
      .setData(Uri.fromParts("breathly-guide", Transport.id, null)).putExtra("id", Transport.id)
    return PendingIntent.getBroadcast(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }
  private fun notificationBuilder(): Notification.Builder {
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
    return builder.setSmallIcon(android.R.drawable.ic_media_play).setOnlyAlertOnce(true)
  }
  private fun notification(media: MediaSession): Notification {
    val builder = notificationBuilder()
    val playing = Transport.state == "playing"
    val toggle = if (playing) "pause" else "play"
    val icon = if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      builder.setContentIntent(PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE))
    }
    return builder.setContentTitle("Breathing session").setContentText("Breathly")
      .addAction(icon, if (playing) "Pause" else "Play", baseIntent(toggle))
      .addAction(android.R.drawable.ic_menu_close_clear_cancel, "End", baseIntent("stop"))
      .setStyle(Notification.MediaStyle().setMediaSession(media.sessionToken).setShowActionsInCompactView(0, 1))
      .setOngoing(playing).build()
  }

  private fun prepare(f: File) {
    try {
      val p = MediaPlayer()
      player = p
      p.setAudioAttributes(attributes)
      p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK)
      p.setDataSource(f.absolutePath)
      p.setOnErrorListener { source, _, _ -> if (source === player) end("failed"); true }
      p.setOnCompletionListener { source -> if (source === player) end("completed") }
      p.setOnPreparedListener { source ->
        if (source === player) {
          session?.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, "Breathing session")
            .putLong(MediaMetadata.METADATA_KEY_DURATION, source.duration.toLong()).build())
          play()
        }
      }
      p.prepareAsync()
    } catch (e: Exception) { end("failed") }
  }

  fun position(): Int = if (Transport.state in listOf("playing", "paused"))
    player?.currentPosition ?: Transport.position else Transport.position

  private fun update(state: String) {
    Transport.state = state
    val playing = state == "playing"
    val code = if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
    session?.let { media ->
      media.setPlaybackState(PlaybackState.Builder().setState(code, position().toLong(), if (playing) 1f else 0f)
        .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_STOP or PlaybackState.ACTION_PLAY_PAUSE).build())
      requireNotNull(getSystemService(NotificationManager::class.java)).notify(33, notification(media))
    }
  }
  fun play() {
    val p = player ?: return
    try {
      val result = if (Build.VERSION.SDK_INT >= 26) {
        val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
          .setAudioAttributes(attributes).setWillPauseWhenDucked(true).setOnAudioFocusChangeListener(focusListener, main).build()
        focus = request
        audio.requestAudioFocus(request)
      } else audio.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
      if (result != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { end("failed"); return }
      main.removeCallbacks(expire)
      p.start()
      update("playing")
    } catch (e: Exception) { end("failed") }
  }
  private fun abandon() {
    if (Build.VERSION.SDK_INT >= 26) focus?.let { audio.abandonAudioFocusRequest(it) }
    else audio.abandonAudioFocus(focusListener)
    focus = null
  }
  fun pause() {
    if (Transport.owner !== this) return
    // Headphones can be unplugged while the track is still being rendered.
    if (Transport.state == "preparing") return end("stopped")
    if (Transport.state != "playing") return
    try {
      player?.pause()
      if (pauseCompletesGuide(position(), bellStart)) return end("completed")
      update("paused")
      abandon()
      main.postDelayed(expire, 600000)
    } catch (e: Exception) { end("failed") }
  }
  fun end(state: String) {
    if (Transport.owner !== this) return
    main.removeCallbacks(expire)
    // The player can be in its Error state when an asynchronous callback fails.
    Transport.position = try {
      if (state == "completed") player?.duration ?: bellStart else position()
    } catch (_: IllegalStateException) { Transport.position }
    Transport.state = state
    Transport.owner = null
    if (registered) unregisterReceiver(noisy)
    registered = false
    abandon()
    player?.release()
    player = null
    session?.release()
    session = null
    track?.delete()
    track = null
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }
  override fun onTaskRemoved(rootIntent: Intent?) { end("stopped") }
  override fun onDestroy() { end("stopped"); super.onDestroy() }
}

class GuideAction : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    Transport.command(intent.getStringExtra("id") ?: return, intent.action ?: return)
  }
}
