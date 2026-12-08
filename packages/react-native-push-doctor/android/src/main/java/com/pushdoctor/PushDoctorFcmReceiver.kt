package com.pushdoctor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle

/**
 * OPT-IN (config plugin flag `fcmPriorityReceiver`): an extra receiver for
 * com.google.android.c2dm.intent.RECEIVE, the pattern
 * @react-native-firebase/messaging uses, so it coexists with expo-notifications,
 * RNFB and notify-kit without taking the MESSAGING_EVENT service slot.
 *
 * It only records priorities. The RemoteMessage(Bundle) constructor is not
 * in the public Firebase reference, so it is looked up reflectively and any
 * failure is ignored (fcm.priority.downgraded stays "unknown").
 * Unverified on Android 15/16 (study B): device test pending.
 */
class PushDoctorFcmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try {
      val extras = intent.extras ?: return
      val type = extras.getString("message_type")
      if (type != null && type != "gcm") return
      if (extras.getString("google.message_id") == null && extras.getString("message_id") == null) return
      if (!FirebaseHolder.present()) return
      val cls = Class.forName("com.google.firebase.messaging.RemoteMessage")
      val ctor = cls.getConstructor(Bundle::class.java)
      val msg = ctor.newInstance(extras)
      val priority = cls.getMethod("getPriority").invoke(msg) as Int
      val original = cls.getMethod("getOriginalPriority").invoke(msg) as Int
      val id = cls.getMethod("getMessageId").invoke(msg) as String?
      val sent = cls.getMethod("getSentTime").invoke(msg) as Long
      Store.recordPriority(context, id, priority, original, sent, "c2dm")
    } catch (_: Throwable) {
      // never interfere with message delivery
    }
  }
}
