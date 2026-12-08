package com.pushdoctor

import java.io.BufferedReader
import java.io.InputStreamReader

/**
 * Reads system properties via the public `getprop` binary (one process for
 * all keys). No hidden-API reflection on android.os.SystemProperties.
 * Output lines look like: [ro.miui.ui.version.name]: [V14]
 */
internal object SystemProps {
  private val LINE = Regex("""^\[(.+?)]: \[(.*)]$""")

  fun read(keys: Collection<String>): Map<String, String> {
    if (keys.isEmpty()) return emptyMap()
    val wanted = keys.toHashSet()
    val out = HashMap<String, String>()
    var process: Process? = null
    try {
      process = ProcessBuilder("/system/bin/getprop").redirectErrorStream(true).start()
      BufferedReader(InputStreamReader(process.inputStream)).use { reader ->
        var line = reader.readLine()
        while (line != null) {
          val m = LINE.find(line)
          if (m != null) {
            val k = m.groupValues[1]
            if (k in wanted) out[k] = m.groupValues[2]
          }
          line = reader.readLine()
        }
      }
      process.waitFor()
    } catch (_: Throwable) {
      // fall through: return what we have
    } finally {
      process?.destroy()
    }
    return out
  }
}
