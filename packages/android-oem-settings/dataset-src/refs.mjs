/**
 * Source registry for the dataset generator.
 *
 * Every candidate cites one or more of these. The generator resolves a
 * `needle` (the exact string as written in the source file) to a line number
 * and emits a pinned permalink: https://github.com/<repo>/blob/<sha>/<path>#L<n>.
 * Resolving the needle also PROVES the string exists in that file, so a typo
 * in our data cannot hide behind a citation.
 *
 * `local` is relative to REFS_DIR (reference clones, default ../../../../refs)
 * or EXT_DIR (single files fetched with `gh api`, kept outside the repo
 * because several are GPL/AGPL: we cite facts, we never copy code).
 * When a file is not available locally, the generator falls back to
 * source-lines.lock.json (committed), so CI can rebuild without the clones.
 *
 * License column: facts (component names, actions) are not copyrightable; we
 * copy no code from any of these.
 */

export const RETRIEVED = '2026-12-07';

/** @type {Record<string, {name: string, repo: string, sha: string, path: string, root: 'refs'|'ext', local: string, license: string, lineage?: string}>} */
export const FILES = {
  AS: {
    name: 'AutoStarter (judemanutd)',
    repo: 'judemanutd/AutoStarter',
    sha: 'ea5fca55457facb6f97555e20dcd231b39c6995e',
    path: 'autostarter/src/main/java/com/judemanutd/autostarter/AutoStartPermissionHelper.kt',
    root: 'refs',
    local: 'AutoStarter/autostarter/src/main/java/com/judemanutd/autostarter/AutoStartPermissionHelper.kt',
    license: 'MIT',
    lineage: 'AS',
  },
  NK: {
    name: 'react-native-notify-kit (marcocrupi)',
    repo: 'marcocrupi/react-native-notify-kit',
    sha: 'a44a8c7ae33f97509112bbb5f49a970b50195344',
    path: 'packages/react-native/android/src/main/java/app/notifee/core/utility/PowerManagerUtils.java',
    root: 'refs',
    local:
      'react-native-notify-kit/packages/react-native/android/src/main/java/app/notifee/core/utility/PowerManagerUtils.java',
    license: 'Apache-2.0',
    lineage: 'AS',
  },
  NF: {
    name: 'notifee (invertase, archived)',
    repo: 'invertase/notifee',
    sha: '2a5c19ab6beda3d03b32912e2bbdd0d73f9de8a6',
    path: 'android/src/main/java/app/notifee/core/utility/PowerManagerUtils.java',
    root: 'refs',
    local: 'notifee/android/src/main/java/app/notifee/core/utility/PowerManagerUtils.java',
    license: 'Apache-2.0',
    lineage: 'AS',
  },
  BG: {
    name: 'react-native-background-guardian (ivangonzalezg)',
    repo: 'ivangonzalezg/react-native-background-guardian',
    sha: '6fb5f89780c802704d9d08f97cb2df9c4db1c0c1',
    path: 'android/src/main/java/com/backgroundguardian/BackgroundGuardianModule.kt',
    root: 'refs',
    local:
      'react-native-background-guardian/android/src/main/java/com/backgroundguardian/BackgroundGuardianModule.kt',
    license: 'MIT',
    lineage: 'AS+DBO',
  },
  SQ: {
    name: 'capacitor-dont-kill-my-app (squareetlabs)',
    repo: 'squareetlabs/capacitor-dont-kill-my-app',
    sha: '3830dd94735b421bddc370a9deed356b6d9556ec',
    path: 'android/src/main/java/com/squareetlabs/capacitor/dontkillmyapp/DontKillMyApp.java',
    root: 'refs',
    local:
      'capacitor-dont-kill-my-app/android/src/main/java/com/squareetlabs/capacitor/dontkillmyapp/DontKillMyApp.java',
    license: 'MIT',
    lineage: 'AS',
  },
  ASF: {
    name: 'auto_start_flutter (seena98)',
    repo: 'seena98/auto_start_flutter',
    sha: '9aaa80ef020d7faea46f4686ff6af8e5a5b7f9c2',
    path: 'android/src/main/kotlin/co/techFlow/auto_start_flutter/AutoStartIntents.kt',
    root: 'refs',
    local: 'auto_start_flutter/android/src/main/kotlin/co/techFlow/auto_start_flutter/AutoStartIntents.kt',
    license: 'MIT',
    lineage: 'ASF',
  },
  ...Object.fromEntries(
    ['Asus', 'HTC', 'Huawei', 'Letv', 'Meizu', 'OnePlus', 'Oppo', 'Samsung', 'Vivo', 'Xiaomi', 'ZTE'].map(
      (d) => [
        `DBO_${d}`,
        {
          name: `Disable-Battery-Optimizations (pvsvamsi) ${d}.java`,
          repo: 'pvsvamsi/Disable-Battery-Optimizations',
          sha: '477ec4c838b9c235d6178b92bf1e0033feaed5fd',
          path: `android/src/main/java/in/jvapps/disable_battery_optimization/devices/${d}.java`,
          root: 'refs',
          local: `Disable-Battery-Optimizations/android/src/main/java/in/jvapps/disable_battery_optimization/devices/${d}.java`,
          license: 'MIT',
          lineage: 'DBO',
        },
      ]
    )
  ),
  XX_PAGE: {
    name: 'XXPermissions (getActivity) PermissionSettingPage.java',
    repo: 'getActivity/XXPermissions',
    sha: '7c125cb696998efb3562443df991266217288848',
    path: 'library/src/main/java/com/hjq/permissions/tools/PermissionSettingPage.java',
    root: 'refs',
    local: 'XXPermissions/library/src/main/java/com/hjq/permissions/tools/PermissionSettingPage.java',
    license: 'Apache-2.0',
    lineage: 'XX',
  },
  XX_BATT: {
    name: 'XXPermissions (getActivity) RequestIgnoreBatteryOptimizationsPermission.java',
    repo: 'getActivity/XXPermissions',
    sha: '7c125cb696998efb3562443df991266217288848',
    path: 'library/src/main/java/com/hjq/permissions/permission/special/RequestIgnoreBatteryOptimizationsPermission.java',
    root: 'refs',
    local:
      'XXPermissions/library/src/main/java/com/hjq/permissions/permission/special/RequestIgnoreBatteryOptimizationsPermission.java',
    license: 'Apache-2.0',
    lineage: 'XX',
  },
  XX_FSI: {
    name: 'XXPermissions (getActivity) UseFullScreenIntentPermission.java',
    repo: 'getActivity/XXPermissions',
    sha: '7c125cb696998efb3562443df991266217288848',
    path: 'library/src/main/java/com/hjq/permissions/permission/special/UseFullScreenIntentPermission.java',
    root: 'refs',
    local:
      'XXPermissions/library/src/main/java/com/hjq/permissions/permission/special/UseFullScreenIntentPermission.java',
    license: 'Apache-2.0',
    lineage: 'XX',
  },
  XX_ALARM: {
    name: 'XXPermissions (getActivity) ScheduleExactAlarmPermission.java',
    repo: 'getActivity/XXPermissions',
    sha: '7c125cb696998efb3562443df991266217288848',
    path: 'library/src/main/java/com/hjq/permissions/permission/special/ScheduleExactAlarmPermission.java',
    root: 'refs',
    local:
      'XXPermissions/library/src/main/java/com/hjq/permissions/permission/special/ScheduleExactAlarmPermission.java',
    license: 'Apache-2.0',
    lineage: 'XX',
  },
  XX_DND: {
    name: 'XXPermissions (getActivity) AccessNotificationPolicyPermission.java',
    repo: 'getActivity/XXPermissions',
    sha: '7c125cb696998efb3562443df991266217288848',
    path: 'library/src/main/java/com/hjq/permissions/permission/special/AccessNotificationPolicyPermission.java',
    root: 'refs',
    local:
      'XXPermissions/library/src/main/java/com/hjq/permissions/permission/special/AccessNotificationPolicyPermission.java',
    license: 'Apache-2.0',
    lineage: 'XX',
  },
  XX_OVERLAY: {
    name: 'XXPermissions (getActivity) SystemAlertWindowPermission.java',
    repo: 'getActivity/XXPermissions',
    sha: '7c125cb696998efb3562443df991266217288848',
    path: 'library/src/main/java/com/hjq/permissions/permission/special/SystemAlertWindowPermission.java',
    root: 'refs',
    local:
      'XXPermissions/library/src/main/java/com/hjq/permissions/permission/special/SystemAlertWindowPermission.java',
    license: 'Apache-2.0',
    lineage: 'XX',
  },
  XX_NOTIF: {
    name: 'XXPermissions (getActivity) NotificationServicePermission.java',
    repo: 'getActivity/XXPermissions',
    sha: '7c125cb696998efb3562443df991266217288848',
    path: 'library/src/main/java/com/hjq/permissions/permission/special/NotificationServicePermission.java',
    root: 'refs',
    local:
      'XXPermissions/library/src/main/java/com/hjq/permissions/permission/special/NotificationServicePermission.java',
    license: 'Apache-2.0',
    lineage: 'XX',
  },
  ...Object.fromEntries(
    [
      'asus', 'blackview', 'general', 'google', 'htc', 'huawei', 'lenovo', 'meizu', 'motorola', 'nokia',
      'oneplus', 'oppo', 'realme', 'samsung', 'sony', 'tecno', 'ulefone', 'unihertz', 'vivo', 'wiko', 'xiaomi',
    ].flatMap((v) => [
      [
        `DKMA_${v}`,
        {
          name: `dontkillmyapp.com ${v} (CC-BY-4.0)`,
          repo: 'urbandroid-team/dont-kill-my-app',
          sha: '3616bc8b3b6b3910ac204e107ff0dfd6064f877c',
          path: `_vendors-content/${v}/user.md`,
          root: 'refs',
          local: `dont-kill-my-app/_vendors-content/${v}/user.md`,
          license: 'CC-BY-4.0',
          lineage: 'DKMA',
        },
      ],
      [
        `DKMADEV_${v}`,
        {
          name: `dontkillmyapp.com ${v} developer notes (CC-BY-4.0)`,
          repo: 'urbandroid-team/dont-kill-my-app',
          sha: '3616bc8b3b6b3910ac204e107ff0dfd6064f877c',
          path: `_vendors-content/${v}/dev.md`,
          root: 'refs',
          local: `dont-kill-my-app/_vendors-content/${v}/dev.md`,
          license: 'CC-BY-4.0',
          lineage: 'DKMA',
        },
      ],
    ])
  ),
  LEGADO: {
    name: 'legado-with-MD3 BatteryOptimizationUtils.kt (fact only, GPL-3.0 repo)',
    repo: 'HapeLee/legado-with-MD3',
    sha: 'e4e2580be5902657727f321a47e70951df2a9aaa',
    path: 'app/src/main/java/io/legado/app/utils/BatteryOptimizationUtils.kt',
    root: 'refs',
    local: 'legado-with-MD3/app/src/main/java/io/legado/app/utils/BatteryOptimizationUtils.kt',
    license: 'GPL-3.0',
    lineage: 'LEGADO',
  },
  // ---- single files fetched with `gh api` on 2026-12-07 (EXT_DIR) ----
  THREEMA: {
    name: 'threema-android PowermanagerUtil.java (fact only, AGPL-3.0 repo)',
    repo: 'threema-ch/threema-android',
    sha: 'ef1138b6453cdeeee705f0b4dedcb3f12d907da2',
    path: 'app/src/main/java/ch/threema/app/utils/PowermanagerUtil.java',
    root: 'ext',
    local: 'threema.java',
    license: 'AGPL-3.0',
    lineage: 'THREEMA',
  },
  TRACCAR: {
    name: 'traccar-client-android BatteryOptimizationHelper.kt',
    repo: 'traccar/traccar-client-android',
    sha: '3e8ba9a603e73ea5d64319de778a923bb514e79b',
    path: 'app/src/main/java/org/traccar/client/BatteryOptimizationHelper.kt',
    root: 'ext',
    local: 'traccar.kt',
    license: 'Apache-2.0',
    lineage: 'AS',
  },
  SHIZAKO: {
    name: 'Shizako VendorBackgroundSettings.kt',
    repo: 'cr1437/Shizako',
    sha: '31fe0a48f1073249df3f1778c53a9e44e544bf65',
    path: 'manager/src/main/java/moe/shizuku/manager/setup/VendorBackgroundSettings.kt',
    root: 'ext',
    local: 'shizako.kt',
    license: 'Apache-2.0',
    lineage: 'SHIZAKO',
  },
  XBLOCKER: {
    name: 'XBlocker OemSettings.kt',
    repo: 'bileizhen/XBlocker',
    sha: 'c513224b6b5ce9d006da2b5bd009cb978b76ccc3',
    path: 'app/src/main/java/io/github/xblocker/data/OemSettings.kt',
    root: 'ext',
    local: 'xblocker.kt',
    license: 'MIT',
    lineage: 'XBLOCKER',
  },
  NECTAR: {
    name: 'nectarlink BackgroundAccess.kt (fact only, licence not asserted)',
    repo: 'thtbee/nectarlink',
    sha: 'eb29730a21da529c34c3874163a12d437b8cd344',
    path: 'android/app/src/main/kotlin/app/nectarlink/android/core/BackgroundAccess.kt',
    root: 'ext',
    local: 'nectar.kt',
    license: 'NOASSERTION',
    lineage: 'NECTAR',
  },
  OPLUS_MANIFEST: {
    name: 'ColorOS com.oplus.battery 1.2.5 manifest dump (aapt, Android 15 build)',
    repo: 'pepetercha/confund',
    sha: '5ffdbfbe0ebd986ab9a6b119e818efc2a0c2bb71',
    path: 'manifests/Battery.apk.manifest.txt',
    root: 'ext',
    local: 'oplusbattery.txt',
    license: 'Apache-2.0',
    lineage: 'MANIFEST',
  },
  MPMAN: {
    name: 'MP-Manager AutostartUtil.java (fact only, GPL-3.0 repo)',
    repo: 'AbdurazaaqMohammed/MP-Manager',
    sha: 'd212ac0a7bf7d85a69e623a9bb0909e0a66920a9',
    path: 'app/src/main/java/io/github/ratul/topactivity/utils/AutostartUtil.java',
    root: 'ext',
    local: 'mpman.java',
    license: 'GPL-3.0',
    lineage: 'MPMAN',
  },
  PANO: {
    name: 'pano-scrobbler AndroidStuff.kt (fact only, GPL-3.0 repo)',
    repo: 'kawaiiDango/pano-scrobbler',
    sha: '363909272f28bfec599ba36c16038018b0962a18',
    path: 'composeApp/src/androidMain/kotlin/com/arn/scrobble/utils/AndroidStuff.kt',
    root: 'ext',
    local: 'pano.kt',
    license: 'GPL-3.0',
    lineage: 'PANO',
  },
  PIBOLT: {
    name: 'Pi-Bolt OemSetup.kt',
    repo: 'opensec-git/Pi-Bolt',
    sha: 'f9021c8d50d3d3aac105a1452db561f3fd912609',
    path: 'android/app/src/main/kotlin/opensec/pibolt/app/background/OemSetup.kt',
    root: 'ext',
    local: 'pibolt.kt',
    license: 'MIT',
    lineage: 'PIBOLT',
  },
  LIFEDASH: {
    name: 'life-dashboard-companion-app OemBattery.kt',
    repo: 'owen282000/life-dashboard-companion-app',
    sha: '6681bb4caa3c878ad8c2a7891364dc378d2ceb48',
    path: 'app/src/main/java/com/owen282000/lifedashboard/screens/OemBattery.kt',
    root: 'ext',
    local: 'lifedash.kt',
    license: 'MIT',
    lineage: 'LIFEDASH',
  },
  DXS: {
    name: 'AlarmAndJob SumsungData.java (fact only, no licence)',
    repo: 'dxsdyhm/AlarmAndJob',
    sha: 'f9811ddb4133fd520fe56bb0d71737fd61f701e9',
    path: 'autostart/src/main/java/com/dxs/autostart/utils/data/SumsungData.java',
    root: 'ext',
    local: 'dxs-samsung.java',
    license: 'NOASSERTION',
    lineage: 'DXS',
  },
  SZKOLNY: {
    name: 'szkolny-android AppManagerIntentList.kt (fact only, GPL-3.0 repo)',
    repo: 'szkolny-eu/szkolny-android',
    sha: '14cd548dffb3fbd2c5bb369ae84012e855425b25',
    path: 'app/src/main/java/pl/szczodrzynski/edziennik/utils/AppManagerIntentList.kt',
    root: 'ext',
    local: 'szkolny.kt',
    license: 'GPL-3.0',
    lineage: 'SZKOLNY',
  },
};

/** Sources that are web pages / docs / issues (no line resolution). */
export const PAGES = {
  ASF_ISSUE_30: {
    name: 'auto_start_flutter issue #30 (OnePlus Ace, adb dumpsys)',
    url: 'https://github.com/seena98/auto_start_flutter/issues/30',
  },
  AS_ISSUE_84: {
    name: 'AutoStarter issue #84 (Huawei SecurityException USE_COMPONENT)',
    url: 'https://github.com/judemanutd/AutoStarter/issues/84',
  },
  AS_ISSUE_76: {
    name: 'AutoStarter issue #76 (Huawei SecurityException)',
    url: 'https://github.com/judemanutd/AutoStarter/issues/76',
  },
  AS_ISSUE_86: {
    name: 'AutoStarter issue #86 (Samsung: opens Sleeping apps, not Never sleeping apps)',
    url: 'https://github.com/judemanutd/AutoStarter/issues/86',
  },
  AS_ISSUE_87: {
    name: 'AutoStarter issue #87 (OnePlus Android 11 ChainLaunchAppListActivity; title only)',
    url: 'https://github.com/judemanutd/AutoStarter/issues/87',
  },
  AS_ISSUE_67: {
    name: 'AutoStarter issue #67 (OnePlus Android 11; title only)',
    url: 'https://github.com/judemanutd/AutoStarter/issues/67',
  },
  AS_ISSUE_78: {
    name: 'AutoStarter issue #78 (Zenfone 6; title only)',
    url: 'https://github.com/judemanutd/AutoStarter/issues/78',
  },
  NF_ISSUE_480: {
    name: 'notifee issue #480 (Samsung S9: never-sleeping list and Doze whitelist toggle together)',
    url: 'https://github.com/invertase/notifee/issues/480',
  },
  NF_ISSUE_1061: {
    name: 'notifee issue #1061 (Android 14+: Optimized vs Unrestricted)',
    url: 'https://github.com/invertase/notifee/issues/1061',
  },
  OPPO_DOC_12983: {
    name: 'OPPO Open Platform developer doc 12983 (ColorOS permission page jump)',
    url: 'https://open.oppomobile.com/new/developmentDoc/info?id=12983',
  },
  XIAOMI_FORUM_AUTOSTART: {
    name: 'Xiaomi community: enable Autostart (linked from dontkillmyapp.com/xiaomi)',
    url: 'https://in.c.mi.com/thread-253478-1-0.html',
  },
  ANDROID_SETTINGS: {
    name: 'developer.android.com Settings reference',
    url: 'https://developer.android.com/reference/android/provider/Settings',
  },
  ANDROID_DOZE: {
    name: 'developer.android.com Optimize for Doze and App Standby',
    url: 'https://developer.android.com/training/monitoring-device-state/doze-standby',
  },
  ANDROID_14_FSI: {
    name: 'developer.android.com Android 14 behavior changes (full-screen intent)',
    url: 'https://developer.android.com/about/versions/14/behavior-changes-14',
  },
  ANDROID_EXACT_ALARM: {
    name: 'developer.android.com Schedule exact alarms',
    url: 'https://developer.android.com/about/versions/14/changes/schedule-exact-alarms',
  },
  ANDROID_INTENT: {
    name: 'developer.android.com Intent reference',
    url: 'https://developer.android.com/reference/android/content/Intent',
  },
  ANDROIDX_UNUSED: {
    name: 'developer.android.com IntentCompat.createManageUnusedAppRestrictionsIntent',
    url: 'https://developer.android.com/reference/androidx/core/content/IntentCompat',
  },
  ANDROID_DATA_SAVER: {
    name: 'developer.android.com Optimize network data usage (Data Saver)',
    url: 'https://developer.android.com/develop/connectivity/network-ops/data-saver',
  },
};
