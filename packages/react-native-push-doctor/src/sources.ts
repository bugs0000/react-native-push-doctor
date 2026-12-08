/**
 * Primary-doc sources for every item. URLs point to
 * developer.android.com, developer.apple.com and firebase.google.com.
 */
import type { ItemSource } from './contract';

const A = 'https://developer.android.com/reference/android';
const APPLE = 'https://developer.apple.com/documentation';

export const SRC = {
  areNotificationsEnabled: {
    api: 'NotificationManagerCompat.areNotificationsEnabled',
    url: 'https://developer.android.com/reference/androidx/core/app/NotificationManagerCompat#areNotificationsEnabled()',
    kind: 'api',
  },
  postNotifications: {
    api: 'Manifest.permission.POST_NOTIFICATIONS',
    url: 'https://developer.android.com/develop/ui/views/notifications/notification-permission',
    kind: 'api',
  },
  areNotificationsPaused: {
    api: 'NotificationManager.areNotificationsPaused',
    url: `${A}/app/NotificationManager#areNotificationsPaused()`,
    kind: 'api',
  },
  channelImportance: {
    api: 'NotificationManager.getNotificationChannel / NotificationChannel.getImportance',
    url: `${A}/app/NotificationChannel#getImportance()`,
    kind: 'api',
  },
  channelGroupBlocked: {
    api: 'NotificationChannelGroup.isBlocked',
    url: `${A}/app/NotificationChannelGroup#isBlocked()`,
    kind: 'api',
  },
  interruptionFilter: {
    api: 'NotificationManager.getCurrentInterruptionFilter',
    url: `${A}/app/NotificationManager#getCurrentInterruptionFilter()`,
    kind: 'api',
  },
  ignoringBatteryOptimizations: {
    api: 'PowerManager.isIgnoringBatteryOptimizations',
    url: `${A}/os/PowerManager#isIgnoringBatteryOptimizations(java.lang.String)`,
    kind: 'api',
  },
  backgroundRestricted: {
    api: 'ActivityManager.isBackgroundRestricted',
    url: `${A}/app/ActivityManager#isBackgroundRestricted()`,
    kind: 'api',
  },
  powerSaveMode: {
    api: 'PowerManager.isPowerSaveMode',
    url: `${A}/os/PowerManager#isPowerSaveMode()`,
    kind: 'api',
  },
  standbyBucket: {
    api: 'UsageStatsManager.getAppStandbyBucket',
    url: `${A}/app/usage/UsageStatsManager#getAppStandbyBucket()`,
    kind: 'api',
  },
  restrictBackground: {
    api: 'ConnectivityManager.getRestrictBackgroundStatus',
    url: `${A}/net/ConnectivityManager#getRestrictBackgroundStatus()`,
    kind: 'api',
  },
  unusedAppRestrictions: {
    api: 'PackageManagerCompat.getUnusedAppRestrictionsStatus',
    url: 'https://developer.android.com/reference/androidx/core/content/PackageManagerCompat#getUnusedAppRestrictionsStatus(android.content.Context)',
    kind: 'api',
  },
  exitReasons: {
    api: 'ActivityManager.getHistoricalProcessExitReasons',
    url: `${A}/app/ActivityManager#getHistoricalProcessExitReasons(java.lang.String,%20int,%20int)`,
    kind: 'heuristic',
  },
  bootCount: {
    api: 'Settings.Global.BOOT_COUNT + BOOT_COMPLETED receiver',
    url: `${A}/provider/Settings.Global#BOOT_COUNT`,
    kind: 'heuristic',
  },
  canScheduleExactAlarms: {
    api: 'AlarmManager.canScheduleExactAlarms',
    url: `${A}/app/AlarmManager#canScheduleExactAlarms()`,
    kind: 'api',
  },
  canUseFullScreenIntent: {
    api: 'NotificationManager.canUseFullScreenIntent',
    url: `${A}/app/NotificationManager#canUseFullScreenIntent()`,
    kind: 'api',
  },
  gms: {
    api: 'GoogleApiAvailability.isGooglePlayServicesAvailable',
    url: 'https://developers.google.com/android/reference/com/google/android/gms/common/GoogleApiAvailability#isGooglePlayServicesAvailable(android.content.Context)',
    kind: 'api',
  },
  fcmToken: {
    api: 'FirebaseMessaging.getToken',
    url: 'https://firebase.google.com/docs/reference/android/com/google/firebase/messaging/FirebaseMessaging#getToken()',
    kind: 'api',
  },
  fcmPriority: {
    api: 'RemoteMessage.getOriginalPriority / getPriority',
    url: 'https://firebase.google.com/docs/reference/android/com/google/firebase/messaging/RemoteMessage#getOriginalPriority()',
    kind: 'api',
  },
  oemDataset: {
    api: 'android-oem-settings dataset (no public API for this state)',
    url: 'https://dontkillmyapp.com/',
    kind: 'dataset',
  },
  miuiOptimization: {
    api: 'system property persist.sys.miui_optimization',
    url: 'https://github.com/getActivity/DeviceCompat',
    kind: 'heuristic',
  },
  sonyStamina: {
    api: 'Settings.Secure "somc.stamina_mode"',
    url: 'https://dontkillmyapp.com/sony',
    kind: 'heuristic',
  },
  build: {
    api: 'android.os.Build + system properties',
    url: `${A}/os/Build`,
    kind: 'api',
  },
  // iOS
  unSettings: {
    api: 'UNUserNotificationCenter.getNotificationSettings',
    url: `${APPLE}/usernotifications/unusernotificationcenter/getnotificationsettings(completionhandler:)`,
    kind: 'api',
  },
  authorizationStatus: {
    api: 'UNNotificationSettings.authorizationStatus',
    url: `${APPLE}/usernotifications/unnotificationsettings/authorizationstatus`,
    kind: 'api',
  },
  alertSetting: {
    api: 'UNNotificationSettings.alertSetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/alertsetting`,
    kind: 'api',
  },
  alertStyle: {
    api: 'UNNotificationSettings.alertStyle',
    url: `${APPLE}/usernotifications/unnotificationsettings/alertstyle`,
    kind: 'api',
  },
  soundSetting: {
    api: 'UNNotificationSettings.soundSetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/soundsetting`,
    kind: 'api',
  },
  badgeSetting: {
    api: 'UNNotificationSettings.badgeSetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/badgesetting`,
    kind: 'api',
  },
  lockScreenSetting: {
    api: 'UNNotificationSettings.lockScreenSetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/lockscreensetting`,
    kind: 'api',
  },
  notificationCenterSetting: {
    api: 'UNNotificationSettings.notificationCenterSetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/notificationcentersetting`,
    kind: 'api',
  },
  timeSensitiveSetting: {
    api: 'UNNotificationSettings.timeSensitiveSetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/timesensitivesetting`,
    kind: 'api',
  },
  criticalAlertSetting: {
    api: 'UNNotificationSettings.criticalAlertSetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/criticalalertsetting`,
    kind: 'api',
  },
  scheduledDeliverySetting: {
    api: 'UNNotificationSettings.scheduledDeliverySetting',
    url: `${APPLE}/usernotifications/unnotificationsettings/scheduleddeliverysetting`,
    kind: 'api',
  },
  backgroundRefreshStatus: {
    api: 'UIApplication.backgroundRefreshStatus',
    url: `${APPLE}/uikit/uiapplication/backgroundrefreshstatus`,
    kind: 'api',
  },
  lowPowerMode: {
    api: 'ProcessInfo.isLowPowerModeEnabled',
    url: `${APPLE}/foundation/processinfo/islowpowermodeenabled`,
    kind: 'api',
  },
  focusStatus: {
    api: 'INFocusStatusCenter.focusStatus.isFocused',
    url: `${APPLE}/intents/infocusstatuscenter`,
    kind: 'api',
  },
  apnsRegistered: {
    api: 'UIApplication.isRegisteredForRemoteNotifications',
    url: `${APPLE}/uikit/uiapplication/isregisteredforremotenotifications`,
    kind: 'api',
  },
  iosDevice: {
    api: 'UIDevice / ProcessInfo',
    url: `${APPLE}/uikit/uidevice`,
    kind: 'api',
  },
} satisfies Record<string, ItemSource>;
