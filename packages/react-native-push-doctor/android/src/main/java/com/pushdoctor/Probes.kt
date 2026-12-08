package com.pushdoctor

/**
 * Probe value helpers: every snapshot field is the raw value, or
 * {"__unsupported": reason} / {"__error": message}. TypeScript turns these
 * into status "unknown" / "not_applicable", never a fake boolean.
 */
internal object Probes {
  fun unsupported(reason: String): Map<String, Any?> = mapOf("__unsupported" to reason)

  fun error(t: Throwable): Map<String, Any?> =
    mapOf("__error" to "${t.javaClass.simpleName}: ${t.message ?: ""}".trim())

  /** Run [block] when SDK_INT >= [minSdk]; catch everything. */
  inline fun probe(minSdk: Int, block: () -> Any?): Any? {
    if (android.os.Build.VERSION.SDK_INT < minSdk) {
      return unsupported("sdk<$minSdk")
    }
    return try {
      block()
    } catch (t: Throwable) {
      error(t)
    }
  }
}
