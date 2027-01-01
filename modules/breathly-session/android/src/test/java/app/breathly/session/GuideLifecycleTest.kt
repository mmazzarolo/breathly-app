package app.breathly.session

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GuideLifecycleTest {
  private val events = mutableListOf<String>()

  private fun deliver(requested: Boolean, hasOwner: Boolean = false, last: Boolean = true) =
    acceptGuideStart(
      hasOwner = hasOwner,
      requested = requested,
      promote = { events += "promote" },
      stopIfLatest = { events += "stopIfLatest"; last },
      removeNotification = { events += "remove" }
    )

  @Test fun cancelBeforeAndroidDeliversTheStartStillHonorsForegroundContract() {
    assertFalse(deliver(requested = false))
    assertEquals(listOf("promote", "stopIfLatest", "remove"), events)
  }

  @Test fun cancelThenImmediateRetryKeepsTheNewerStartInTheForeground() {
    assertFalse(deliver(requested = false, last = false))
    assertTrue(deliver(requested = true))
    assertEquals(listOf("promote", "stopIfLatest", "promote"), events)
  }

  @Test fun staleDeliveryCannotReplaceAnActivePlayersNotification() {
    assertFalse(deliver(requested = false, hasOwner = true))
    assertTrue(events.isEmpty())
  }

  @Test fun pauseIsResumableOnlyWhileBreathsRemain() {
    // Two Square cycles after a three second countdown, then the bell decay.
    assertFalse(pauseCompletesGuide(position = 34999, bellStart = 35000))
    assertTrue(pauseCompletesGuide(position = 35000, bellStart = 35000))
    assertTrue(pauseCompletesGuide(position = 35200, bellStart = 35000))
  }
}
