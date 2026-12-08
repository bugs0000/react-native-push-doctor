import type { AndroidSnapshot } from '../../android/snapshot';
import type { IosSnapshot } from '../../ios/snapshot';

/** A healthy Pixel on Android 16 (API 36). */
export function healthyAndroid(
  over: Partial<AndroidSnapshot> = {}
): AndroidSnapshot {
  return {
    build: {
      brand: 'google',
      manufacturer: 'Google',
      model: 'Pixel 9',
      display: 'BP2A',
      sdkInt: 36,
      release: '16',
    },
    packageName: 'com.pushdoctor.example',
    targetSdk: 36,
    requestedPermissions: [
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.INTERNET',
    ],
    restrictedFlags: {
      batteryExemptionRequest: false,
      fullScreenIntent: false,
      exactAlarm: false,
    },
    notificationsEnabled: true,
    postNotificationsGranted: true,
    notificationsPaused: false,
    appImportance: 3,
    channels: {
      messages: { exists: true, importance: 4, name: 'Messages', group: null },
    },
    allChannelIds: ['messages'],
    channelGroups: {},
    interruptionFilter: 1,
    notificationPolicyAccessGranted: false,
    ignoringBatteryOptimizations: true,
    powerSaveMode: false,
    deviceIdleMode: false,
    backgroundRestricted: false,
    standbyBucket: 10,
    restrictBackgroundStatus: 1,
    unusedAppRestrictions: 2,
    canScheduleExactAlarms: { __unsupported: 'not declared' },
    canUseFullScreenIntent: true,
    exitReasons: [],
    bootCount: 12,
    boot: {
      receiverDeclared: false,
      lastBootCountSeen: null,
      elapsedRealtimeMs: 3_600_000,
    },
    gms: { installed: true, availability: 0 },
    firebase: { present: false, hasToken: null },
    fcmReceiverDeclared: false,
    priorityHistory: [],
    sonyStaminaMode: { __unsupported: 'not sony' },
    lowRamDevice: false,
    attestations: {},
    ...over,
  };
}

/** A Redmi on HyperOS 2 with typical problems. */
export function troubledXiaomi(
  over: Partial<AndroidSnapshot> = {}
): AndroidSnapshot {
  return healthyAndroid({
    build: {
      brand: 'Redmi',
      manufacturer: 'Xiaomi',
      model: '23090RA98G',
      display: 'OS2.0.105',
      sdkInt: 34,
      release: '14',
    },
    ignoringBatteryOptimizations: false,
    backgroundRestricted: false,
    channels: {
      messages: { exists: true, importance: 3, name: 'Messages', group: null },
      calls: { exists: true, importance: 0, name: 'Calls', group: 'g1' },
    },
    channelGroups: { g1: { exists: true, blocked: false } },
    standbyBucket: 40,
    priorityHistory: [
      { priority: 1, originalPriority: 1, receivedAt: 1, hook: 'rnfb' },
      { priority: 2, originalPriority: 1, receivedAt: 2, hook: 'rnfb' },
      { priority: 2, originalPriority: 2, receivedAt: 3, hook: 'rnfb' },
    ],
    ...over,
  });
}

export const HYPEROS_PROPS = {
  'ro.mi.os.version.name': 'OS2.0',
  'ro.miui.ui.version.name': 'V816',
  'ro.miui.build.region': 'global',
  'persist.sys.miui_optimization': 'true',
};

export function healthyIos(over: Partial<IosSnapshot> = {}): IosSnapshot {
  return {
    device: { model: 'iPhone', systemName: 'iOS', systemVersion: '18.2' },
    bundleId: 'com.pushdoctor.example',
    settings: {
      authorizationStatus: 2,
      alertSetting: 2,
      soundSetting: 2,
      badgeSetting: 2,
      lockScreenSetting: 2,
      notificationCenterSetting: 2,
      carPlaySetting: 0,
      alertStyle: 1,
      criticalAlertSetting: 0,
      timeSensitiveSetting: 2,
      scheduledDeliverySetting: 1,
      providesAppNotificationSettings: false,
    },
    backgroundRefreshStatus: 2,
    lowPowerMode: false,
    focus: { authorized: false, isFocused: null },
    registeredForRemoteNotifications: true,
    entitlements: { apsEnvironment: 'development' },
    attestations: {},
    ...over,
  };
}
