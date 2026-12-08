package com.pushdoctor.miui.core

import com.pushdoctor.miui.core.AutostartProbe.Rung
import com.pushdoctor.miui.core.AutostartProbe.State
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class AutostartProbeTest {
  private val utilsName = AutostartProbe.MIUI_APP_OPS_UTILS
  private val bypassName = AutostartProbe.HIDDEN_API_BYPASS_CLASS

  @Before fun reset() {
    FakeAppOpsUtils.answer = { 0 }
    FakeAppOpsUtils.calls = 0
    FakeHiddenApiBypass.lookups = 0
  }

  @Test fun nonXiaomi_isNotApplicable_andMakesNoReflectiveCall() {
    val ops = FakeAppOps { 0 }
    val env = TestEnv(mapOf(utilsName to FakeAppOpsUtils::class.java), appOpsManager = ops)
    val r = AutostartProbe(env).read(rom(XiaomiRom.NOT_XIAOMI))
    assertEquals(State.NOT_APPLICABLE, r.state)
    assertEquals(0, ops.calls)
    assertTrue(env.lookedUp.isEmpty())
    assertTrue(r.attempts.isEmpty())
  }

  @Test fun xiaomiWithoutMiui_isNotApplicable() {
    val r = AutostartProbe(TestEnv()).read(rom(XiaomiRom.XIAOMI_OTHER))
    assertEquals(State.NOT_APPLICABLE, r.state)
  }

  @Test fun appops_allowed_isEnabled_withDefaultOp10008() {
    val ops = FakeAppOps { 0 }
    val r = AutostartProbe(TestEnv(appOpsManager = ops)).read(rom(XiaomiRom.HYPER_OS))
    assertEquals(State.ENABLED, r.state)
    assertEquals(Rung.APP_OPS, r.method)
    assertEquals(10008, ops.lastOp)
    assertEquals(1, r.attempts.size) // stops at first definitive answer
    assertTrue(r.evidence.any { it.contains("op=10008(default)") })
  }

  @Test fun appops_ignored_isDisabled() {
    val r = AutostartProbe(TestEnv(appOpsManager = FakeAppOps { 1 })).read(rom(XiaomiRom.MIUI))
    assertEquals(State.DISABLED, r.state)
    assertEquals(1, r.raw)
  }

  @Test fun appops_usesMiuiFieldWhenPresent() {
    val ops = FakeAppOpsWithField(0)
    val r = AutostartProbe(TestEnv(appOpsManager = ops)).read(rom(XiaomiRom.MIUI))
    assertEquals(State.ENABLED, r.state)
    assertEquals(20008, ops.lastOp)
  }

  @Test fun unexpectedValues_areUnknown_neverDefaultTrue() {
    for (v in listOf(2, 3, 4, -1, 99)) {
      FakeAppOpsUtils.answer = { v }
      val env = TestEnv(mapOf(utilsName to FakeAppOpsUtils::class.java), appOpsManager = FakeAppOps { v })
      val r = AutostartProbe(env).read(rom(XiaomiRom.HYPER_OS))
      assertEquals("raw=$v", State.UNKNOWN, r.state)
      assertNull(r.method)
      assertTrue(r.attempts.all { it.outcome == "unexpected_value" || it.outcome == "not_enabled" })
    }
  }

  @Test fun appopsFails_fallsBackToAppOpsUtils() {
    FakeAppOpsUtils.answer = { 1 }
    val env = TestEnv(mapOf(utilsName to FakeAppOpsUtils::class.java), appOpsManager = null)
    val r = AutostartProbe(env).read(rom(XiaomiRom.MIUI, "V140"))
    assertEquals(State.DISABLED, r.state)
    assertEquals(Rung.APP_OPS_UTILS, r.method)
    assertEquals("error", r.attempts[0].outcome)
  }

  @Test fun securityException_isUnknownWithEvidence() {
    FakeAppOpsUtils.answer = { throw SecurityException("denied by vendor") }
    val env = TestEnv(
      mapOf(utilsName to FakeAppOpsUtils::class.java),
      appOpsManager = FakeAppOps { throw SecurityException("nope") },
    )
    val r = AutostartProbe(env).read(rom(XiaomiRom.HYPER_OS))
    assertEquals(State.UNKNOWN, r.state)
    assertEquals(listOf("security", "security", "not_enabled"), r.attempts.map { it.outcome })
    assertTrue(r.evidence.any { it.contains("denied by vendor") })
  }

  @Test fun runtimeAndLinkageErrors_neverEscape() {
    FakeAppOpsUtils.answer = { throw NoSuchFieldError("linkage") }
    val env = TestEnv(
      mapOf(utilsName to FakeAppOpsUtils::class.java),
      appOpsManager = FakeAppOps { throw IllegalStateException("boom") },
    )
    val r = AutostartProbe(env).read(rom(XiaomiRom.MIUI))
    assertEquals(State.UNKNOWN, r.state)
    assertEquals("invocation_failed", r.attempts[0].outcome)
    assertEquals("invocation_failed", r.attempts[1].outcome)
  }

  @Test fun nonIntResult_isUnexpectedValue() {
    val r = AutostartProbe(TestEnv(appOpsManager = FakeAppOpsWeird())).read(rom(XiaomiRom.MIUI))
    assertEquals(State.UNKNOWN, r.state)
    assertEquals("unexpected_value", r.attempts[0].outcome)
  }

  @Test fun classRemoved_onHyperOs_isUnknown() {
    val r = AutostartProbe(TestEnv(appOpsManager = null)).read(rom(XiaomiRom.HYPER_OS, "OS2.0"))
    assertEquals(State.UNKNOWN, r.state)
    assertEquals(listOf("error", "class_not_found", "not_enabled"), r.attempts.map { it.outcome })
  }

  @Test fun methodMissingOrBlocked_isReportedAsSuch() {
    val env = TestEnv(mapOf(utilsName to FakeAppOpsUtilsNoMethod::class.java))
    val r = AutostartProbe(env).read(rom(XiaomiRom.HYPER_OS), AutostartProbe.Options(rungs = listOf(Rung.APP_OPS_UTILS)))
    assertEquals(State.UNKNOWN, r.state)
    assertEquals("method_not_found_or_blocked", r.attempts.single().outcome)
  }

  @Test fun bypassRung_isOffByDefault_andNeverLooksUpTheBypassClass() {
    val env = TestEnv(mapOf(bypassName to FakeHiddenApiBypass::class.java))
    val r = AutostartProbe(env).read(rom(XiaomiRom.HYPER_OS))
    assertEquals(State.UNKNOWN, r.state)
    assertEquals("not_enabled", r.attempts.last().outcome)
    assertTrue(bypassName !in env.lookedUp)
    assertEquals(0, FakeHiddenApiBypass.lookups)
  }

  @Test fun bypassRung_optIn_butLibraryAbsent() {
    val r = AutostartProbe(TestEnv()).read(
      rom(XiaomiRom.HYPER_OS),
      AutostartProbe.Options(allowHiddenApiBypass = true, rungs = listOf(Rung.HIDDEN_API_BYPASS_SCOPED)),
    )
    assertEquals("bypass_not_installed", r.attempts.single().outcome)
    assertEquals(State.UNKNOWN, r.state)
  }

  @Test fun bypassRung_optIn_usesScopedLookupOnly() {
    FakeAppOpsUtils.answer = { 0 }
    val env = TestEnv(mapOf(bypassName to FakeHiddenApiBypass::class.java, utilsName to FakeAppOpsUtils::class.java))
    val r = AutostartProbe(env).read(
      rom(XiaomiRom.HYPER_OS),
      AutostartProbe.Options(allowHiddenApiBypass = true, rungs = listOf(Rung.HIDDEN_API_BYPASS_SCOPED)),
    )
    assertEquals(State.ENABLED, r.state)
    assertEquals(Rung.HIDDEN_API_BYPASS_SCOPED, r.method)
    assertEquals(1, FakeHiddenApiBypass.lookups)
  }

  @Test fun crossCheck_disagreement_isUnknown() {
    FakeAppOpsUtils.answer = { 1 }
    val env = TestEnv(mapOf(utilsName to FakeAppOpsUtils::class.java), appOpsManager = FakeAppOps { 0 })
    val r = AutostartProbe(env).read(rom(XiaomiRom.MIUI), AutostartProbe.Options(crossCheck = true))
    assertEquals(State.UNKNOWN, r.state)
    assertTrue(r.evidence.any { it.contains("rungs disagree") })
  }

  @Test fun crossCheck_agreement_isDefinitive_andRunsAllRungs() {
    FakeAppOpsUtils.answer = { 0 }
    val env = TestEnv(mapOf(utilsName to FakeAppOpsUtils::class.java), appOpsManager = FakeAppOps { 0 })
    val r = AutostartProbe(env).read(rom(XiaomiRom.MIUI), AutostartProbe.Options(crossCheck = true))
    assertEquals(State.ENABLED, r.state)
    assertEquals(Rung.APP_OPS, r.method)
    assertEquals(1, FakeAppOpsUtils.calls)
    assertEquals(3, r.attempts.size)
  }

  @Test fun customRungOrder_isRespected() {
    FakeAppOpsUtils.answer = { 0 }
    val ops = FakeAppOps { 1 }
    val env = TestEnv(mapOf(utilsName to FakeAppOpsUtils::class.java), appOpsManager = ops)
    val r = AutostartProbe(env).read(rom(XiaomiRom.MIUI), AutostartProbe.Options(rungs = listOf(Rung.APP_OPS_UTILS, Rung.APP_OPS)))
    assertEquals(State.ENABLED, r.state)
    assertEquals(Rung.APP_OPS_UTILS, r.method)
    assertEquals(0, ops.calls)
  }
}
