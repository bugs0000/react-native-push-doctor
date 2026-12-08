package com.pushdoctor.miui.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RomDetectorTest {
  private fun props(vararg kv: Pair<String, String?>) = PropReader { k -> kv.toMap()[k] }

  @Test fun hyperOs_beatsMiuiProps() {
    // HyperOS still ships ro.miui.ui.version.* (DeviceCompat note), so HyperOS must win.
    val r = RomDetector.detect(
      props(
        "ro.mi.os.version.name" to "OS2.0",
        "ro.mi.os.version.code" to "2",
        "ro.mi.os.version.incremental" to "OS2.0.6.0.VNACNXM",
        "ro.miui.ui.version.name" to "V816",
        "ro.miui.ui.version.code" to "816",
        "ro.miui.build.region" to "global",
      ),
      "Xiaomi", "Redmi",
    )
    assertEquals(XiaomiRom.HYPER_OS, r.rom)
    assertEquals("OS2.0", r.versionName)
    assertEquals(2, r.majorVersion)
    assertEquals("global", r.region)
    assertTrue(r.isXiaomiFamily)
  }

  @Test fun hyperOs_majorFromIncrementalWhenCodeMissing() {
    assertEquals(1, RomDetector.parseHyperOsMajor(null, null, "OS1.0.3.0.TKXCNXM"))
    assertEquals(3, RomDetector.parseHyperOsMajor("OS3.0", "", null))
    assertNull(RomDetector.parseHyperOsMajor("weird", "x", null))
  }

  @Test fun miui_versions() {
    assertEquals(14, RomDetector.parseMiuiMajor("V140", "14"))
    assertEquals(13, RomDetector.parseMiuiMajor("V130", null))
    assertEquals(12, RomDetector.parseMiuiMajor("V125", null))
    assertEquals(12, RomDetector.parseMiuiMajor("V12", null))
    assertEquals(9, RomDetector.parseMiuiMajor("V9", "7")) // old MIUI: code 7 != version 9
    assertNull(RomDetector.parseMiuiMajor(null, "7"))
    assertEquals(14, RomDetector.parseMiuiMajor(null, "14"))
  }

  @Test fun miui_detectedWithRegionCn() {
    val r = RomDetector.detect(
      props("ro.miui.ui.version.name" to "V140", "ro.miui.ui.version.code" to "14", "ro.miui.region" to "CN"),
      "Xiaomi", "POCO",
    )
    assertEquals(XiaomiRom.MIUI, r.rom)
    assertEquals(14, r.majorVersion)
    assertEquals("cn", r.region)
  }

  @Test fun miuiOptimization() {
    assertEquals(false, RomDetector.parseOptimization("false", null))
    assertEquals(true, RomDetector.parseOptimization("1", "1"))
    assertEquals(false, RomDetector.parseOptimization(null, "1")) // CTS build default
    assertEquals(true, RomDetector.parseOptimization(null, null)) // MIUI default
  }

  @Test fun samsung_isNotXiaomi_andHasNoMiuiFields() {
    val r = RomDetector.detect(props(), "samsung", "samsung")
    assertEquals(XiaomiRom.NOT_XIAOMI, r.rom)
    assertFalse(r.isXiaomiFamily)
    assertNull(r.miuiOptimization)
    assertNull(r.region)
  }

  @Test fun xiaomiHardwareWithoutProps_isXiaomiOther() {
    val r = RomDetector.detect(props(), "Xiaomi", "xiaomi")
    assertEquals(XiaomiRom.XIAOMI_OTHER, r.rom)
    assertTrue(r.isXiaomiFamily)
  }

  @Test fun turkishLocale_doesNotBreakBrandMatch() {
    val old = java.util.Locale.getDefault()
    try {
      java.util.Locale.setDefault(java.util.Locale.forLanguageTag("tr-TR"))
      val r = RomDetector.detect(props(), "XIAOMI", "POCO")
      assertTrue(r.isXiaomiFamily)
    } finally {
      java.util.Locale.setDefault(old)
    }
  }

  @Test fun throwingPropReader_neverEscapes() {
    val r = RomDetector.detect(PropReader { throw SecurityException("no") }, "Xiaomi", "Redmi")
    assertEquals(XiaomiRom.XIAOMI_OTHER, r.rom)
  }

  @Test fun blankProps_areIgnored() {
    val r = RomDetector.detect(props("ro.mi.os.version.name" to "  ", "ro.miui.ui.version.name" to ""), "Xiaomi", "Redmi")
    assertEquals(XiaomiRom.XIAOMI_OTHER, r.rom)
  }

  @Test fun nonXiaomiHardware_neverReadsProps_evenWithMiuiLookingProps() {
    var reads = 0
    val r = RomDetector.detect(PropReader { reads++; "V140" }, "OnePlus", "OnePlus")
    assertEquals(XiaomiRom.NOT_XIAOMI, r.rom)
    assertEquals(0, reads)
  }
}
