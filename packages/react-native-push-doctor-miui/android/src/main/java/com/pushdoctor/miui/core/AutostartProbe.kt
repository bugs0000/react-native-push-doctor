package com.pushdoctor.miui.core

import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Method
import java.lang.reflect.Modifier

/**
 * Reads the MIUI / HyperOS "Autostart" state of the calling app.
 *
 * There is NO public SDK API for this. Every rung below touches a non-SDK interface, is scoped to
 * a single lookup + a single call, and returns UNKNOWN (never throws) on any failure.
 * This class never calls HiddenApiBypass.addHiddenApiExemptions / setHiddenApiExemptions, and
 * never changes the process-wide hidden-API policy. A unit test greps the sources to enforce it.
 *
 * Rungs (in order, first definitive answer wins unless crossCheck is on):
 *
 *  1. "appops": AppOpsManager.checkOpNoThrow(int op, int uid, String pkg) with MIUI's private op
 *     OP_AUTO_START (= 10008 when the field is not readable).
 *     - checkOpNoThrow(int,int,String) is @hide + @UnsupportedAppUsage without maxTargetSdk, i.e. on
 *       the "unsupported" (greylist) non-SDK list, reachable by plain reflection for all target SDKs:
 *       https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/java/android/app/AppOpsManager.java
 *       https://developer.android.com/guide/app-compatibility/restrictions-non-sdk-interfaces
 *     - MIUI op number 10008 (OP_AUTO_START) as published in Telegram-Android's XiaomiUtilities
 *       (fact cited only; Telegram is GPL-2.0, no code copied):
 *       https://github.com/DrKLO/Telegram/blob/master/TMessagesProj/src/main/java/org/telegram/messenger/XiaomiUtilities.java
 *     - Reading MIUI-added AppOpsManager.OP_* fields reflectively with a numeric fallback is the
 *       pattern XXPermissions uses for MIUI OP_GET_INSTALLED_APPS (10022):
 *       https://github.com/getActivity/XXPermissions (GetInstalledAppsPermission.java)
 *
 *  2. "appOpsUtils": android.miui.AppOpsUtils.getApplicationAutoStart(Context, String) -> 0 enabled,
 *     1 disabled. Found by XomaDev/MIUI-autostart (MIT), tested there on MIUI 10-14:
 *     https://github.com/XomaDev/MIUI-autostart/blob/main/library/src/main/kotlin/xyz/kumaraswamy/autostart/Autostart.kt
 *     Plain reflection only. On API 28+ a blocked member is indistinguishable from a removed one
 *     (both surface as NoSuchMethodException), so evidence says "not found or blocked".
 *
 *  3. "hiddenApiBypassScoped" (OFF by default, opt-in): same AppOpsUtils method, but looked up with
 *     org.lsposed.hiddenapibypass.HiddenApiBypass.getDeclaredMethod(Class, String, Class...) which
 *     reads that ONE class's method table and changes no policy. The bypass library is NOT a
 *     dependency of this package: the app must add it itself (Apache-2.0,
 *     https://github.com/LSPosed/AndroidHiddenApiBypass) and pass allowHiddenApiBypass = true.
 *
 * Mapping: only 0 -> ENABLED and 1 -> DISABLED. Every other value (MODE_ERRORED=2, MODE_DEFAULT=3,
 * anything unexpected) -> UNKNOWN. No "default to true" fallback (unlike Telegram / XomaDev).
 */
class AutostartProbe(private val env: Env) {

  /** Everything the probe needs from Android, injectable for JVM unit tests. */
  interface Env {
    /** Class.forName without initialising side effects we control; null when absent/blocked. */
    fun findClass(name: String): Class<*>?
    /** android.app.AppOpsManager instance (or a test double), or null. */
    val appOpsManager: Any?
    /** android.content.Context instance (or a test double) passed to AppOpsUtils. */
    val context: Any?
    /** Class object for android.content.Context (parameter type of getApplicationAutoStart). */
    val contextClass: Class<*>?
    val uid: Int
    val packageName: String
  }

  enum class State(val wire: String) {
    ENABLED("enabled"),
    DISABLED("disabled"),
    UNKNOWN("unknown"),
    NOT_APPLICABLE("not_applicable"),
  }

  enum class Rung(val wire: String) {
    APP_OPS("appops"),
    APP_OPS_UTILS("appOpsUtils"),
    HIDDEN_API_BYPASS_SCOPED("hiddenApiBypassScoped"),
  }

  data class Attempt(
    val rung: Rung,
    val state: State,
    val raw: Int?,
    /** short machine code: ok | class_not_found | method_not_found_or_blocked | security | invocation_failed | unexpected_value | not_enabled | bypass_not_installed | error */
    val outcome: String,
    val detail: String,
  )

  data class Result(
    val state: State,
    /** rung that produced the final state, null when UNKNOWN / NOT_APPLICABLE */
    val method: Rung?,
    val raw: Int?,
    val attempts: List<Attempt>,
    val evidence: List<String>,
  )

  data class Options(
    val allowHiddenApiBypass: Boolean = false,
    /** Run every enabled rung; if two definitive answers disagree, the result is UNKNOWN. */
    val crossCheck: Boolean = false,
    val rungs: List<Rung> = listOf(Rung.APP_OPS, Rung.APP_OPS_UTILS, Rung.HIDDEN_API_BYPASS_SCOPED),
  )

  fun read(rom: RomInfo, options: Options = Options()): Result {
    val evidence = mutableListOf<String>()
    evidence.addAll(rom.evidence)
    if (!rom.isXiaomiFamily || rom.rom == XiaomiRom.NOT_XIAOMI) {
      evidence.add("not a Xiaomi/MIUI/HyperOS device: no reflective call made")
      return Result(State.NOT_APPLICABLE, null, null, emptyList(), evidence)
    }
    if (rom.rom == XiaomiRom.XIAOMI_OTHER) {
      // Xiaomi hardware without MIUI/HyperOS (Android One, custom ROM): the autostart gate does not exist.
      evidence.add("Xiaomi hardware without MIUI/HyperOS props: autostart gate not expected")
      return Result(State.NOT_APPLICABLE, null, null, emptyList(), evidence)
    }

    val attempts = mutableListOf<Attempt>()
    for (rung in options.rungs.distinct()) {
      val attempt = safeRun(rung) { runRung(rung, options) }
      attempts.add(attempt)
      if (!options.crossCheck && attempt.isDefinitive()) break
    }
    attempts.forEach { evidence.add("${it.rung.wire}: ${it.outcome}${if (it.raw != null) " raw=${it.raw}" else ""} ${it.detail}".trim()) }

    val definitive = attempts.filter { it.isDefinitive() }
    if (definitive.isEmpty()) {
      evidence.add("no rung produced a definitive answer -> unknown")
      return Result(State.UNKNOWN, null, null, attempts, evidence)
    }
    val states = definitive.map { it.state }.toSet()
    if (states.size > 1) {
      evidence.add("rungs disagree (${definitive.joinToString { "${it.rung.wire}=${it.state.wire}" }}) -> unknown")
      return Result(State.UNKNOWN, null, null, attempts, evidence)
    }
    val first = definitive.first()
    return Result(first.state, first.rung, first.raw, attempts, evidence)
  }

  private fun Attempt.isDefinitive() = state == State.ENABLED || state == State.DISABLED

  private fun runRung(rung: Rung, options: Options): Attempt =
    when (rung) {
      Rung.APP_OPS -> viaAppOps()
      Rung.APP_OPS_UTILS -> viaAppOpsUtils()
      Rung.HIDDEN_API_BYPASS_SCOPED ->
        if (!options.allowHiddenApiBypass) {
          Attempt(rung, State.UNKNOWN, null, "not_enabled", "allowHiddenApiBypass=false (default)")
        } else {
          viaScopedBypass()
        }
    }

  // ---- rung 1 -------------------------------------------------------------------------------

  private fun viaAppOps(): Attempt {
    val rung = Rung.APP_OPS
    val mgr = env.appOpsManager
      ?: return Attempt(rung, State.UNKNOWN, null, "error", "AppOpsManager unavailable")
    val (op, opSource) = resolveAutoStartOp(mgr.javaClass)
    val method = try {
      findPublicOrDeclared(mgr.javaClass, "checkOpNoThrow", Int::class.javaPrimitiveType!!, Int::class.javaPrimitiveType!!, String::class.java)
    } catch (t: Throwable) {
      null
    } ?: return Attempt(rung, State.UNKNOWN, null, "method_not_found_or_blocked", "checkOpNoThrow(int,int,String)")
    val raw = invokeInt(rung, method, mgr, op, env.uid, env.packageName) { return it }
    return mapRaw(rung, raw, "op=$op($opSource)")
  }

  /** MIUI adds `public static final int OP_AUTO_START` to AppOpsManager; fall back to 10008. */
  internal fun resolveAutoStartOp(appOpsClass: Class<*>): Pair<Int, String> {
    try {
      val f = appOpsClass.getField(MIUI_OP_AUTO_START_FIELD)
      if (Modifier.isStatic(f.modifiers) && f.type == Int::class.javaPrimitiveType) {
        return f.getInt(null) to "field"
      }
    } catch (_: Throwable) {
      // field absent or blocked -> documented constant
    }
    return MIUI_OP_AUTO_START_DEFAULT to "default"
  }

  // ---- rung 2 -------------------------------------------------------------------------------

  private fun viaAppOpsUtils(): Attempt {
    val rung = Rung.APP_OPS_UTILS
    val clazz = env.findClass(MIUI_APP_OPS_UTILS)
      ?: return Attempt(rung, State.UNKNOWN, null, "class_not_found", MIUI_APP_OPS_UTILS)
    val ctxClass = env.contextClass
      ?: return Attempt(rung, State.UNKNOWN, null, "error", "Context class unavailable")
    val method = try {
      clazz.getDeclaredMethod(METHOD_GET_AUTO_START, ctxClass, String::class.java).also { it.isAccessible = true }
    } catch (t: Throwable) {
      return Attempt(rung, State.UNKNOWN, null, "method_not_found_or_blocked", "$METHOD_GET_AUTO_START: ${t.javaClass.simpleName}")
    }
    val raw = invokeInt(rung, method, null, env.context, env.packageName) { return it }
    return mapRaw(rung, raw, "")
  }

  // ---- rung 3 -------------------------------------------------------------------------------

  private fun viaScopedBypass(): Attempt {
    val rung = Rung.HIDDEN_API_BYPASS_SCOPED
    val bypass = env.findClass(HIDDEN_API_BYPASS_CLASS)
      ?: return Attempt(rung, State.UNKNOWN, null, "bypass_not_installed", "add org.lsposed.hiddenapibypass:hiddenapibypass to the app to use this rung")
    val target = env.findClass(MIUI_APP_OPS_UTILS)
      ?: return Attempt(rung, State.UNKNOWN, null, "class_not_found", MIUI_APP_OPS_UTILS)
    val ctxClass = env.contextClass
      ?: return Attempt(rung, State.UNKNOWN, null, "error", "Context class unavailable")
    val method: Method = try {
      // HiddenApiBypass.getDeclaredMethod(Class<?>, String, Class<?>...) : per-class lookup, no policy change.
      val lookup = bypass.getMethod("getDeclaredMethod", Class::class.java, String::class.java, CLASS_ARRAY_TYPE)
      val m = lookup.invoke(null, target, METHOD_GET_AUTO_START, arrayOf(ctxClass, String::class.java)) as? Method
        ?: return Attempt(rung, State.UNKNOWN, null, "method_not_found_or_blocked", "bypass returned null")
      m.isAccessible = true
      m
    } catch (t: Throwable) {
      val cause = unwrap(t)
      return Attempt(rung, State.UNKNOWN, null, "method_not_found_or_blocked", "bypass lookup: ${cause.javaClass.simpleName}")
    }
    val raw = invokeInt(rung, method, null, env.context, env.packageName) { return it }
    return mapRaw(rung, raw, "")
  }

  // ---- helpers ------------------------------------------------------------------------------

  private inline fun invokeInt(rung: Rung, method: Method, target: Any?, vararg args: Any?, bail: (Attempt) -> Nothing): Int {
    val value: Any? = try {
      method.invoke(target, *args)
    } catch (t: Throwable) {
      val cause = unwrap(t)
      val code = if (cause is SecurityException) "security" else "invocation_failed"
      bail(Attempt(rung, State.UNKNOWN, null, code, "${cause.javaClass.simpleName}: ${cause.message ?: ""}".take(200)))
    }
    return (value as? Number)?.toInt()
      ?: bail(Attempt(rung, State.UNKNOWN, null, "unexpected_value", "non-int result: ${value?.javaClass?.name}"))
  }

  private fun mapRaw(rung: Rung, raw: Int, detail: String): Attempt =
    when (raw) {
      RAW_ENABLED -> Attempt(rung, State.ENABLED, raw, "ok", detail)
      RAW_DISABLED -> Attempt(rung, State.DISABLED, raw, "ok", detail)
      else -> Attempt(rung, State.UNKNOWN, raw, "unexpected_value", detail)
    }

  private fun safeRun(rung: Rung, block: () -> Attempt): Attempt =
    try {
      block()
    } catch (t: Throwable) {
      // LinkageError, ExceptionInInitializerError, anything a vendor class throws on load.
      Attempt(rung, State.UNKNOWN, null, "error", "${t.javaClass.simpleName}: ${t.message ?: ""}".take(200))
    }

  private fun findPublicOrDeclared(clazz: Class<*>, name: String, vararg params: Class<*>): Method =
    try {
      clazz.getMethod(name, *params)
    } catch (_: NoSuchMethodException) {
      clazz.getDeclaredMethod(name, *params).also { it.isAccessible = true }
    }

  private fun unwrap(t: Throwable): Throwable {
    var c: Throwable = t
    while (c is InvocationTargetException && c.targetException != null) c = c.targetException
    return c
  }

  companion object {
    const val MIUI_APP_OPS_UTILS = "android.miui.AppOpsUtils"
    const val METHOD_GET_AUTO_START = "getApplicationAutoStart"
    const val MIUI_OP_AUTO_START_FIELD = "OP_AUTO_START"
    const val MIUI_OP_AUTO_START_DEFAULT = 10008
    const val HIDDEN_API_BYPASS_CLASS = "org.lsposed.hiddenapibypass.HiddenApiBypass"
    /** AppOpsManager.MODE_ALLOWED == 0 and AppOpsUtils "enabled" == 0. */
    const val RAW_ENABLED = 0
    /** AppOpsManager.MODE_IGNORED == 1 and AppOpsUtils "disabled" == 1. */
    const val RAW_DISABLED = 1
    /** Class object of Class<?>[] (vararg parameter type of HiddenApiBypass.getDeclaredMethod). */
    private val CLASS_ARRAY_TYPE: Class<*> = arrayOfNulls<Class<*>>(0).javaClass
  }
}
