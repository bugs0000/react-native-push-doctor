package com.pushdoctor

import android.content.Context
import com.google.firebase.messaging.FirebaseMessaging
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Every Firebase reference lives here. firebase-messaging is compileOnly:
 * this class is touched ONLY after [present] returned true.
 */
internal object FirebaseHolder {
  fun present(): Boolean = try {
    Class.forName("com.google.firebase.messaging.FirebaseMessaging")
    true
  } catch (_: Throwable) {
    false
  }

  /**
   * Token presence only (never the token itself).
   * https://firebase.google.com/docs/reference/android/com/google/firebase/messaging/FirebaseMessaging#getToken()
   * (deprecated in favour of register(); still the API most apps use.)
   */
  fun tokenState(@Suppress("UNUSED_PARAMETER") ctx: Context, timeoutMs: Long): Map<String, Any?> {
    val latch = CountDownLatch(1)
    var has: Boolean? = null
    var err: String? = null
    try {
      val fm = FirebaseMessaging.getInstance()
      // Never force a registration the app deliberately postponed (consent):
      // with auto-init off, getToken() would create one, so report unknown.
      // https://firebase.google.com/docs/reference/android/com/google/firebase/messaging/FirebaseMessaging#isAutoInitEnabled()
      if (!fm.isAutoInitEnabled) {
        return mapOf("present" to true, "hasToken" to null, "tokenError" to "auto-init-disabled")
      }
      fm.token.addOnCompleteListener { task ->
        if (task.isSuccessful) {
          has = !task.result.isNullOrEmpty()
        } else {
          err = task.exception?.let { "${it.javaClass.simpleName}: ${it.message}" } ?: "failed"
        }
        latch.countDown()
      }
      if (!latch.await(timeoutMs, TimeUnit.MILLISECONDS)) err = "timeout"
    } catch (t: Throwable) {
      err = "${t.javaClass.simpleName}: ${t.message}"
    }
    return mapOf("present" to true, "hasToken" to has, "tokenError" to err)
  }
}
