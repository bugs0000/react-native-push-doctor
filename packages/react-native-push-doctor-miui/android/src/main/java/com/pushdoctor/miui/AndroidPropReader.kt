package com.pushdoctor.miui

import com.pushdoctor.miui.core.PropReader
import java.util.concurrent.TimeUnit

/**
 * Reads system properties.
 * 1. android.os.SystemProperties.get(String): @hide + @UnsupportedAppUsage (non-SDK "unsupported"
 *    list, reachable by reflection). https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/java/android/os/SystemProperties.java
 * 2. Fallback: `getprop <key>` (toybox), used by DeviceCompat as well.
 * Never throws; unreadable -> null.
 */
internal class AndroidPropReader : PropReader {
  // Lazy: resolved on the first get(), which RomDetector only calls on Xiaomi hardware.
  private val getter: java.lang.reflect.Method? by lazy {
    try {
      Class.forName("android.os.SystemProperties").getMethod("get", String::class.java)
    } catch (_: Throwable) {
      null
    }
  }

  private val cache = HashMap<String, String?>()

  @Synchronized
  override fun get(key: String): String? {
    if (cache.containsKey(key)) return cache[key]
    val v = viaReflection(key) ?: viaGetprop(key)
    cache[key] = v
    return v
  }

  private fun viaReflection(key: String): String? =
    try {
      (getter?.invoke(null, key) as? String)?.takeIf { it.isNotBlank() }
    } catch (_: Throwable) {
      null
    }

  private fun viaGetprop(key: String): String? {
    if (!key.matches(Regex("^[A-Za-z0-9._-]+$"))) return null
    var p: Process? = null
    return try {
      p = ProcessBuilder("getprop", key).redirectErrorStream(true).start()
      if (!p.waitFor(500, TimeUnit.MILLISECONDS)) return null
      p.inputStream.bufferedReader().use { it.readText() }.trim().takeIf { it.isNotEmpty() }
    } catch (_: Throwable) {
      null
    } finally {
      try {
        p?.destroy()
      } catch (_: Throwable) {
      }
    }
  }
}
