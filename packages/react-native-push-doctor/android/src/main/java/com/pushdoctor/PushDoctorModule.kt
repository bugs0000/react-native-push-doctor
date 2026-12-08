package com.pushdoctor

import android.Manifest
import android.app.Activity
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationManager
import android.app.usage.UsageStatsManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.PackageManagerCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Thin native layer: every method returns RAW state. TypeScript turns it into
 * DiagnosisItems (src/android/rules.ts). Each probe value is the plain value or
 * {"__unsupported": reason} / {"__error": message}.
 *
 * Doc URLs per probe are repeated in src/sources.ts (item.source.url).
 */
@ReactModule(name = PushDoctorModule.NAME)
class PushDoctorModule(reactContext: ReactApplicationContext) :
  NativePushDoctorSpec(reactContext) {

  companion object {
    const val NAME = "PushDoctor"
    private const val PERMISSION_REQUEST_CODE = 0x5044
    const val META_BATTERY = "com.pushdoctor.allow_battery_exemption_request"
    const val META_FSI = "com.pushdoctor.allow_full_screen_intent"
    const val META_EXACT = "com.pushdoctor.allow_exact_alarm"
    // Settings.Secure key used by Sony STAMINA mode (DontKillMyApp: dontkillmyapp.com/sony).
    private const val SONY_STAMINA = "somc.stamina_mode"
  }

  // Snapshots wait on Firebase / PackageManagerCompat futures whose callbacks
  // run on the main thread: never block the main or JS thread.
  private val executor: ExecutorService = Executors.newSingleThreadExecutor { r ->
    Thread(r, "PushDoctor").apply { isDaemon = true }
  }

  override fun getName(): String = NAME

  override fun invalidate() {
    executor.shutdownNow()
    super.invalidate()
  }

  private val ctx: Context get() = reactApplicationContext.applicationContext

  // ------------------------------------------------------------------ snapshot

  override fun getAndroidSnapshot(options: ReadableMap, promise: Promise) {
    val channelIds = Convert.toList(options.getArray("channelIds")).mapNotNull { it as? String }
    val groupIds = Convert.toList(options.getArray("channelGroupIds")).mapNotNull { it as? String }
    val exitLimit = if (options.hasKey("exitReasonsLimit")) options.getInt("exitReasonsLimit") else 50
    val includeToken = options.hasKey("includeFcmToken") && options.getBoolean("includeFcmToken")
    runInBackground(promise) {
      try {
        promise.resolve(Convert.toWritableMap(snapshot(channelIds, groupIds, exitLimit, includeToken)))
      } catch (t: Throwable) {
        promise.reject("E_SNAPSHOT", t.message, t)
      }
    }
  }

  /** execute() throws RejectedExecutionException after invalidate(): never let it reach JS. */
  private fun runInBackground(promise: Promise, block: () -> Unit) {
    try {
      executor.execute(block)
    } catch (t: Throwable) {
      promise.reject("E_INVALIDATED", "PushDoctor module was invalidated (reload?): ${t.javaClass.simpleName}", t)
    }
  }

  private fun packageInfo(): PackageInfo? = try {
    val pm = ctx.packageManager
    if (Build.VERSION.SDK_INT >= 33) {
      pm.getPackageInfo(ctx.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getPackageInfo(ctx.packageName, PackageManager.GET_PERMISSIONS)
    }
  } catch (_: Throwable) {
    null
  }

  private fun metaFlag(key: String): Boolean = try {
    val pm = ctx.packageManager
    val ai = if (Build.VERSION.SDK_INT >= 33) {
      pm.getApplicationInfo(ctx.packageName, PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA)
    }
    ai.metaData?.getBoolean(key, false) ?: false
  } catch (_: Throwable) {
    false
  }

  private fun receiverDeclared(cls: Class<*>): Boolean = try {
    val pm = ctx.packageManager
    val cn = ComponentName(ctx, cls)
    if (Build.VERSION.SDK_INT >= 33) {
      pm.getReceiverInfo(cn, PackageManager.ComponentInfoFlags.of(PackageManager.MATCH_DISABLED_COMPONENTS.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getReceiverInfo(cn, PackageManager.MATCH_DISABLED_COMPONENTS)
    }
    true
  } catch (_: PackageManager.NameNotFoundException) {
    false
  }

  private fun snapshot(
    channelIds: List<String>,
    groupIds: List<String>,
    exitLimit: Int,
    includeToken: Boolean,
  ): Map<String, Any?> {
    val sdk = Build.VERSION.SDK_INT
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    val info = packageInfo()
    val out = LinkedHashMap<String, Any?>()

    out["build"] = mapOf(
      "brand" to Build.BRAND,
      "manufacturer" to Build.MANUFACTURER,
      "model" to Build.MODEL,
      "display" to Build.DISPLAY,
      "sdkInt" to sdk,
      "release" to Build.VERSION.RELEASE,
    )
    out["packageName"] = ctx.packageName
    // Fills the dataset's {appLabel} placeholder (e.g. Xiaomi per-app battery page).
    out["appLabel"] = try {
      ctx.applicationInfo.loadLabel(ctx.packageManager).toString()
    } catch (_: Throwable) {
      ctx.packageName
    }
    out["targetSdk"] = ctx.applicationInfo.targetSdkVersion
    out["requestedPermissions"] = info?.requestedPermissions?.toList() ?: emptyList<String>()
    out["restrictedFlags"] = mapOf(
      "batteryExemptionRequest" to metaFlag(META_BATTERY),
      "fullScreenIntent" to metaFlag(META_FSI),
      "exactAlarm" to metaFlag(META_EXACT),
    )

    // https://developer.android.com/reference/androidx/core/app/NotificationManagerCompat#areNotificationsEnabled()
    out["notificationsEnabled"] = Probes.probe(1) { NotificationManagerCompat.from(ctx).areNotificationsEnabled() }
    // https://developer.android.com/reference/android/Manifest.permission#POST_NOTIFICATIONS
    out["postNotificationsGranted"] = Probes.probe(33) {
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED
    }
    // Did THIS library ever show the POST_NOTIFICATIONS dialog? (expo-modules-core keeps the same flag.)
    out["postNotificationsAsked"] = Probes.probe(33) { Store.permissionAsked(ctx, Manifest.permission.POST_NOTIFICATIONS) }
    // https://developer.android.com/reference/android/app/NotificationManager#areNotificationsPaused()
    out["notificationsPaused"] = Probes.probe(29) { nm.areNotificationsPaused() }
    // https://developer.android.com/reference/android/app/NotificationManager#getImportance()
    out["appImportance"] = Probes.probe(24) { nm.importance }

    // https://developer.android.com/reference/android/app/NotificationManager#getNotificationChannel(java.lang.String)
    out["channels"] = Probes.probe(26) {
      val ids = channelIds.ifEmpty { nm.notificationChannels.map { it.id } }
      ids.associateWith { id ->
        val ch = nm.getNotificationChannel(id)
        if (ch == null) {
          mapOf("exists" to false)
        } else {
          mapOf(
            "exists" to true,
            "importance" to ch.importance,
            "name" to ch.name?.toString(),
            "group" to ch.group,
            "canBypassDnd" to ch.canBypassDnd(),
            "lockscreenVisibility" to ch.lockscreenVisibility,
            "hasSound" to (ch.sound != null),
            "vibrates" to ch.shouldVibrate(),
            "showBadge" to ch.canShowBadge(),
          )
        }
      }
    }
    out["allChannelIds"] = Probes.probe(26) { nm.notificationChannels.map { it.id } }
    // https://developer.android.com/reference/android/app/NotificationChannelGroup#isBlocked()
    out["channelGroups"] = Probes.probe(28) {
      val wanted = LinkedHashSet<String>(groupIds)
      val ids = channelIds.ifEmpty { nm.notificationChannels.map { it.id } }
      for (id in ids) nm.getNotificationChannel(id)?.group?.let { wanted.add(it) }
      wanted.associateWith { gid ->
        val g = nm.getNotificationChannelGroup(gid)
        if (g == null) mapOf("exists" to false) else mapOf("exists" to true, "blocked" to g.isBlocked)
      }
    }

    // https://developer.android.com/reference/android/app/NotificationManager#getCurrentInterruptionFilter()
    out["interruptionFilter"] = Probes.probe(23) { nm.currentInterruptionFilter }
    // https://developer.android.com/reference/android/app/NotificationManager#isNotificationPolicyAccessGranted()
    out["notificationPolicyAccessGranted"] = Probes.probe(23) { nm.isNotificationPolicyAccessGranted }

    // https://developer.android.com/reference/android/os/PowerManager#isIgnoringBatteryOptimizations(java.lang.String)
    out["ignoringBatteryOptimizations"] = Probes.probe(23) { pm.isIgnoringBatteryOptimizations(ctx.packageName) }
    // https://developer.android.com/reference/android/os/PowerManager#isPowerSaveMode()
    out["powerSaveMode"] = Probes.probe(21) { pm.isPowerSaveMode }
    // https://developer.android.com/reference/android/os/PowerManager#isDeviceIdleMode()
    out["deviceIdleMode"] = Probes.probe(23) { pm.isDeviceIdleMode }
    // https://developer.android.com/reference/android/app/ActivityManager#isBackgroundRestricted()
    out["backgroundRestricted"] = Probes.probe(28) { am.isBackgroundRestricted }
    // https://developer.android.com/reference/android/app/usage/UsageStatsManager#getAppStandbyBucket()
    out["standbyBucket"] = Probes.probe(28) {
      (ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager).appStandbyBucket
    }
    // https://developer.android.com/reference/android/net/ConnectivityManager#getRestrictBackgroundStatus()
    // Needs ACCESS_NETWORK_STATE (declared in this library's manifest); the system
    // service enforces it although the reference page does not say so:
    // https://android.googlesource.com/platform/packages/modules/Connectivity/+/refs/tags/android-13.0.0_r1/service/src/com/android/server/ConnectivityService.java
    // (getRestrictBackgroundStatusByCaller -> enforceAccessPermission). If an app
    // removes it, Probes.probe returns {"__error": "SecurityException: ..."} -> unknown.
    out["restrictBackgroundStatus"] = Probes.probe(24) {
      (ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager).restrictBackgroundStatus
    }
    // https://developer.android.com/reference/androidx/core/content/PackageManagerCompat#getUnusedAppRestrictionsStatus(android.content.Context)
    out["unusedAppRestrictions"] = Probes.probe(1) {
      PackageManagerCompat.getUnusedAppRestrictionsStatus(ctx).get(2, TimeUnit.SECONDS)
    }

    // https://developer.android.com/reference/android/app/AlarmManager#canScheduleExactAlarms()
    out["canScheduleExactAlarms"] = Probes.probe(31) {
      (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
    }
    // https://developer.android.com/reference/android/app/NotificationManager#canUseFullScreenIntent()
    out["canUseFullScreenIntent"] = Probes.probe(34) { nm.canUseFullScreenIntent() }

    // https://developer.android.com/reference/android/app/ActivityManager#getHistoricalProcessExitReasons(java.lang.String,%20int,%20int)
    out["exitReasons"] = Probes.probe(30) {
      am.getHistoricalProcessExitReasons(ctx.packageName, 0, exitLimit).map {
        mapOf(
          "reason" to it.reason,
          "status" to it.status,
          "importance" to it.importance,
          "timestamp" to it.timestamp,
          "description" to it.description,
        )
      }
    }

    // https://developer.android.com/reference/android/provider/Settings.Global#BOOT_COUNT
    val bootCount: Int? = if (sdk >= 24) {
      try {
        Settings.Global.getInt(ctx.contentResolver, Settings.Global.BOOT_COUNT)
      } catch (_: Throwable) {
        null
      }
    } else {
      null
    }
    out["bootCount"] = when {
      sdk < 24 -> Probes.unsupported("sdk<24")
      bootCount == null -> Probes.unsupported("not-readable")
      else -> bootCount
    }
    out["boot"] = Probes.probe(1) {
      val declared = receiverDeclared(PushDoctorBootReceiver::class.java)
      var seen = Store.bootSeen(ctx)
      if (declared && seen == null && bootCount != null) {
        // First run: set a baseline; the next reboot without BOOT_COMPLETED shows up.
        Store.setBootSeen(ctx, bootCount)
        seen = null
      }
      mapOf(
        "receiverDeclared" to declared,
        "lastBootCountSeen" to seen,
        "elapsedRealtimeMs" to SystemClock.elapsedRealtime(),
      )
    }

    out["gms"] = Probes.probe(1) {
      val installed = try {
        if (Build.VERSION.SDK_INT >= 33) {
          ctx.packageManager.getPackageInfo("com.google.android.gms", PackageManager.PackageInfoFlags.of(0))
        } else {
          @Suppress("DEPRECATION")
          ctx.packageManager.getPackageInfo("com.google.android.gms", 0)
        }
        true
      } catch (_: PackageManager.NameNotFoundException) {
        false
      }
      val availability: Int? = if (GmsHolder.present()) {
        try {
          GmsHolder.availability(ctx)
        } catch (_: Throwable) {
          null
        }
      } else {
        null
      }
      mapOf("installed" to installed, "availability" to availability)
    }

    out["firebase"] = Probes.probe(1) {
      when {
        !FirebaseHolder.present() -> mapOf("present" to false, "hasToken" to null)
        !includeToken -> mapOf("present" to true, "hasToken" to null, "tokenError" to "skipped")
        else -> FirebaseHolder.tokenState(ctx, 2500)
      }
    }
    out["fcmReceiverDeclared"] = Probes.probe(1) { receiverDeclared(PushDoctorFcmReceiver::class.java) }
    out["priorityHistory"] = Probes.probe(1) { Store.priorityHistory(ctx) }
    out["sonyStaminaMode"] = if (Build.MANUFACTURER.equals("sony", ignoreCase = true)) {
      Probes.probe(1) {
        try {
          Settings.Secure.getInt(ctx.contentResolver, SONY_STAMINA)
        } catch (_: Settings.SettingNotFoundException) {
          Probes.unsupported("not-present")
        }
      }
    } else {
      Probes.unsupported("not-sony")
    }
    // https://developer.android.com/reference/android/app/ActivityManager#isLowRamDevice()
    out["lowRamDevice"] = Probes.probe(19) { am.isLowRamDevice }
    // Attestations live in the JS-side cache (readCache), not in the snapshot.
    out["attestations"] = Probes.unsupported("js-cache")
    return out
  }

  override fun getIosSnapshot(promise: Promise) {
    promise.reject("E_WRONG_PLATFORM", "getIosSnapshot is iOS only")
  }

  override fun getSystemProperties(keys: ReadableArray, promise: Promise) {
    val list = Convert.toList(keys).mapNotNull { it as? String }
    runInBackground(promise) {
      try {
        promise.resolve(Convert.toWritableMap(SystemProps.read(list)))
      } catch (t: Throwable) {
        promise.resolve(Convert.toWritableMap(emptyMap()))
      }
    }
  }

  // --------------------------------------------------------------- open intents

  private fun buildIntent(spec: Map<String, Any?>): Intent {
    val launchPackage = spec["launchPackage"] as? String
    val intent = if (launchPackage != null) {
      ctx.packageManager.getLaunchIntentForPackage(launchPackage)
        ?: throw ActivityNotFoundException("No launch intent for $launchPackage")
    } else {
      Intent()
    }
    (spec["action"] as? String)?.let { intent.action = it }
    @Suppress("UNCHECKED_CAST")
    (spec["component"] as? Map<String, Any?>)?.let {
      intent.component = ComponentName(it["package"] as String, it["class"] as String)
    }
    (spec["data"] as? String)?.let { intent.data = Uri.parse(it) }
    (spec["categories"] as? List<*>)?.forEach { c -> (c as? String)?.let { intent.addCategory(it) } }
    @Suppress("UNCHECKED_CAST")
    (spec["extras"] as? List<Map<String, Any?>>)?.let { intent.putExtras(extrasBundle(it)) }
    (spec["flags"] as? List<*>)?.forEach { f ->
      (f as? String)?.let { name ->
        try {
          intent.addFlags(Intent::class.java.getField(name).getInt(null))
        } catch (_: Throwable) {
          // unknown flag name: ignore (dataset validator rejects these)
        }
      }
    }
    return intent
  }

  private fun extrasBundle(extras: List<Map<String, Any?>>): Bundle {
    val b = Bundle()
    for (e in extras) {
      val key = e["key"] as? String ?: continue
      val v = e["value"]
      when (e["type"]) {
        "string" -> b.putString(key, v as? String)
        "boolean" -> b.putBoolean(key, v as? Boolean ?: false)
        "int" -> b.putInt(key, (v as? Number)?.toInt() ?: 0)
        "long" -> b.putLong(key, (v as? Number)?.toLong() ?: 0L)
        "string-array" -> b.putStringArray(key, (v as? List<*>)?.map { it.toString() }?.toTypedArray())
        "string-array-list" -> b.putStringArrayList(key, ArrayList((v as? List<*>)?.map { it.toString() } ?: emptyList()))
        "bundle" -> {
          @Suppress("UNCHECKED_CAST")
          b.putBundle(key, extrasBundle((v as? List<Map<String, Any?>>) ?: emptyList()))
        }
      }
    }
    return b
  }

  private fun startFrom(activity: Activity?, intent: Intent) {
    if (activity == null) {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      ctx.startActivity(intent)
    } else {
      activity.startActivity(intent)
    }
  }

  /**
   * Try candidates in order; the first that starts wins. Catches
   * ActivityNotFoundException, SecurityException (non-exported OEM
   * activities) and anything else, then moves on.
   * https://developer.android.com/reference/android/content/Context#startActivity(android.content.Intent)
   */
  override fun openIntents(intents: ReadableArray, promise: Promise) {
    val specs = Convert.toList(intents)
    val activity = reactApplicationContext.currentActivity
    val attempts = ArrayList<Map<String, Any?>>()
    var openedIndex: Int? = null
    for ((i, raw) in specs.withIndex()) {
      @Suppress("UNCHECKED_CAST")
      val spec = raw as? Map<String, Any?> ?: continue
      try {
        startFrom(activity, buildIntent(spec))
        attempts.add(mapOf("index" to i, "outcome" to "opened"))
        openedIndex = i
        break
      } catch (e: ActivityNotFoundException) {
        attempts.add(mapOf("index" to i, "outcome" to "not-found", "error" to (e.message ?: "ActivityNotFoundException")))
      } catch (e: SecurityException) {
        attempts.add(mapOf("index" to i, "outcome" to "security-exception", "error" to (e.message ?: "SecurityException")))
      } catch (t: Throwable) {
        attempts.add(mapOf("index" to i, "outcome" to "error", "error" to "${t.javaClass.simpleName}: ${t.message}"))
      }
    }
    // Spec (NativePushDoctor.ts): -1 = none opened. Never null.
    promise.resolve(Convert.toWritableMap(mapOf("openedIndex" to (openedIndex ?: -1), "attempts" to attempts)))
  }

  // ----------------------------------------------------------------- permission

  /**
   * POST_NOTIFICATIONS runtime request (Android 13+).
   * Resolves granted | denied | blocked | unavailable.
   * https://developer.android.com/develop/ui/views/notifications/notification-permission
   */
  override fun requestNotificationPermission(iosOptions: ReadableArray, promise: Promise) {
    val enabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled()
    // expo-notifications pattern: the runtime request only exists when BOTH the
    // device and the app's targetSdk are >= 33. Below that the OS prompts on the
    // first channel (target < 33) or there is only the settings switch.
    if (Build.VERSION.SDK_INT < 33 || ctx.applicationInfo.targetSdkVersion < 33) {
      promise.resolve(if (enabled) "granted" else "blocked")
      return
    }
    val perm = Manifest.permission.POST_NOTIFICATIONS
    if (ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED) {
      promise.resolve(if (enabled) "granted" else "blocked")
      return
    }
    val declared = packageInfo()?.requestedPermissions?.contains(perm) == true
    if (!declared) {
      promise.resolve("unavailable")
      return
    }
    val activity = reactApplicationContext.currentActivity
    if (activity !is PermissionAwareActivity) {
      promise.resolve("unavailable")
      return
    }
    val settled = java.util.concurrent.atomic.AtomicBoolean(false)
    // Read BEFORE this request: a first-ever denial or a dismissal shows no
    // rationale either, so "blocked" is only claimed after an earlier ask.
    val askedBefore = Store.permissionAsked(ctx, perm)
    Store.setPermissionAsked(ctx, perm)
    // ReactActivity keeps ONE PermissionListener: if another library replaces
    // ours, settle from the real permission state when the app resumes AFTER
    // the dialog. ReactContext.addLifecycleEventListener() calls onHostResume()
    // at once when the host is already RESUMED (it is, while the dialog is
    // being started), so a resume only counts after a pause was seen, and a
    // pending settle is cancelled by the next pause (dialog still showing).
    val main = android.os.Handler(android.os.Looper.getMainLooper())
    val sawPause = java.util.concurrent.atomic.AtomicBoolean(false)
    val lifecycle = object : com.facebook.react.bridge.LifecycleEventListener {
      val settleFromState = Runnable {
        reactApplicationContext.removeLifecycleEventListener(this)
        if (settled.compareAndSet(false, true)) {
          val granted = ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED
          promise.resolve(if (granted) "granted" else "denied")
        }
      }
      override fun onHostResume() {
        if (!sawPause.get() || settled.get()) return
        main.removeCallbacks(settleFromState)
        main.postDelayed(settleFromState, 1500)
      }
      override fun onHostPause() {
        sawPause.set(true)
        main.removeCallbacks(settleFromState)
      }
      override fun onHostDestroy() {
        main.removeCallbacks(settleFromState)
        reactApplicationContext.removeLifecycleEventListener(this)
        if (settled.compareAndSet(false, true)) promise.resolve("denied")
      }
    }
    val listener = PermissionListener { requestCode, _, grantResults ->
      if (requestCode != PERMISSION_REQUEST_CODE) return@PermissionListener false
      main.removeCallbacks(lifecycle.settleFromState)
      reactApplicationContext.removeLifecycleEventListener(lifecycle)
      if (!settled.compareAndSet(false, true)) return@PermissionListener true
      when {
        // Dialog dismissed without an answer (rotation, another request).
        grantResults.isEmpty() -> promise.resolve("denied")
        grantResults[0] == PackageManager.PERMISSION_GRANTED -> promise.resolve("granted")
        // No rationale after an earlier ask = "don't ask again": no dialog any more.
        askedBefore && !activity.shouldShowRequestPermissionRationale(perm) -> promise.resolve("blocked")
        else -> promise.resolve("denied")
      }
      true
    }
    activity.runOnUiThread {
      try {
        reactApplicationContext.addLifecycleEventListener(lifecycle)
        activity.requestPermissions(arrayOf(perm), PERMISSION_REQUEST_CODE, listener)
      } catch (t: Throwable) {
        reactApplicationContext.removeLifecycleEventListener(lifecycle)
        if (settled.compareAndSet(false, true)) promise.reject("E_PERMISSION", t.message, t)
      }
    }
  }

  /**
   * ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS: Play-policy restricted.
   * Only when the app opted in via the config plugin (meta-data flag) AND
   * declares REQUEST_IGNORE_BATTERY_OPTIMIZATIONS.
   * https://developer.android.com/reference/android/provider/Settings#ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS
   */
  override fun requestIgnoreBatteryOptimizations(promise: Promise) {
    val perm = Manifest.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS
    if (!metaFlag(META_BATTERY) || packageInfo()?.requestedPermissions?.contains(perm) != true) {
      promise.reject(
        "E_DISABLED_BY_CONFIG",
        "Battery exemption request is off. Enable `batteryExemptionRequest` in the config plugin (read the Play policy first)."
      )
      return
    }
    try {
      val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
      startFrom(reactApplicationContext.currentActivity, intent)
      promise.resolve(Convert.toWritableMap(mapOf("opened" to true)))
    } catch (t: Throwable) {
      promise.resolve(Convert.toWritableMap(mapOf("opened" to false, "error" to "${t.javaClass.simpleName}: ${t.message}")))
    }
  }

  override fun openIosSettings(kind: String, promise: Promise) {
    promise.reject("E_WRONG_PLATFORM", "openIosSettings is iOS only")
  }

  // --------------------------------------------------------- priority history

  override fun recordRemoteMessage(message: ReadableMap) {
    try {
      val m = Convert.toMap(message)
      val priority = (m["priority"] as? Number)?.toInt() ?: return
      val original = (m["originalPriority"] as? Number)?.toInt() ?: return
      Store.recordPriority(
        ctx,
        m["messageId"] as? String,
        priority,
        original,
        (m["sentTime"] as? Number)?.toLong() ?: 0L,
        (m["hook"] as? String) ?: "js",
      )
    } catch (_: Throwable) {
    }
  }

  override fun clearPriorityHistory(promise: Promise) {
    Store.clearPriority(ctx)
    promise.resolve(null)
  }

  // ---------------------------------------------------------------- tiny cache

  override fun readCache(key: String, promise: Promise) {
    promise.resolve(Store.read(ctx, key))
  }

  override fun writeCache(key: String, value: String, promise: Promise) {
    Store.write(ctx, key, value)
    promise.resolve(null)
  }
}
