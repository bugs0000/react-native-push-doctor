package com.pushdoctor

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * App-private storage: tiny key/value cache (dataset refresh, attestations),
 * the FCM priority ring buffer and the boot-count record.
 */
internal object Store {
  private const val PREFS = "com.pushdoctor.store"
  private const val KEY_PRIORITY = "fcm.priority.history"
  private const val KEY_BOOT_SEEN = "boot.lastBootCountSeen"
  const val RING_SIZE = 50

  private fun prefs(ctx: Context): SharedPreferences =
    ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun read(ctx: Context, key: String): String? = prefs(ctx).getString("cache.$key", null)

  fun write(ctx: Context, key: String, value: String) {
    prefs(ctx).edit().putString("cache.$key", value).apply()
  }

  @Synchronized
  fun recordPriority(
    ctx: Context,
    messageId: String?,
    priority: Int,
    originalPriority: Int,
    sentTime: Long,
    hook: String,
  ) {
    val p = prefs(ctx)
    val arr = try {
      JSONArray(p.getString(KEY_PRIORITY, "[]"))
    } catch (_: Throwable) {
      JSONArray()
    }
    // De-duplicate: the receiver and an adapter can both see one message.
    if (messageId != null) {
      for (i in 0 until arr.length()) {
        if (arr.optJSONObject(i)?.optString("messageId") == messageId) return
      }
    }
    arr.put(
      JSONObject()
        .put("messageId", messageId ?: JSONObject.NULL)
        .put("priority", priority)
        .put("originalPriority", originalPriority)
        .put("sentTime", sentTime)
        .put("receivedAt", System.currentTimeMillis())
        .put("hook", hook)
    )
    val trimmed = JSONArray()
    val start = maxOf(0, arr.length() - RING_SIZE)
    for (i in start until arr.length()) trimmed.put(arr.get(i))
    p.edit().putString(KEY_PRIORITY, trimmed.toString()).apply()
  }

  fun priorityHistory(ctx: Context): List<Map<String, Any?>> {
    val arr = try {
      JSONArray(prefs(ctx).getString(KEY_PRIORITY, "[]"))
    } catch (_: Throwable) {
      JSONArray()
    }
    return (0 until arr.length()).mapNotNull { i ->
      val o = arr.optJSONObject(i) ?: return@mapNotNull null
      mapOf(
        "messageId" to (if (o.isNull("messageId")) null else o.optString("messageId")),
        "priority" to o.optInt("priority"),
        "originalPriority" to o.optInt("originalPriority"),
        "sentTime" to o.optLong("sentTime"),
        "receivedAt" to o.optLong("receivedAt"),
        "hook" to o.optString("hook"),
      )
    }
  }

  fun clearPriority(ctx: Context) {
    prefs(ctx).edit().remove(KEY_PRIORITY).apply()
  }

  fun setPermissionAsked(ctx: Context, permission: String) {
    prefs(ctx).edit().putBoolean("asked.$permission", true).apply()
  }

  fun permissionAsked(ctx: Context, permission: String): Boolean =
    prefs(ctx).getBoolean("asked.$permission", false)

  fun setBootSeen(ctx: Context, bootCount: Int) {
    prefs(ctx).edit().putInt(KEY_BOOT_SEEN, bootCount).apply()
  }

  fun bootSeen(ctx: Context): Int? =
    if (prefs(ctx).contains(KEY_BOOT_SEEN)) prefs(ctx).getInt(KEY_BOOT_SEEN, -1) else null
}
