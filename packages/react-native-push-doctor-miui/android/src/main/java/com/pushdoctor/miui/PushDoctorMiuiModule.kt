package com.pushdoctor.miui

import android.app.ActivityManager
import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.pushdoctor.miui.core.AutostartProbe
import com.pushdoctor.miui.core.BatterySaverProbe
import com.pushdoctor.miui.core.IntentCandidate
import com.pushdoctor.miui.core.RomDetector
import com.pushdoctor.miui.core.RomInfo
import com.pushdoctor.miui.core.SettingsCandidates
import com.pushdoctor.miui.core.SettingsOpener
import com.pushdoctor.miui.core.SettingsTarget
import org.json.JSONArray

/**
 * Thin TurboModule wrapper. All logic lives in `core` (no React imports, JVM-tested).
 * Contract: every method RESOLVES (never rejects) with a map; failures become status "unknown"
 * plus evidence. Nothing here throws to JS.
 */
class PushDoctorMiuiModule(reactContext: ReactApplicationContext) :
  NativePushDoctorMiuiSpec(reactContext) {

  private val props by lazy { AndroidPropReader() }

  private fun rom(): RomInfo = RomDetector.detect(props, Build.MANUFACTURER, Build.BRAND)

  override fun getRomInfo(promise: Promise) {
    promise.resolve(
      guard("getRomInfo") {
        val r = rom()
        Arguments.createMap().apply {
          putString("rom", r.rom.wire)
          putBoolean("isXiaomiFamily", r.isXiaomiFamily)
          putString("manufacturer", r.manufacturer)
          putString("brand", r.brand)
          putNullableString("versionName", r.versionName)
          putNullableString("versionCode", r.versionCode)
          putNullableString("incremental", r.incremental)
          if (r.majorVersion != null) putInt("majorVersion", r.majorVersion) else putNull("majorVersion")
          putNullableString("region", r.region)
          if (r.miuiOptimization != null) putBoolean("miuiOptimization", r.miuiOptimization) else putNull("miuiOptimization")
          putInt("sdkInt", Build.VERSION.SDK_INT)
          putArray("evidence", strings(r.evidence))
        }
      }
    )
  }

  override fun getAutostartState(
    allowHiddenApiBypass: Boolean,
    crossCheck: Boolean,
    rungs: ReadableArray,
    promise: Promise,
  ) {
    promise.resolve(
      guard("getAutostartState") {
        val ctx = reactApplicationContext.applicationContext
        val r = rom()
        val requested = (0 until rungs.size()).mapNotNull { i ->
          val w = rungs.getString(i)
          AutostartProbe.Rung.entries.firstOrNull { it.wire == w }
        }
        val options = AutostartProbe.Options(
          allowHiddenApiBypass = allowHiddenApiBypass,
          crossCheck = crossCheck,
          rungs = requested.ifEmpty { AutostartProbe.Options().rungs },
        )
        val env = object : AutostartProbe.Env {
          override fun findClass(name: String): Class<*>? =
            try {
              Class.forName(name)
            } catch (_: Throwable) {
              null
            }
          override val appOpsManager: Any? by lazy {
            try {
              ctx.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
            } catch (_: Throwable) {
              null
            }
          }
          override val context: Any? = ctx
          override val contextClass: Class<*>? = Context::class.java
          override val uid: Int = ctx.applicationInfo.uid
          override val packageName: String = ctx.packageName
        }
        val res = AutostartProbe(env).read(r, options)
        Arguments.createMap().apply {
          putString("status", res.state.wire)
          putNullableString("method", res.method?.wire)
          if (res.raw != null) putInt("raw", res.raw) else putNull("raw")
          putString("rom", r.rom.wire)
          putNullableString("romVersion", r.versionName)
          putArray(
            "attempts",
            Arguments.createArray().apply {
              res.attempts.forEach { a ->
                pushMap(
                  Arguments.createMap().apply {
                    putString("method", a.rung.wire)
                    putString("status", a.state.wire)
                    putString("outcome", a.outcome)
                    if (a.raw != null) putInt("raw", a.raw) else putNull("raw")
                    putString("detail", a.detail)
                  }
                )
              }
            },
          )
          putArray("evidence", strings(res.evidence))
        }
      }
    )
  }

  override fun getBatterySaverState(promise: Promise) {
    promise.resolve(
      guard("getBatterySaverState") {
        val ctx = reactApplicationContext.applicationContext
        val r = rom()
        val signals = BatterySaverProbe.Signals(
          sdkInt = Build.VERSION.SDK_INT,
          isIgnoringBatteryOptimizations = safe {
            (ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isIgnoringBatteryOptimizations(ctx.packageName)
          },
          isBackgroundRestricted = if (Build.VERSION.SDK_INT >= 28) {
            safe { (ctx.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager)?.isBackgroundRestricted }
          } else {
            null
          },
          standbyBucket = if (Build.VERSION.SDK_INT >= 28) {
            safe { (ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager)?.appStandbyBucket }
          } else {
            null
          },
        )
        val res = BatterySaverProbe.evaluate(r, signals)
        Arguments.createMap().apply {
          putString("status", res.state.wire)
          putString("confidence", res.confidence)
          putNullableString("method", res.method)
          putString("rom", r.rom.wire)
          if (signals.isIgnoringBatteryOptimizations != null) putBoolean("isIgnoringBatteryOptimizations", signals.isIgnoringBatteryOptimizations) else putNull("isIgnoringBatteryOptimizations")
          if (signals.isBackgroundRestricted != null) putBoolean("isBackgroundRestricted", signals.isBackgroundRestricted) else putNull("isBackgroundRestricted")
          if (signals.standbyBucket != null) putInt("standbyBucket", signals.standbyBucket) else putNull("standbyBucket")
          putArray("evidence", strings(res.evidence))
        }
      }
    )
  }

  override fun openSettings(target: String, candidatesJson: String, includeDefaults: Boolean, promise: Promise) {
    promise.resolve(
      guard("openSettings") {
        val evidence = mutableListOf<String>()
        val t = SettingsTarget.fromWire(target)
        val custom = parseCandidates(candidatesJson, evidence)
        val defaults = if (includeDefaults && t != null) SettingsCandidates.forTarget(t) else emptyList()
        val all = (custom + defaults).distinctBy { it.id }
        if (t == null && custom.isEmpty()) evidence.add("unknown target '$target' and no candidates")
        val activity = reactApplicationContext.currentActivity
        val launchCtx: Context = activity ?: reactApplicationContext.applicationContext
        val pkg = launchCtx.packageName
        val label = safe { launchCtx.packageManager.getApplicationLabel(launchCtx.applicationInfo).toString() } ?: pkg
        val res = SettingsOpener.open(all) { c -> launchCtx.startActivity(buildIntent(c, pkg, label, activity == null)) }
        Arguments.createMap().apply {
          putBoolean("opened", res.opened)
          putNullableString("openedId", res.openedId)
          putString("target", target)
          putArray(
            "attempts",
            Arguments.createArray().apply {
              res.attempts.forEach { a ->
                pushMap(
                  Arguments.createMap().apply {
                    putString("id", a.id)
                    putString("outcome", a.outcome)
                    putString("detail", a.detail)
                  }
                )
              }
            },
          )
          putArray("evidence", strings(evidence))
        }
      }
    )
  }

  private fun buildIntent(c: IntentCandidate, pkg: String, label: String, newTask: Boolean): Intent {
    val i = Intent()
    c.action?.let { i.action = it }
    if (c.pkg != null && c.cls != null) {
      i.component = ComponentName(c.pkg, c.cls)
    } else if (c.pkg != null) {
      i.setPackage(c.pkg)
    }
    c.data?.let { i.data = Uri.parse(SettingsCandidates.fill(it, pkg, label)) }
    c.categories.forEach { i.addCategory(it) }
    c.extras.forEach { (k, v) -> i.putExtra(k, SettingsCandidates.fill(v, pkg, label)) }
    if (newTask) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return i
  }

  private fun parseCandidates(json: String, evidence: MutableList<String>): List<IntentCandidate> {
    if (json.isBlank()) return emptyList()
    return try {
      val arr = JSONArray(json)
      (0 until arr.length()).mapNotNull { idx ->
        val o = arr.optJSONObject(idx) ?: return@mapNotNull null
        val id = o.optString("id").ifEmpty { "custom.$idx" }
        val extras = HashMap<String, String>()
        o.optJSONObject("extras")?.let { e -> e.keys().forEach { k -> extras[k] = e.optString(k) } }
        val cats = ArrayList<String>()
        o.optJSONArray("categories")?.let { a -> for (j in 0 until a.length()) cats.add(a.optString(j)) }
        IntentCandidate(
          id = id,
          action = o.optString("action").ifEmpty { null },
          pkg = o.optString("package").ifEmpty { null },
          cls = o.optString("className").ifEmpty { null },
          data = o.optString("data").ifEmpty { null },
          categories = cats,
          extras = extras,
          source = o.optString("source"),
        ).takeIf { it.action != null || it.pkg != null }
      }
    } catch (t: Throwable) {
      evidence.add("candidates JSON ignored: ${t.javaClass.simpleName}")
      emptyList()
    }
  }

  private inline fun guard(op: String, block: () -> WritableMap): WritableMap =
    try {
      block()
    } catch (t: Throwable) {
      Arguments.createMap().apply {
        putString("status", "unknown")
        putBoolean("opened", false)
        putArray("evidence", strings(listOf("$op failed: ${t.javaClass.simpleName}: ${t.message ?: ""}".take(200))))
      }
    }

  private inline fun <T> safe(block: () -> T?): T? =
    try {
      block()
    } catch (_: Throwable) {
      null
    }

  private fun strings(list: List<String>): WritableArray = Arguments.createArray().apply { list.forEach { pushString(it) } }

  private fun WritableMap.putNullableString(key: String, value: String?) {
    if (value != null) putString(key, value) else putNull(key)
  }

  companion object {
    const val NAME = NativePushDoctorMiuiSpec.NAME
  }
}
