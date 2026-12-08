package com.pushdoctor.miui.core

/**
 * One way to open a settings screen. `{package}` and `{label}` placeholders in data / extras are
 * replaced with the app's package name and label at launch time.
 */
data class IntentCandidate(
  val id: String,
  val action: String? = null,
  val pkg: String? = null,
  val cls: String? = null,
  val data: String? = null,
  val categories: List<String> = emptyList(),
  val extras: Map<String, String> = emptyMap(),
  /** Where this entry comes from (URL). Every built-in entry has one (rule R6). */
  val source: String = "",
)

enum class SettingsTarget(val wire: String) {
  AUTOSTART("autostart"),
  BATTERY_SAVER("batterySaver"),
  APP_DETAILS("appDetails"),
  ;

  companion object {
    fun fromWire(s: String?): SettingsTarget? = entries.firstOrNull { it.wire == s }
  }
}

/**
 * Built-in candidates, ordered most specific first. None is marked "verified" (verified means opened
 * on a real device, and no MIUI/HyperOS device was available). The list is a fallback: callers can pass candidates from the
 * android-oem-settings dataset instead.
 */
object SettingsCandidates {
  private const val SEC = "com.miui.securitycenter"
  private const val PK = "com.miui.powerkeeper"
  const val ACTION_APP_DETAILS = "android.settings.APPLICATION_DETAILS_SETTINGS"
  const val CATEGORY_DEFAULT = "android.intent.category.DEFAULT"
  private const val SRC_AUTOSTARTER = "https://github.com/judemanutd/AutoStarter/blob/master/autostarter/src/main/java/com/judemanutd/autostarter/AutoStartPermissionHelper.kt"
  private const val SRC_DBO = "https://github.com/pvsvamsi/Disable-Battery-Optimizations/blob/master/android/src/main/java/in/jvapps/disable_battery_optimization/devices/Xiaomi.java"
  private const val SRC_XXP = "https://github.com/getActivity/XXPermissions/blob/master/library/src/main/java/com/hjq/permissions/tools/PermissionSettingPage.java"
  private const val SRC_AOSP_DETAILS = "https://developer.android.com/reference/android/provider/Settings#ACTION_APPLICATION_DETAILS_SETTINGS"
  private const val SRC_BG = "https://github.com/ivangonzalezg/react-native-background-guardian/blob/main/android/src/main/java/com/backgroundguardian/BackgroundGuardianModule.kt"

  val appDetails = IntentCandidate(
    id = "aosp.app_details",
    action = ACTION_APP_DETAILS,
    data = "package:{package}",
    source = SRC_AOSP_DETAILS,
  )

  val securityCenterHome = IntentCandidate(
    id = "miui.security_center.launch",
    pkg = SEC,
    action = "miui.intent.action.SECURITY_CENTER",
    source = SRC_XXP,
  )

  val autostart: List<IntentCandidate> = listOf(
    IntentCandidate(
      id = "miui.autostart.management",
      pkg = SEC,
      cls = "com.miui.permcenter.autostart.AutoStartManagementActivity",
      source = SRC_AUTOSTARTER,
    ),
    IntentCandidate(
      id = "miui.autostart.action",
      action = "miui.intent.action.OP_AUTO_START",
      categories = listOf(CATEGORY_DEFAULT),
      source = SRC_DBO,
    ),
    IntentCandidate(
      id = "miui.permissions.editor",
      action = "miui.intent.action.APP_PERM_EDITOR",
      pkg = SEC,
      extras = mapOf("extra_pkgname" to "{package}"),
      source = SRC_XXP,
    ),
    appDetails,
    securityCenterHome,
  )

  val batterySaver: List<IntentCandidate> = listOf(
    IntentCandidate(
      id = "miui.powerkeeper.hidden_apps_config",
      pkg = PK,
      cls = "com.miui.powerkeeper.ui.HiddenAppsConfigActivity",
      extras = mapOf("package_name" to "{package}", "package_label" to "{label}"),
      source = SRC_DBO,
    ),
    IntentCandidate(
      id = "miui.powerkeeper.hide_mode_list",
      action = "miui.intent.action.POWER_HIDE_MODE_APP_LIST",
      categories = listOf(CATEGORY_DEFAULT),
      source = SRC_DBO,
    ),
    IntentCandidate(
      id = "miui.powercenter.settings",
      pkg = SEC,
      cls = "com.miui.powercenter.PowerSettings",
      source = SRC_BG,
    ),
    appDetails,
  )

  fun forTarget(target: SettingsTarget): List<IntentCandidate> =
    when (target) {
      SettingsTarget.AUTOSTART -> autostart
      SettingsTarget.BATTERY_SAVER -> batterySaver
      SettingsTarget.APP_DETAILS -> listOf(appDetails)
    }

  fun fill(template: String, packageName: String, label: String): String =
    template.replace("{package}", packageName).replace("{label}", label)
}

/**
 * try-open -> catch -> next candidate (DECISIONS.md: never pre-check with resolveActivity only).
 * `start` builds and starts the real Intent; it throws on failure.
 */
object SettingsOpener {
  data class Attempt(val id: String, val outcome: String, val detail: String)

  data class Result(val opened: Boolean, val openedId: String?, val attempts: List<Attempt>)

  fun open(candidates: List<IntentCandidate>, start: (IntentCandidate) -> Unit): Result {
    val attempts = mutableListOf<Attempt>()
    for (c in candidates) {
      try {
        start(c)
        attempts.add(Attempt(c.id, "opened", ""))
        return Result(true, c.id, attempts)
      } catch (t: Throwable) {
        attempts.add(Attempt(c.id, classify(t), "${t.javaClass.simpleName}: ${t.message ?: ""}".take(160)))
      }
    }
    return Result(false, null, attempts)
  }

  /** Classify by class name so the logic stays JVM-testable without android.jar. */
  fun classify(t: Throwable): String {
    var c: Throwable? = t
    while (c != null) {
      when (c.javaClass.name) {
        "android.content.ActivityNotFoundException" -> return "not_found"
        "java.lang.SecurityException" -> return "security"
      }
      if (c is SecurityException) return "security"
      c = c.cause
    }
    return "error"
  }
}
