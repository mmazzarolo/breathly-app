package app.breathly.session

// startForegroundService is a promise to promote even if Cancel won the race
// before Android dispatched onStartCommand. The running owner has already
// promoted itself. Never replace its notification with one for a stale intent.
internal inline fun acceptGuideStart(
  hasOwner: Boolean,
  requested: Boolean,
  promote: () -> Unit,
  stopIfLatest: () -> Boolean,
  removeNotification: () -> Unit
): Boolean {
  if (hasOwner) return false
  promote()
  if (requested) return true
  // Keep the service in the foreground for a newer start queued behind this one.
  if (stopIfLatest()) removeNotification()
  return false
}

// The final bell rings after the last breath. Once there is no exercise
// left to resume, an interruption must release the player and media controls.
internal fun pauseCompletesGuide(position: Int, bellStart: Int): Boolean =
  bellStart > 0 && position >= bellStart
