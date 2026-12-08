/** Raw iOS snapshot returned by PushDoctor.getIosSnapshot. */
import type { Probe } from '../probe';

/** UNAuthorizationStatus raw values */
export const IOS_AUTH = {
  0: 'notDetermined',
  1: 'denied',
  2: 'authorized',
  3: 'provisional',
  4: 'ephemeral',
} as const;
/** UNNotificationSetting raw values */
export const IOS_SETTING = {
  0: 'notSupported',
  1: 'disabled',
  2: 'enabled',
} as const;
/** UIBackgroundRefreshStatus raw values */
export const IOS_BG_REFRESH = {
  0: 'restricted',
  1: 'denied',
  2: 'available',
} as const;

export interface IosSnapshot {
  device: { model: string; systemName: string; systemVersion: string };
  bundleId: string;
  settings: Probe<{
    authorizationStatus: number;
    alertSetting: number;
    soundSetting: number;
    badgeSetting: number;
    lockScreenSetting: number;
    notificationCenterSetting: number;
    carPlaySetting: number;
    alertStyle: number;
    showPreviewsSetting?: number;
    criticalAlertSetting?: number;
    announcementSetting?: number;
    providesAppNotificationSettings?: boolean;
    timeSensitiveSetting?: number;
    scheduledDeliverySetting?: number;
    directMessagesSetting?: number;
  }>;
  backgroundRefreshStatus: Probe<number>;
  lowPowerMode: Probe<boolean>;
  /** null = Focus status not authorized / not available (never prompts). */
  focus: Probe<{ authorized: boolean; isFocused: boolean | null }>;
  registeredForRemoteNotifications: Probe<boolean>;
  /** From the app's entitlements (Info / provisioning, if readable). */
  entitlements: Probe<{
    apsEnvironment?: string | null;
    timeSensitive?: boolean | null;
  }>;
  attestations: Probe<Record<string, { value: boolean; at: string }>>;
}
