package com.pushdoctor

import android.content.Context
import com.google.firebase.messaging.RemoteMessage

/**
 * Public Kotlin/Java API for apps that own their FirebaseMessagingService:
 *
 *   override fun onMessageReceived(message: RemoteMessage) {
 *     PushDoctorFcm.record(this, message)
 *     ...
 *   }
 *
 * Records getOriginalPriority() vs getPriority() into the ring buffer so
 * diagnose() can report fcm.priority.downgraded.
 * https://firebase.google.com/docs/reference/android/com/google/firebase/messaging/RemoteMessage#getOriginalPriority()
 */
object PushDoctorFcm {
  @JvmStatic
  @JvmOverloads
  fun record(context: Context, message: RemoteMessage, hook: String = "service") {
    Store.recordPriority(
      context,
      message.messageId,
      message.priority,
      message.originalPriority,
      message.sentTime,
      hook,
    )
  }
}
