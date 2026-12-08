package com.pushdoctor.miui.core

/**
 * MIUI / HyperOS per-app "Battery saver" (No restrictions / Battery saver (MIUI) / Restrict
 * background apps / Restrict background activity) has NO public read API, and no citable private
 * one either (searched 7 Dec 2026: no documented com.miui.powerkeeper provider contract). So this
 * probe does not pretend to read the MIUI setting. It reports AOSP signals that MIUI's options
 * map onto, with an explicit confidence:
 *
 *  - ActivityManager.isBackgroundRestricted() (API 28, public):
 *    https://developer.android.com/reference/android/app/ActivityManager#isBackgroundRestricted()
 *    true  -> state RESTRICTED, confidence "certain" (the AOSP restriction is a fact, whatever the MIUI label).
 *  - PowerManager.isIgnoringBatteryOptimizations(pkg) (API 23, public):
 *    https://developer.android.com/reference/android/os/PowerManager#isIgnoringBatteryOptimizations(java.lang.String)
 *    true (and not background-restricted) -> state NO_RESTRICTIONS, confidence "heuristic": on the
 *    MIUI builds we know, "No restrictions" puts the app on the Doze allow-list, but this mapping is
 *    UNVERIFIED on HyperOS (nothing here is device-verified).
 *  - UsageStatsManager.getAppStandbyBucket() (API 28, public) is reported as evidence only:
 *    https://developer.android.com/reference/android/app/usage/UsageStatsManager#getAppStandbyBucket()
 *
 * Everything else -> UNKNOWN.
 */
object BatterySaverProbe {

  enum class State(val wire: String) {
    NO_RESTRICTIONS("no_restrictions"),
    RESTRICTED("restricted"),
    UNKNOWN("unknown"),
    NOT_APPLICABLE("not_applicable"),
  }

  data class Signals(
    val sdkInt: Int,
    val isIgnoringBatteryOptimizations: Boolean?,
    val isBackgroundRestricted: Boolean?,
    val standbyBucket: Int?,
  )

  data class Result(
    val state: State,
    /** "certain" | "heuristic" | "none" (contract Confidence + none) */
    val confidence: String,
    val method: String?,
    val evidence: List<String>,
  )

  fun evaluate(rom: RomInfo, s: Signals): Result {
    val evidence = mutableListOf<String>()
    evidence.add("sdk=${s.sdkInt} ignoringBatteryOptimizations=${s.isIgnoringBatteryOptimizations} backgroundRestricted=${s.isBackgroundRestricted} standbyBucket=${s.standbyBucket?.let { "$it(${bucketName(it)})" }}")
    if (rom.rom != XiaomiRom.MIUI && rom.rom != XiaomiRom.HYPER_OS) {
      evidence.add("not MIUI/HyperOS: MIUI battery saver does not exist here")
      return Result(State.NOT_APPLICABLE, "certain", null, evidence)
    }
    if (s.isBackgroundRestricted == true) {
      evidence.add("ActivityManager.isBackgroundRestricted()=true")
      return Result(State.RESTRICTED, "certain", "isBackgroundRestricted", evidence)
    }
    if (s.isIgnoringBatteryOptimizations == true && s.isBackgroundRestricted != true) {
      evidence.add("on Doze allow-list; MIUI 'No restrictions' mapping is a heuristic (unverified on HyperOS)")
      return Result(State.NO_RESTRICTIONS, "heuristic", "isIgnoringBatteryOptimizations", evidence)
    }
    evidence.add("MIUI battery saver mode is not readable through any public API")
    return Result(State.UNKNOWN, "none", null, evidence)
  }

  /** Names from UsageStatsManager.STANDBY_BUCKET_* constants. */
  fun bucketName(bucket: Int): String =
    when (bucket) {
      5 -> "exempted"
      10 -> "active"
      20 -> "working_set"
      30 -> "frequent"
      40 -> "rare"
      45 -> "restricted"
      50 -> "never"
      else -> "other"
    }
}
