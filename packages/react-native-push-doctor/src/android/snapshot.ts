/** Raw Android snapshot returned by PushDoctorModule.getAndroidSnapshot. */
import type { Probe } from '../probe';

export interface AndroidChannelInfo {
  exists: boolean;
  importance?: number;
  name?: string;
  group?: string | null;
  canBypassDnd?: boolean;
  lockscreenVisibility?: number;
  hasSound?: boolean;
  vibrates?: boolean;
  showBadge?: boolean;
}

export interface AndroidExitInfo {
  reason: number;
  status: number;
  importance: number;
  timestamp: number;
  description: string | null;
}

export interface PriorityRecord {
  messageId?: string | null;
  priority: number;
  originalPriority: number;
  sentTime?: number;
  receivedAt: number;
  hook: string;
}

export interface AndroidSnapshot {
  build: {
    brand: string;
    manufacturer: string;
    model: string;
    display: string;
    sdkInt: number;
    release: string;
  };
  packageName: string;
  /** App display label (fills {appLabel}). */
  appLabel?: string;
  targetSdk: number;
  requestedPermissions: string[];
  restrictedFlags: {
    batteryExemptionRequest: boolean;
    fullScreenIntent: boolean;
    exactAlarm: boolean;
  };
  notificationsEnabled: Probe<boolean>;
  postNotificationsGranted: Probe<boolean>;
  /** Optional: true once this library showed the POST_NOTIFICATIONS dialog. */
  postNotificationsAsked?: Probe<boolean>;
  notificationsPaused: Probe<boolean>;
  appImportance: Probe<number>;
  channels: Probe<Record<string, AndroidChannelInfo>>;
  allChannelIds: Probe<string[]>;
  channelGroups: Probe<Record<string, { exists: boolean; blocked?: boolean }>>;
  interruptionFilter: Probe<number>;
  notificationPolicyAccessGranted: Probe<boolean>;
  ignoringBatteryOptimizations: Probe<boolean>;
  powerSaveMode: Probe<boolean>;
  deviceIdleMode: Probe<boolean>;
  backgroundRestricted: Probe<boolean>;
  standbyBucket: Probe<number>;
  restrictBackgroundStatus: Probe<number>;
  unusedAppRestrictions: Probe<number>;
  canScheduleExactAlarms: Probe<boolean>;
  canUseFullScreenIntent: Probe<boolean>;
  exitReasons: Probe<AndroidExitInfo[]>;
  bootCount: Probe<number>;
  boot: Probe<{
    receiverDeclared: boolean;
    lastBootCountSeen: number | null;
    elapsedRealtimeMs: number;
  }>;
  gms: Probe<{ installed: boolean; availability: number | null }>;
  firebase: Probe<{
    present: boolean;
    hasToken: boolean | null;
    tokenError?: string | null;
  }>;
  fcmReceiverDeclared: Probe<boolean>;
  priorityHistory: Probe<PriorityRecord[]>;
  sonyStaminaMode: Probe<number>;
  lowRamDevice: Probe<boolean>;
  attestations: Probe<Record<string, { value: boolean; at: string }>>;
}
