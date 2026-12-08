package com.pushdoctor.miui.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BatteryAndSettingsTest {
  private fun sig(ignoring: Boolean?, restricted: Boolean?, bucket: Int? = 10) =
    BatterySaverProbe.Signals(34, ignoring, restricted, bucket)

  @Test fun battery_restricted_isApiConfidence() {
    val r = BatterySaverProbe.evaluate(rom(XiaomiRom.HYPER_OS), sig(true, true))
    assertEquals(BatterySaverProbe.State.RESTRICTED, r.state)
    assertEquals("certain", r.confidence)
  }

  @Test fun battery_dozeAllowList_isHeuristicNoRestrictions() {
    val r = BatterySaverProbe.evaluate(rom(XiaomiRom.MIUI), sig(true, false))
    assertEquals(BatterySaverProbe.State.NO_RESTRICTIONS, r.state)
    assertEquals("heuristic", r.confidence)
  }

  @Test fun battery_otherwiseUnknown() {
    for (s in listOf(sig(false, false), sig(null, null), sig(false, null))) {
      val r = BatterySaverProbe.evaluate(rom(XiaomiRom.HYPER_OS), s)
      assertEquals(BatterySaverProbe.State.UNKNOWN, r.state)
      assertEquals("none", r.confidence)
    }
  }

  @Test fun battery_nonMiui_notApplicable() {
    assertEquals(BatterySaverProbe.State.NOT_APPLICABLE, BatterySaverProbe.evaluate(rom(XiaomiRom.NOT_XIAOMI), sig(false, true)).state)
    assertEquals(BatterySaverProbe.State.NOT_APPLICABLE, BatterySaverProbe.evaluate(rom(XiaomiRom.XIAOMI_OTHER), sig(false, true)).state)
  }

  @Test fun bucketNames() {
    assertEquals("restricted", BatterySaverProbe.bucketName(45))
    assertEquals("rare", BatterySaverProbe.bucketName(40))
  }

  @Test fun everyBuiltInCandidate_hasSourceAndIsLaunchable() {
    val all = SettingsTarget.entries.flatMap { SettingsCandidates.forTarget(it) }
    assertTrue(all.isNotEmpty())
    for (c in all) {
      assertTrue("${c.id} source", c.source.startsWith("https://"))
      assertTrue("${c.id} needs action or package", c.action != null || c.pkg != null)
    }
    for (t in SettingsTarget.entries) {
      val ids = SettingsCandidates.forTarget(t).map { it.id }
      assertEquals("unique ids for $t", ids.size, ids.toSet().size)
    }
  }

  @Test fun autostart_orderStartsWithManagementActivity() {
    val first = SettingsCandidates.autostart.first()
    assertEquals("com.miui.securitycenter", first.pkg)
    assertEquals("com.miui.permcenter.autostart.AutoStartManagementActivity", first.cls)
    assertEquals("aosp.app_details", SettingsCandidates.autostart[3].id)
  }

  @Test fun fill_replacesPlaceholders() {
    assertEquals("package:com.x", SettingsCandidates.fill("package:{package}", "com.x", "X"))
    assertEquals("X App", SettingsCandidates.fill("{label}", "com.x", "X App"))
  }

  @Test fun targetFromWire() {
    assertEquals(SettingsTarget.BATTERY_SAVER, SettingsTarget.fromWire("batterySaver"))
    assertNull(SettingsTarget.fromWire("nope"))
  }

  // Simulated android.content.ActivityNotFoundException (same FQCN, JVM only).
  @Test fun opener_tryCatchNext_reportsWhichOpened() {
    val tried = mutableListOf<String>()
    val res = SettingsOpener.open(SettingsCandidates.autostart) { c ->
      tried.add(c.id)
      when (c.id) {
        "miui.autostart.management" -> throw android.content.ActivityNotFoundException("gone")
        "miui.autostart.action" -> throw SecurityException("USE_COMPONENT")
        "miui.permissions.editor" -> throw IllegalStateException("weird")
        else -> Unit
      }
    }
    assertTrue(res.opened)
    assertEquals("aosp.app_details", res.openedId)
    assertEquals(listOf("not_found", "security", "error", "opened"), res.attempts.map { it.outcome })
    assertEquals(4, tried.size)
  }

  @Test fun opener_allFail() {
    val res = SettingsOpener.open(SettingsCandidates.batterySaver) { throw android.content.ActivityNotFoundException("x") }
    assertFalse(res.opened)
    assertNull(res.openedId)
    assertTrue(res.attempts.all { it.outcome == "not_found" })
  }
}
