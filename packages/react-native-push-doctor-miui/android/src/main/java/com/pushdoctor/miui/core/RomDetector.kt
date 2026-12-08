package com.pushdoctor.miui.core

import java.util.Locale

/**
 * Reads Android system properties. Injectable so the detector is testable on a plain JVM.
 */
fun interface PropReader {
  /** Returns the property value, or null/empty when unset or unreadable. Must never throw. */
  fun get(key: String): String?
}

enum class XiaomiRom(val wire: String) {
  HYPER_OS("hyperos"),
  MIUI("miui"),
  /** Xiaomi/Redmi/POCO hardware without MIUI/HyperOS props (e.g. Android One, custom ROM). */
  XIAOMI_OTHER("xiaomi_other"),
  NOT_XIAOMI("not_xiaomi"),
}

data class RomInfo(
  val rom: XiaomiRom,
  /** True for Xiaomi / Redmi / POCO hardware or any device exposing MIUI/HyperOS props. */
  val isXiaomiFamily: Boolean,
  val manufacturer: String,
  val brand: String,
  /** e.g. "OS2.0" (HyperOS) or "V140" (MIUI). */
  val versionName: String?,
  /** e.g. "2" (HyperOS) or "14" (MIUI). */
  val versionCode: String?,
  /** e.g. "OS2.0.6.0.VNACNXM" (HyperOS) or Build.VERSION.INCREMENTAL-style for MIUI. */
  val incremental: String?,
  /** Parsed major version (HyperOS 1/2/3, MIUI 10..14), null when unparseable. */
  val majorVersion: Int?,
  /** "cn" / "global" / raw region code (e.g. "HK", "IN") or null. */
  val region: String?,
  /**
   * MIUI optimisation flag (persist.sys.miui_optimization). When false, MIUI permission pages
   * open but toggles do nothing (XXPermissions #38). Null when unknown.
   */
  val miuiOptimization: Boolean?,
  val evidence: List<String>,
)

/**
 * Detects HyperOS / MIUI and their versions from system properties.
 *
 * Property names and the "HyperOS before MIUI" order (HyperOS still ships the MIUI props) are
 * facts documented in getActivity/DeviceCompat (Apache-2.0), DeviceOs.java:
 * https://github.com/getActivity/DeviceCompat/blob/master/library/src/main/java/com/hjq/device/compat/DeviceOs.java
 * and Xiaomi's "how to identify MIUI" note: https://dev.mi.com/console/doc/detail?pId=915
 * This file is an independent implementation (see NOTICE).
 */
object RomDetector {
  const val PROP_HYPEROS_NAME = "ro.mi.os.version.name" // e.g. OS1.0, OS2.0
  const val PROP_HYPEROS_CODE = "ro.mi.os.version.code" // e.g. 1, 2
  const val PROP_HYPEROS_INCREMENTAL = "ro.mi.os.version.incremental" // e.g. OS1.0.3.0.TKXCNXM
  const val PROP_MIUI_NAME = "ro.miui.ui.version.name" // e.g. V130, V140
  const val PROP_MIUI_CODE = "ro.miui.ui.version.code" // e.g. 13, 14
  const val PROP_BUILD_INCREMENTAL = "ro.build.version.incremental"
  val PROP_REGIONS = listOf("ro.miui.build.region", "ro.miui.region", "ro.vendor.miui.region")
  const val PROP_MIUI_OPTIMIZATION = "persist.sys.miui_optimization"
  const val PROP_MIUI_CTS = "ro.miui.cts"

  private val XIAOMI_FAMILY = setOf("xiaomi", "redmi", "poco", "pocophone", "blackshark")

  fun detect(props: PropReader, manufacturer: String?, brand: String?): RomInfo {
    val evidence = mutableListOf<String>()
    val man = (manufacturer ?: "").trim()
    val br = (brand ?: "").trim()
    // Locale.ROOT avoids the Turkish dotless-i bug seen in AutoStarter #66.
    val hardwareXiaomi =
      XIAOMI_FAMILY.contains(man.lowercase(Locale.ROOT)) ||
        XIAOMI_FAMILY.contains(br.lowercase(Locale.ROOT))
    evidence.add("manufacturer=$man brand=$br xiaomiHardware=$hardwareXiaomi")
    if (!hardwareXiaomi) {
      // MIUI / HyperOS ship only on Xiaomi / Redmi / POCO hardware. Skipping the property reads
      // here means non-Xiaomi devices touch NO non-SDK interface at all (SystemProperties.get is
      // itself on the "unsupported" list).
      evidence.add("not Xiaomi hardware: system properties not read")
      return RomInfo(XiaomiRom.NOT_XIAOMI, false, man, br, null, null, null, null, null, null, evidence)
    }

    fun p(key: String): String? = safeGet(props, key)

    val hyperName = p(PROP_HYPEROS_NAME)
    val hyperCode = p(PROP_HYPEROS_CODE)
    val hyperInc = p(PROP_HYPEROS_INCREMENTAL)
    val miuiName = p(PROP_MIUI_NAME)
    val miuiCode = p(PROP_MIUI_CODE)
    val region = PROP_REGIONS.firstNotNullOfOrNull { k -> p(k)?.let { normalizeRegion(it) } }
    val optimization = parseOptimization(p(PROP_MIUI_OPTIMIZATION), p(PROP_MIUI_CTS))

    val rom: XiaomiRom
    val name: String?
    val code: String?
    val inc: String?
    val major: Int?
    when {
      hyperName != null || hyperCode != null || hyperInc != null -> {
        rom = XiaomiRom.HYPER_OS
        name = hyperName
        code = hyperCode
        inc = hyperInc
        major = parseHyperOsMajor(hyperName, hyperCode, hyperInc)
        evidence.add("$PROP_HYPEROS_NAME=$hyperName $PROP_HYPEROS_CODE=$hyperCode")
      }
      miuiName != null || miuiCode != null -> {
        rom = XiaomiRom.MIUI
        name = miuiName
        code = miuiCode
        inc = p(PROP_BUILD_INCREMENTAL)
        major = parseMiuiMajor(miuiName, miuiCode)
        evidence.add("$PROP_MIUI_NAME=$miuiName $PROP_MIUI_CODE=$miuiCode")
      }
      hardwareXiaomi -> {
        rom = XiaomiRom.XIAOMI_OTHER
        name = null
        code = null
        inc = null
        major = null
        evidence.add("no MIUI/HyperOS props on Xiaomi hardware")
      }
      else -> {
        rom = XiaomiRom.NOT_XIAOMI
        name = null
        code = null
        inc = null
        major = null
      }
    }
    return RomInfo(
      rom = rom,
      isXiaomiFamily = hardwareXiaomi || rom == XiaomiRom.HYPER_OS || rom == XiaomiRom.MIUI,
      manufacturer = man,
      brand = br,
      versionName = name,
      versionCode = code,
      incremental = inc,
      majorVersion = major,
      region = if (rom == XiaomiRom.NOT_XIAOMI) null else region,
      miuiOptimization = if (rom == XiaomiRom.NOT_XIAOMI) null else optimization,
      evidence = evidence,
    )
  }

  /** "OS2.0" -> 2, code "2" -> 2, "OS1.0.3.0.TKXCNXM" -> 1. */
  fun parseHyperOsMajor(name: String?, code: String?, incremental: String?): Int? {
    code?.trim()?.toIntOrNull()?.let { if (it > 0) return it }
    for (s in listOf(name, incremental)) {
      val m = s?.let { Regex("^OS(\\d+)").find(it.trim()) } ?: continue
      return m.groupValues[1].toIntOrNull()
    }
    return null
  }

  /** "V140" -> 14, "V130" -> 13, "V12" -> 12, "V9" -> 9, code "14" -> 14. */
  fun parseMiuiMajor(name: String?, code: String?): Int? {
    val n = name?.trim()?.removePrefix("V")?.removePrefix("v")
    if (!n.isNullOrEmpty()) {
      val digits = n.takeWhile { it.isDigit() }
      val v = digits.toIntOrNull()
      if (v != null) {
        // MIUI 12.5+ uses three digits ("V125", "V130", "V140"); older uses "V9", "V10", "V11", "V12".
        return if (digits.length >= 3) v / 10 else v
      }
    }
    // ro.miui.ui.version.code is NOT the marketing version on old MIUI (V9 -> code 7), so it is
    // only a last resort and is used only when it looks like a modern code (>= 10).
    val c = code?.trim()?.toIntOrNull()
    return if (c != null && c >= 10) c else null
  }

  fun normalizeRegion(raw: String): String? {
    val r = raw.trim()
    if (r.isEmpty()) return null
    val l = r.lowercase(Locale.ROOT)
    return when (l) {
      "cn" -> "cn"
      "global" -> "global"
      else -> r
    }
  }

  /**
   * persist.sys.miui_optimization: "true"/"1" -> on, "false"/"0" -> off.
   * When unset, MIUI defaults to ON unless ro.miui.cts == "1" (DeviceCompat isMiuiOptimization()).
   */
  fun parseOptimization(value: String?, cts: String?): Boolean? {
    when (value?.trim()?.lowercase(Locale.ROOT)) {
      "true", "1" -> return true
      "false", "0" -> return false
    }
    // Mirrors MIUI's own default: SystemProperties.getBoolean(KEY, !"1".equals(ro.miui.cts)).
    return cts?.trim() != "1"
  }

  private fun safeGet(props: PropReader, key: String): String? =
    try {
      props.get(key)?.trim()?.takeIf { it.isNotEmpty() }
    } catch (_: Throwable) {
      null
    }
}
