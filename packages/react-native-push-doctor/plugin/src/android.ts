/**
 * Pure manifest edits (no I/O), unit-tested with fixture manifests
 * (the @react-native-firebase/messaging plugin test style).
 */
import type { AndroidConfig } from '@expo/config-plugins';
import { loadConfigPlugins } from './load';

type AndroidManifest = AndroidConfig.Manifest.AndroidManifest;

export interface PushDoctorPluginProps {
  /** Allow fix() to show the "ignore battery optimizations" system dialog. Play-policy restricted. */
  batteryExemptionRequest?: boolean;
  /** Declare USE_FULL_SCREEN_INTENT. Play: only calling and alarm apps (Android 14+). */
  fullScreenIntent?: boolean;
  /** "schedule" = SCHEDULE_EXACT_ALARM, "use" = USE_EXACT_ALARM (Play: alarm/calendar apps only). */
  exactAlarm?: false | 'schedule' | 'use';
  /** Passive c2dm receiver that records FCM priority downgrades. */
  fcmPriorityReceiver?: boolean;
  /** BOOT_COMPLETED receiver for the "not started after reboot" heuristic. */
  bootReceiver?: boolean;
}

export interface PluginWarning {
  flag: string;
  text: string;
  link: string;
}

export const META = {
  battery: 'com.pushdoctor.allow_battery_exemption_request',
  fsi: 'com.pushdoctor.allow_full_screen_intent',
  exact: 'com.pushdoctor.allow_exact_alarm',
} as const;

export const FCM_RECEIVER = 'com.pushdoctor.PushDoctorFcmReceiver';
export const BOOT_RECEIVER = 'com.pushdoctor.PushDoctorBootReceiver';

const POLICY =
  'https://support.google.com/googleplay/android-developer/answer/9888170';

interface Receiver {
  '$': Record<string, string>;
  'intent-filter'?: { action: { $: { 'android:name': string } }[] }[];
}

function setReceiver(
  app: { receiver?: Receiver[] },
  name: string,
  receiver: Receiver | null
): void {
  const list = (app.receiver ?? []).filter((r) => r.$['android:name'] !== name);
  if (receiver) {
    list.push(receiver);
  }
  app.receiver = list;
}

function setMeta(
  app: AndroidConfig.Manifest.ManifestApplication,
  name: string,
  on: boolean
): void {
  const { AndroidConfig: AC } = loadConfigPlugins();
  if (on) {
    AC.Manifest.addMetaDataItemToMainApplication(app, name, 'true');
  } else {
    AC.Manifest.removeMetaDataItemFromMainApplication(app, name);
  }
}

/** Apply all flags to the manifest. Returns build warnings. Idempotent. */
export function applyAndroidManifest(
  manifest: AndroidManifest,
  props: PushDoctorPluginProps
): PluginWarning[] {
  const { AndroidConfig: AC } = loadConfigPlugins();
  const app = AC.Manifest.getMainApplicationOrThrow(manifest);
  const warnings: PluginWarning[] = [];

  // --- battery exemption dialog (restricted)
  setMeta(app, META.battery, !!props.batteryExemptionRequest);
  if (props.batteryExemptionRequest) {
    AC.Permissions.ensurePermissions(manifest, [
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    ]);
    warnings.push({
      flag: 'batteryExemptionRequest',
      text: 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS added. Google Play only allows it when the core function breaks under Doze (see the acceptable use cases). Without it, fix() opens the battery settings list instead.',
      link: 'https://developer.android.com/training/monitoring-device-state/doze-standby#exemption-cases',
    });
  }

  // --- full-screen intent (restricted on Android 14+)
  setMeta(app, META.fsi, !!props.fullScreenIntent);
  if (props.fullScreenIntent) {
    AC.Permissions.ensurePermissions(manifest, [
      'android.permission.USE_FULL_SCREEN_INTENT',
    ]);
    warnings.push({
      flag: 'fullScreenIntent',
      text: 'USE_FULL_SCREEN_INTENT added. On Android 14+ Play grants it by default only to calling and alarm apps; others must declare it in Play Console.',
      link: POLICY,
    });
  }

  // --- exact alarms
  const exact = props.exactAlarm;
  setMeta(app, META.exact, !!exact);
  if (exact === 'schedule') {
    AC.Permissions.ensurePermissions(manifest, [
      'android.permission.SCHEDULE_EXACT_ALARM',
    ]);
    warnings.push({
      flag: 'exactAlarm',
      text: 'SCHEDULE_EXACT_ALARM added. It is denied by default for new installs on Android 14+; the user must allow it in Settings.',
      link: 'https://developer.android.com/develop/background-work/services/alarms/schedule#exact-permission-declare',
    });
  } else if (exact === 'use') {
    AC.Permissions.ensurePermissions(manifest, [
      'android.permission.USE_EXACT_ALARM',
    ]);
    warnings.push({
      flag: 'exactAlarm',
      text: 'USE_EXACT_ALARM added. Google Play only allows it for alarm clock and calendar apps.',
      link: POLICY,
    });
  }

  // --- passive FCM priority receiver (same intent filter + guards as @react-native-firebase/messaging)
  setReceiver(
    app as { receiver?: Receiver[] },
    FCM_RECEIVER,
    props.fcmPriorityReceiver
      ? {
          '$': {
            'android:name': FCM_RECEIVER,
            'android:exported': 'true',
            'android:permission': 'com.google.android.c2dm.permission.SEND',
          },
          'intent-filter': [
            {
              action: [
                {
                  $: {
                    'android:name': 'com.google.android.c2dm.intent.RECEIVE',
                  },
                },
              ],
            },
          ],
        }
      : null
  );

  // --- boot receiver
  if (props.bootReceiver) {
    AC.Permissions.ensurePermissions(manifest, [
      'android.permission.RECEIVE_BOOT_COMPLETED',
    ]);
  }
  setReceiver(
    app as { receiver?: Receiver[] },
    BOOT_RECEIVER,
    props.bootReceiver
      ? {
          '$': { 'android:name': BOOT_RECEIVER, 'android:exported': 'false' },
          'intent-filter': [
            {
              action: [
                {
                  $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' },
                },
              ],
            },
          ],
        }
      : null
  );

  return warnings;
}
