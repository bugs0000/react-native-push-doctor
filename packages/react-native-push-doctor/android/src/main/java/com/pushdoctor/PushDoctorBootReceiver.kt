package com.pushdoctor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Settings

/**
 * OPT-IN (config plugin flag `bootReceiver`): records Settings.Global.BOOT_COUNT
 * when BOOT_COMPLETED arrives. If the count later moves on without this
 * receiver running, OEM autostart is probably off (heuristic,
 * android.boot.autostart-blocked).
 * https://developer.android.com/reference/android/provider/Settings.Global#BOOT_COUNT
 */
class PushDoctorBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED &&
      intent.action != "android.intent.action.LOCKED_BOOT_COMPLETED"
    ) {
      return
    }
    try {
      val count = Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT)
      Store.setBootSeen(context, count)
    } catch (_: Throwable) {
    }
  }
}
