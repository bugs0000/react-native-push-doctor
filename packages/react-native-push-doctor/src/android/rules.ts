/**
 * Android rules: raw snapshot -> DiagnosisItems. Pure (no native calls).
 * Every item names its API and doc URL (sources.ts).
 */
import {
  findMaker,
  oemPurposesFor,
  type Purpose,
  type SystemProperties,
} from 'android-oem-settings';
import type { ChannelExpectation, DiagnosisItem, Status } from '../contract';
import {
  aggressive,
  deviceMatch,
  makeItem,
  settingsFix,
  type RuleContext,
} from '../items';
import { reason, val } from '../probe';
import { SRC } from '../sources';
import type { AndroidSnapshot, PriorityRecord } from './snapshot';

const P = 'android' as const;

/** NotificationManager.IMPORTANCE_* */
export const IMPORTANCE = {
  NONE: 0,
  MIN: 1,
  LOW: 2,
  DEFAULT: 3,
  HIGH: 4,
} as const;
/** NotificationManager.INTERRUPTION_FILTER_* */
export const INTERRUPTION_FILTER: Record<number, string> = {
  0: 'unknown',
  1: 'all',
  2: 'priority',
  3: 'none',
  4: 'alarms',
};
/** UsageStatsManager.STANDBY_BUCKET_* */
export const STANDBY_BUCKET: Record<number, string> = {
  5: 'exempted',
  10: 'active',
  20: 'working_set',
  30: 'frequent',
  40: 'rare',
  45: 'restricted',
  50: 'never',
};
/** ConnectivityManager.RESTRICT_BACKGROUND_STATUS_* */
export const RESTRICT_BACKGROUND: Record<number, string> = {
  1: 'disabled',
  2: 'whitelisted',
  3: 'enabled',
};
/** androidx UnusedAppRestrictionsConstants */
export const UNUSED_APP_RESTRICTIONS: Record<number, string> = {
  0: 'error',
  1: 'feature_not_available',
  2: 'disabled',
  3: 'api_30_backport',
  4: 'api_30',
  5: 'api_31',
};
/** ApplicationExitInfo.REASON_* */
export const EXIT_REASON: Record<number, string> = {
  0: 'unknown',
  1: 'exit_self',
  2: 'signaled',
  3: 'low_memory',
  4: 'crash',
  5: 'crash_native',
  6: 'anr',
  7: 'initialization_failure',
  8: 'permission_change',
  9: 'excessive_resource_usage',
  10: 'user_requested',
  11: 'user_stopped',
  12: 'dependency_died',
  13: 'other',
  14: 'freezer',
  15: 'package_state_change',
  16: 'package_updated',
};
/** Reasons that indicate the system/OEM (or a swipe-kill) ended the process. */
const KILL_REASONS = new Set([3, 9, 10, 13]);
const KILL_WINDOW_MS = 7 * 24 * 3600 * 1000;
const KILL_THRESHOLD = 3;
/** FCM RemoteMessage.PRIORITY_* */
export const FCM_PRIORITY = { UNKNOWN: 0, HIGH: 1, NORMAL: 2 } as const;

export interface AndroidRuleInput extends RuleContext {
  snap: AndroidSnapshot;
  props: SystemProperties;
  now: number;
}

function declared(snap: AndroidSnapshot, perm: string): boolean {
  return snap.requestedPermissions.includes(perm);
}

function boolStatus(v: boolean | undefined, problemWhen: boolean): Status {
  if (v === undefined) {
    return 'unknown';
  }
  return v === problemWhen ? 'problem' : 'ok';
}

function normaliseChannels(
  input: (string | ChannelExpectation)[] | undefined
): ChannelExpectation[] {
  return (input ?? []).map((c) =>
    typeof c === 'string' ? { id: c, role: 'alerts' } : { role: 'alerts', ...c }
  );
}

export function androidItems(input: AndroidRuleInput): DiagnosisItem[] {
  const { snap, options, device } = input;
  const sdk = snap.build.sdkInt;
  const items: DiagnosisItem[] = [];
  const isAggressive = aggressive(input);

  // ---------------------------------------------------------------- permission
  const postGranted = val(snap.postNotificationsGranted);
  const postDeclared = declared(snap, 'android.permission.POST_NOTIFICATIONS');
  let permissionDenied = false;
  if (sdk < 33) {
    items.push(
      makeItem({
        id: 'android.notifications.permission-denied',
        title: 'Notification permission',
        detail:
          'POST_NOTIFICATIONS is a runtime permission only on Android 13+.',
        status: 'not_applicable',
        confidence: 'certain',
        source: SRC.postNotifications,
        evidence: { sdkInt: sdk },
        platform: P,
        category: 'notifications',
      })
    );
  } else {
    permissionDenied = postGranted === false;
    items.push(
      makeItem({
        id: 'android.notifications.permission-denied',
        title: permissionDenied
          ? 'Notification permission not granted'
          : 'Notification permission',
        detail: permissionDenied
          ? postDeclared
            ? 'The user has not allowed notifications (POST_NOTIFICATIONS). Nothing you send will be shown.'
            : 'POST_NOTIFICATIONS is not declared in the merged AndroidManifest.xml, so the app can never show notifications on Android 13+.'
          : 'POST_NOTIFICATIONS is granted.',
        status: boolStatus(postGranted, false),
        confidence: 'certain',
        source: SRC.postNotifications,
        evidence: {
          granted: postGranted ?? null,
          declared: postDeclared,
          targetSdk: snap.targetSdk,
          probe: reason(snap.postNotificationsGranted),
        },
        platform: P,
        category: 'notifications',
        fix: postDeclared
          ? {
              kind: 'request-permission',
              permission: 'android.permission.POST_NOTIFICATIONS',
              label: 'Allow notifications',
              purpose: 'notifications',
              candidates: settingsFix(
                input,
                ['notifications', 'app-details'],
                ''
              ).candidates,
            }
          : {
              kind: 'manual',
              label: 'Declare POST_NOTIFICATIONS',
              available: false,
              unavailableReason: 'platform',
              manualSteps: [
                'Add <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/> to AndroidManifest.xml (expo-notifications and @react-native-firebase/messaging do this for you).',
              ],
              url: SRC.postNotifications.url,
            },
      })
    );
  }

  // ------------------------------------------------------------------ enabled
  const enabled = val(snap.notificationsEnabled);
  items.push(
    makeItem({
      id: 'android.notifications.blocked',
      title:
        enabled === false ? 'Notifications are turned off' : 'Notifications on',
      detail:
        enabled === false
          ? permissionDenied
            ? 'Notifications are off because the permission is not granted (see the permission item).'
            : 'The user turned off all notifications for this app in system settings.'
          : 'App notifications are enabled.',
      status:
        enabled === false && permissionDenied
          ? 'not_applicable'
          : boolStatus(enabled, false),
      confidence: 'certain',
      source: SRC.areNotificationsEnabled,
      evidence: {
        enabled: enabled ?? null,
        appImportance: val(snap.appImportance) ?? null,
        probe: reason(snap.notificationsEnabled),
      },
      platform: P,
      category: 'notifications',
      fix: settingsFix(
        input,
        ['notifications', 'app-details'],
        'Turn on notifications'
      ),
    })
  );

  // ------------------------------------------------------------------- paused
  if (sdk >= 29) {
    const paused = val(snap.notificationsPaused);
    items.push(
      makeItem({
        id: 'android.notifications.paused',
        title: paused ? 'App is paused' : 'App not paused',
        detail: paused
          ? 'The app is paused (Digital Wellbeing / suspended). Its notifications are hidden until the user un-pauses it.'
          : 'The app is not paused.',
        status: boolStatus(paused, true),
        confidence: 'certain',
        source: SRC.areNotificationsPaused,
        evidence: {
          paused: paused ?? null,
          probe: reason(snap.notificationsPaused),
        },
        platform: P,
        category: 'notifications',
        fix: settingsFix(input, ['app-details'], 'Open app info'),
      })
    );
  }

  // ----------------------------------------------------------------- channels
  if (sdk >= 26) {
    const channels = val(snap.channels) ?? {};
    const expected = normaliseChannels(options.channels);
    const groups = val(snap.channelGroups) ?? {};
    const audit = expected.length
      ? expected
      : Object.keys(channels).map((id) => ({ id, role: 'default' as const }));
    for (const exp of audit) {
      const ch = channels[exp.id];
      const channelFix = settingsFix(
        input,
        ['channel-notifications', 'notifications', 'app-details'],
        'Open channel settings',
        { channelId: exp.id }
      );
      if (!ch || !ch.exists) {
        if (expected.length) {
          items.push(
            makeItem({
              id: 'android.channel.missing',
              subject: exp.id,
              title: `Channel "${exp.id}" does not exist`,
              detail:
                'Notifications posted to a channel that was never created are dropped on Android 8+. Create the channel at app start (createNotificationChannel).',
              status:
                snap.channels && val(snap.channels) ? 'problem' : 'unknown',
              confidence: 'certain',
              source: SRC.channelImportance,
              evidence: { channelId: exp.id, probe: reason(snap.channels) },
              platform: P,
              category: 'notifications',
              fix: {
                kind: 'manual',
                label: 'Create the channel in code',
                available: false,
                unavailableReason: 'platform',
                manualSteps: [
                  `Call NotificationManager.createNotificationChannel for "${exp.id}" (or notifee/expo-notifications setNotificationChannelAsync) before sending.`,
                ],
                url: 'https://developer.android.com/develop/ui/views/notifications/channels',
              },
            })
          );
        }
        continue;
      }
      const importance = ch.importance ?? -1;
      const evidence = {
        channelId: exp.id,
        importance,
        name: ch.name ?? null,
        group: ch.group ?? null,
        canBypassDnd: ch.canBypassDnd ?? null,
        hasSound: ch.hasSound ?? null,
        vibrates: ch.vibrates ?? null,
        lockscreenVisibility: ch.lockscreenVisibility ?? null,
      };
      const blocked = importance === IMPORTANCE.NONE;
      items.push(
        makeItem({
          id: 'android.channel.blocked',
          subject: exp.id,
          title: blocked
            ? `Channel "${ch.name ?? exp.id}" is blocked`
            : `Channel "${ch.name ?? exp.id}"`,
          detail: blocked
            ? 'The user turned this notification category off. Messages on it are never shown.'
            : 'The channel is enabled.',
          status: blocked ? 'problem' : 'ok',
          confidence: 'certain',
          source: SRC.channelImportance,
          evidence,
          platform: P,
          category: 'notifications',
          fix: channelFix,
        })
      );
      if (!blocked && exp.role === 'alerts') {
        const low = importance >= 0 && importance < IMPORTANCE.HIGH;
        items.push(
          makeItem({
            id: 'android.channel.low-importance',
            subject: exp.id,
            title: low
              ? `Channel "${ch.name ?? exp.id}" won't pop up`
              : `Channel "${ch.name ?? exp.id}" pops up`,
            detail: low
              ? 'Importance is below HIGH, so messages arrive silently without a heads-up banner. Channel settings are owned by the user: open the channel settings, or recreate the channel under a new id with IMPORTANCE_HIGH.'
              : 'Importance is HIGH: heads-up banners are allowed.',
            status: low ? 'problem' : 'ok',
            confidence: 'certain',
            source: SRC.channelImportance,
            evidence,
            platform: P,
            category: 'notifications',
            fix: channelFix,
          })
        );
      }
    }
    if (sdk >= 28) {
      for (const [gid, g] of Object.entries(groups)) {
        if (!g.exists) {
          continue;
        }
        items.push(
          makeItem({
            id: 'android.channel-group.blocked',
            subject: gid,
            title: g.blocked
              ? `Notification group "${gid}" is blocked`
              : `Notification group "${gid}"`,
            detail: g.blocked
              ? 'The user blocked this whole channel group. Every channel in it is silenced.'
              : 'The channel group is enabled.',
            status: g.blocked ? 'problem' : 'ok',
            confidence: 'certain',
            source: SRC.channelGroupBlocked,
            evidence: { groupId: gid, blocked: g.blocked ?? null },
            platform: P,
            category: 'notifications',
            fix: settingsFix(
              input,
              ['notifications', 'app-details'],
              'Open notification settings'
            ),
          })
        );
      }
    }
  }

  // ------------------------------------------------------------------ battery
  const ignoring = val(snap.ignoringBatteryOptimizations);
  const restricted = sdk >= 28 ? val(snap.backgroundRestricted) : false;
  const batteryState =
    restricted === true
      ? 'restricted'
      : ignoring === true
        ? 'unrestricted'
        : ignoring === false
          ? 'optimized'
          : 'unknown';
  const batteryEvidence = {
    state: batteryState,
    isIgnoringBatteryOptimizations: ignoring ?? null,
    isBackgroundRestricted: restricted ?? null,
    aggressiveMaker: isAggressive,
    makerKey: device.makerKey,
  };
  items.push(
    makeItem({
      id: 'android.battery.restricted',
      title: restricted
        ? 'Background usage is Restricted'
        : 'Background usage not restricted',
      detail: restricted
        ? 'The user set battery usage to "Restricted": jobs and alarms do not run and foreground services cannot start, even while charging. Push messages may not wake the app.'
        : 'Battery usage is not set to Restricted.',
      status: sdk < 28 ? 'not_applicable' : boolStatus(restricted, true),
      confidence: 'certain',
      source: SRC.backgroundRestricted,
      evidence: batteryEvidence,
      platform: P,
      category: 'power',
      fix: settingsFix(
        input,
        ['battery-usage-detail', 'battery', 'app-details'],
        'Set battery to Unrestricted'
      ),
    })
  );
  const optimizedFix = input.flags.batteryExemptionRequest
    ? {
        kind: 'request-restricted' as const,
        purpose: 'battery-optimization' as Purpose,
        label: 'Allow unrestricted battery',
        requires: 'batteryExemptionRequest' as const,
        candidates: settingsFix(
          input,
          ['battery-optimization', 'battery-usage-detail', 'app-details'],
          ''
        ).candidates,
      }
    : settingsFix(
        input,
        [
          'battery-usage-detail',
          'battery-optimization',
          'battery',
          'app-details',
        ],
        'Open battery settings'
      );
  items.push(
    makeItem({
      id: 'android.battery.optimized',
      title:
        batteryState === 'optimized'
          ? 'Battery optimization is on'
          : 'Battery optimization',
      detail:
        batteryState === 'optimized'
          ? isAggressive
            ? `This app is "Optimized" for battery on a ${device.makerName ?? device.manufacturer} device, which is known to delay or drop background work. High-priority FCM still arrives, but data-only and scheduled work may not.`
            : 'This app is battery "Optimized" (the default). High-priority FCM messages still arrive; background work is batched in Doze.'
          : batteryState === 'unrestricted'
            ? 'The app is exempt from battery optimization (Unrestricted).'
            : 'Battery state could not be read.',
      status:
        batteryState === 'optimized'
          ? 'problem'
          : batteryState === 'unknown'
            ? 'unknown'
            : batteryState === 'restricted'
              ? 'not_applicable'
              : 'ok',
      baseSeverity: isAggressive ? 'medium' : 'low',
      confidence: 'likely',
      source: SRC.ignoringBatteryOptimizations,
      evidence: batteryEvidence,
      platform: P,
      category: 'power',
      fix: optimizedFix,
    })
  );
  const saver = val(snap.powerSaveMode);
  items.push(
    makeItem({
      id: 'android.battery.saver-on',
      title: saver ? 'Battery Saver is on' : 'Battery Saver off',
      detail: saver
        ? 'Battery Saver limits background work and network for all apps until it is turned off.'
        : 'Battery Saver is off.',
      status: boolStatus(saver, true),
      confidence: 'certain',
      source: SRC.powerSaveMode,
      evidence: {
        powerSaveMode: saver ?? null,
        deviceIdleMode: val(snap.deviceIdleMode) ?? null,
      },
      platform: P,
      category: 'power',
      fix: settingsFix(input, ['power-saver'], 'Open Battery Saver'),
    })
  );

  // ------------------------------------------------------------------ standby
  if (sdk >= 28) {
    const bucket = val(snap.standbyBucket);
    const bad = bucket !== undefined && bucket >= 40 && bucket < 50;
    items.push(
      makeItem({
        id: 'android.standby.bucket',
        title: bad
          ? `App standby bucket: ${STANDBY_BUCKET[bucket!]}`
          : 'App standby bucket',
        detail: bad
          ? 'Android put the app in a low-usage bucket, so jobs, alarms and normal-priority messages are deferred for hours. Opening the app moves it back up.'
          : bucket === undefined
            ? 'The standby bucket could not be read.'
            : `The app is in the "${STANDBY_BUCKET[bucket] ?? bucket}" bucket.`,
        status: bucket === undefined ? 'unknown' : bad ? 'problem' : 'ok',
        confidence: 'certain',
        source: SRC.standbyBucket,
        evidence: {
          bucket: bucket ?? null,
          name: bucket !== undefined ? (STANDBY_BUCKET[bucket] ?? null) : null,
        },
        platform: P,
        category: 'power',
        fix: {
          kind: 'manual',
          label: 'Use the app more often',
          available: false,
          unavailableReason: 'platform',
          manualSteps: [
            'Open the app regularly. Android moves frequently used apps to the active bucket.',
          ],
          url: 'https://developer.android.com/topic/performance/appstandby',
        },
      })
    );
  }

  // -------------------------------------------------------------- hibernation
  const unused = val(snap.unusedAppRestrictions);
  const unusedOn = unused !== undefined && unused >= 3;
  items.push(
    makeItem({
      id: 'android.hibernation.eligible',
      title: unusedOn
        ? '"Pause app activity if unused" is on'
        : 'Unused-app restrictions',
      detail: unusedOn
        ? 'If the app is not opened for a few months, Android revokes its permissions and stops its background work (hibernation). Turn the switch off for apps that must keep receiving messages.'
        : unused === 2
          ? 'Unused-app restrictions are disabled for this app.'
          : unused === 1
            ? 'This device has no unused-app restrictions.'
            : 'Unused-app restriction status is unknown.',
      status:
        unused === undefined || unused === 0
          ? 'unknown'
          : unused === 1
            ? 'not_applicable'
            : unusedOn
              ? 'problem'
              : 'ok',
      confidence: 'certain',
      source: SRC.unusedAppRestrictions,
      evidence: {
        status: unused ?? null,
        name:
          unused !== undefined
            ? (UNUSED_APP_RESTRICTIONS[unused] ?? null)
            : null,
      },
      platform: P,
      category: 'power',
      fix: settingsFix(
        input,
        ['unused-app-restrictions', 'app-details'],
        'Turn off "Pause app activity"'
      ),
    })
  );

  // --------------------------------------------------------------- data saver
  const rb = val(snap.restrictBackgroundStatus);
  items.push(
    makeItem({
      id: 'android.data-saver.restricted',
      title: rb === 3 ? 'Data Saver blocks background data' : 'Data Saver',
      detail:
        rb === 3
          ? 'Data Saver is on and this app is not allowed unrestricted data, so it cannot use mobile data in the background.'
          : rb === 2
            ? 'Data Saver is on, but this app is allowed unrestricted data.'
            : rb === undefined
              ? 'Could not read the Data Saver status for this app.'
              : 'Data Saver is off.',
      status: rb === undefined ? 'unknown' : rb === 3 ? 'problem' : 'ok',
      confidence: 'certain',
      source: SRC.restrictBackground,
      evidence: {
        status: rb ?? null,
        name: rb !== undefined ? (RESTRICT_BACKGROUND[rb] ?? null) : null,
        probe: reason(snap.restrictBackgroundStatus),
      },
      platform: P,
      category: 'power',
      fix: settingsFix(
        input,
        ['data-saver', 'app-details'],
        'Allow unrestricted data'
      ),
    })
  );

  // ------------------------------------------------------------ kill history
  if (sdk >= 30) {
    const exits = val(snap.exitReasons);
    const recent = (exits ?? []).filter(
      (e) =>
        input.now - e.timestamp <= KILL_WINDOW_MS && KILL_REASONS.has(e.reason)
    );
    const byReason: Record<string, number> = {};
    for (const e of recent) {
      const k = EXIT_REASON[e.reason] ?? String(e.reason);
      byReason[k] = (byReason[k] ?? 0) + 1;
    }
    const bad = recent.length >= KILL_THRESHOLD;
    items.push(
      makeItem({
        id: 'android.process.killed',
        title: bad
          ? `App was killed ${recent.length} times this week`
          : 'Process kill history',
        detail: bad
          ? 'The system ended the app repeatedly (low memory, resource limits, or "user requested", which some OEMs report for swipe-away kills). Aggressive battery managers are a common cause.'
          : exits === undefined
            ? 'Exit history could not be read.'
            : 'No unusual process kills in the last 7 days.',
        status: exits === undefined ? 'unknown' : bad ? 'problem' : 'ok',
        confidence: 'heuristic',
        source: SRC.exitReasons,
        evidence: {
          killsLast7Days: recent.length,
          byReason,
          recordsRead: exits?.length ?? 0,
        },
        platform: P,
        category: 'power',
        fix: settingsFix(
          input,
          [
            'autostart',
            'background-activity',
            'app-launch',
            'sleeping-apps',
            'battery-usage-detail',
            'app-details',
          ],
          'Open background settings'
        ),
      })
    );
  }

  // ---------------------------------------------------------- boot heuristic
  const boot = val(snap.boot);
  const bootCount = val(snap.bootCount);
  let bootStatus: Status = 'unknown';
  if (!boot || !boot.receiverDeclared) {
    bootStatus = 'not_applicable';
  } else if (boot.lastBootCountSeen === null || bootCount === undefined) {
    bootStatus = 'unknown';
  } else if (
    bootCount > boot.lastBootCountSeen &&
    boot.elapsedRealtimeMs > 10 * 60 * 1000
  ) {
    bootStatus = 'problem';
  } else {
    bootStatus = 'ok';
  }
  items.push(
    makeItem({
      id: 'android.boot.autostart-blocked',
      title:
        bootStatus === 'problem'
          ? 'App was not started after reboot'
          : 'Start after reboot',
      detail:
        bootStatus === 'problem'
          ? 'The phone rebooted but the app never received BOOT_COMPLETED. On many OEM ROMs this means autostart is off, so pushes stop until the app is opened.'
          : bootStatus === 'not_applicable'
            ? 'Boot check is off. Enable `bootReceiver` in the config plugin to detect blocked autostart.'
            : bootStatus === 'ok'
              ? 'The app received BOOT_COMPLETED after the last reboot.'
              : 'No reboot observed yet.',
      status: bootStatus,
      confidence: 'heuristic',
      source: SRC.bootCount,
      evidence: {
        bootCount: bootCount ?? null,
        lastBootCountSeen: boot?.lastBootCountSeen ?? null,
        receiverDeclared: boot?.receiverDeclared ?? false,
      },
      platform: P,
      category: 'oem',
      fix: settingsFix(
        input,
        ['autostart', 'app-launch', 'background-activity', 'app-details'],
        'Allow autostart'
      ),
    })
  );

  // ---------------------------------------------------------- special access
  const usesExact =
    options.usesExactAlarms ??
    (declared(snap, 'android.permission.SCHEDULE_EXACT_ALARM') ||
      declared(snap, 'android.permission.USE_EXACT_ALARM'));
  const canExact = val(snap.canScheduleExactAlarms);
  items.push(
    makeItem({
      id: 'android.exact-alarm.denied',
      title: canExact === false ? 'Exact alarms not allowed' : 'Exact alarms',
      detail:
        sdk < 31
          ? 'Exact alarms need no special access before Android 12.'
          : !usesExact
            ? 'The app does not declare SCHEDULE_EXACT_ALARM / USE_EXACT_ALARM.'
            : canExact === false
              ? '"Alarms & reminders" access is off, so setExact/setAlarmClock throw SecurityException and scheduled reminders fire late or never.'
              : 'Exact alarms are allowed.',
      status:
        sdk < 31 || !usesExact ? 'not_applicable' : boolStatus(canExact, false),
      confidence: 'certain',
      source: SRC.canScheduleExactAlarms,
      evidence: {
        canScheduleExactAlarms: canExact ?? null,
        declaresSchedule: declared(
          snap,
          'android.permission.SCHEDULE_EXACT_ALARM'
        ),
        declaresUse: declared(snap, 'android.permission.USE_EXACT_ALARM'),
      },
      platform: P,
      category: 'special-access',
      fix: settingsFix(
        input,
        ['exact-alarm', 'app-details'],
        'Allow alarms & reminders'
      ),
    })
  );
  const usesFsi =
    options.usesFullScreenIntent ??
    declared(snap, 'android.permission.USE_FULL_SCREEN_INTENT');
  const canFsi = val(snap.canUseFullScreenIntent);
  items.push(
    makeItem({
      id: 'android.fsi.denied',
      title:
        canFsi === false
          ? 'Full-screen notifications not allowed'
          : 'Full-screen notifications',
      detail:
        sdk < 34
          ? 'Full-screen intents need no special access before Android 14.'
          : !usesFsi
            ? 'The app does not declare USE_FULL_SCREEN_INTENT.'
            : canFsi === false
              ? 'Incoming-call / alarm screens will show as a normal notification instead of full screen. On Android 14+ only calling and alarm apps get this by default.'
              : 'Full-screen intents are allowed.',
      status:
        sdk < 34 || !usesFsi ? 'not_applicable' : boolStatus(canFsi, false),
      confidence: 'certain',
      source: SRC.canUseFullScreenIntent,
      evidence: {
        canUseFullScreenIntent: canFsi ?? null,
        declared: declared(snap, 'android.permission.USE_FULL_SCREEN_INTENT'),
      },
      platform: P,
      category: 'special-access',
      fix: settingsFix(
        input,
        ['full-screen-intent', 'notifications', 'app-details'],
        'Allow full-screen notifications'
      ),
    })
  );
  const filter = val(snap.interruptionFilter);
  const dndOn = filter !== undefined && filter > 1;
  items.push(
    makeItem({
      id: 'android.dnd.active',
      title: dndOn
        ? `Do Not Disturb is on (${INTERRUPTION_FILTER[filter!]})`
        : 'Do Not Disturb off',
      detail: dndOn
        ? 'Do Not Disturb hides notifications that are not in its exceptions until it is turned off.'
        : 'Do Not Disturb is off.',
      status:
        filter === undefined || filter === 0
          ? 'unknown'
          : dndOn
            ? 'problem'
            : 'ok',
      confidence: 'certain',
      source: SRC.interruptionFilter,
      evidence: {
        filter: filter ?? null,
        name:
          filter !== undefined ? (INTERRUPTION_FILTER[filter] ?? null) : null,
        policyAccess: val(snap.notificationPolicyAccessGranted) ?? null,
      },
      platform: P,
      category: 'notifications',
      fix: settingsFix(input, ['dnd'], 'Open Do Not Disturb'),
    })
  );

  // ---------------------------------------------------------------- transport
  const gms = val(snap.gms);
  const gmsStatus: Status = !gms
    ? 'unknown'
    : !gms.installed
      ? 'problem'
      : gms.availability === null
        ? 'ok'
        : gms.availability === 0
          ? 'ok'
          : 'problem';
  items.push(
    makeItem({
      id: 'android.gms.unavailable',
      title:
        gmsStatus === 'problem'
          ? 'Google Play services unavailable'
          : 'Google Play services',
      detail:
        gmsStatus === 'problem'
          ? gms && !gms.installed
            ? 'This device has no Google Play services (for example Huawei after 2019 or a de-Googled ROM). FCM cannot deliver here: use HMS Push or UnifiedPush.'
            : 'Google Play services is installed but not usable (missing, updating, disabled or invalid). FCM will not deliver until it is fixed.'
          : 'Google Play services is available.',
      status: gmsStatus,
      confidence: gms?.availability === null ? 'likely' : 'certain',
      source: SRC.gms,
      evidence: {
        installed: gms?.installed ?? null,
        connectionResult: gms?.availability ?? null,
      },
      platform: P,
      category: 'transport',
      fix: {
        kind: 'manual',
        label: 'Update Google Play services',
        available: false,
        unavailableReason: 'platform',
        manualSteps: [
          'Open the Play Store and update or enable Google Play services.',
        ],
      },
    })
  );
  const fb = val(snap.firebase);
  const autoInitOff = fb?.tokenError === 'auto-init-disabled';
  if (options.checkFcmToken !== false) {
    items.push(
      makeItem({
        id: 'fcm.token.missing',
        title: fb?.hasToken === false ? 'No FCM token' : 'FCM token',
        detail:
          !fb || !fb.present
            ? 'Firebase Messaging is not linked in this app.'
            : autoInitOff
              ? 'FCM auto-init is off (consent flow?). The token is not requested, so no registration is forced.'
              : fb.hasToken === false
                ? 'FirebaseMessaging.getToken() returned no token, so the server cannot address this device.'
                : fb.hasToken
                  ? 'An FCM registration token exists.'
                  : `The token could not be read${fb.tokenError ? `: ${fb.tokenError}` : ''}.`,
        status:
          !fb || !fb.present || autoInitOff
            ? 'not_applicable'
            : fb.hasToken === null
              ? 'unknown'
              : fb.hasToken
                ? 'ok'
                : 'problem',
        confidence: 'certain',
        source: SRC.fcmToken,
        evidence: {
          firebasePresent: fb?.present ?? false,
          hasToken: fb?.hasToken ?? null,
          error: fb?.tokenError ?? null,
        },
        platform: P,
        category: 'transport',
      })
    );
  }
  items.push(
    priorityItem(
      val(snap.priorityHistory) ?? [],
      val(snap.fcmReceiverDeclared) ?? false
    )
  );

  // ---------------------------------------------------------------------- OEM
  items.push(...oemItems(input, isAggressive));

  // ------------------------------------------------------------------- device
  items.push(
    makeItem({
      id: 'device.info',
      title: `${device.makerName ?? device.manufacturer} ${device.model}`,
      detail: `${device.romName}${device.romVersion ? ` ${device.romVersion}` : ''}, Android ${device.osVersion} (API ${sdk}).`,
      status: 'ok',
      confidence: device.rom === 'unknown' ? 'heuristic' : 'certain',
      source: SRC.build,
      evidence: {
        manufacturer: device.manufacturer,
        brand: device.brand,
        model: device.model,
        rom: device.rom,
        romVersion: device.romVersion,
        sdkInt: sdk,
        targetSdk: snap.targetSdk,
        makerKey: device.makerKey,
        aggressiveness: device.aggressiveness,
        lowRamDevice: val(snap.lowRamDevice) ?? null,
      },
      platform: P,
      category: 'device',
    })
  );
  return items;
}

/** FCM priority downgrade detector (ring buffer of received messages). */
export function priorityItem(
  history: PriorityRecord[],
  receiverDeclared: boolean
): DiagnosisItem {
  const high = history.filter((r) => r.originalPriority === FCM_PRIORITY.HIGH);
  const downgraded = high.filter((r) => r.priority === FCM_PRIORITY.NORMAL);
  const ratio = high.length ? downgraded.length / high.length : 0;
  const status: Status =
    history.length === 0
      ? receiverDeclared
        ? 'unknown'
        : 'not_applicable'
      : high.length === 0
        ? 'unknown'
        : downgraded.length > 0
          ? 'problem'
          : 'ok';
  return makeItem({
    id: 'fcm.priority.downgraded',
    title:
      status === 'problem'
        ? `${downgraded.length} of ${high.length} high-priority pushes were downgraded`
        : 'FCM priority downgrades',
    detail:
      status === 'problem'
        ? 'FCM delivered high-priority messages as normal priority. FCM does this when high-priority messages do not lead to a visible notification (7-day window, per app instance) or when notifications are off. Downgraded messages wait for Doze maintenance windows.'
        : status === 'ok'
          ? `All ${high.length} recorded high-priority messages arrived as high priority.`
          : status === 'not_applicable'
            ? 'No messages recorded. Forward RemoteMessages with recordRemoteMessage() (RNFB / Expo adapters) or enable the `fcmPriorityReceiver` config-plugin flag.'
            : 'No high-priority messages recorded yet.',
    status,
    confidence: 'certain',
    source: SRC.fcmPriority,
    evidence: {
      recorded: history.length,
      high: high.length,
      downgraded: downgraded.length,
      ratio: Math.round(ratio * 1000) / 1000,
      hooks: Array.from(new Set(history.map((r) => r.hook))),
    },
    platform: 'android',
    category: 'transport',
    fix: {
      kind: 'manual',
      label: 'Show a notification for every high-priority push',
      available: false,
      unavailableReason: 'platform',
      manualSteps: [
        'Send high priority only for messages that show a notification.',
        'Use normal priority for silent data sync.',
      ],
      url: 'https://firebase.google.com/docs/cloud-messaging/android-message-priority',
    },
  });
}

const OEM_ITEMS: {
  id: string;
  purpose: Purpose;
  title: string;
  detail: string;
  label: string;
}[] = [
  {
    id: 'oem.autostart',
    purpose: 'autostart',
    title: 'Autostart',
    detail:
      'This phone has an autostart switch that Android apps cannot read. If it is off, the app cannot start in the background (after reboot or when a push arrives) until the user opens it.',
    label: 'Allow autostart',
  },
  {
    id: 'oem.background-activity',
    purpose: 'background-activity',
    title: 'Background activity',
    detail:
      'This phone has its own "allow background activity" / protected apps setting. Apps cannot read it. If it is off, the app is killed soon after leaving the screen.',
    label: 'Allow background activity',
  },
  {
    id: 'oem.app-launch',
    purpose: 'app-launch',
    title: 'App launch',
    detail:
      'Huawei/Honor "App launch": set the app to "Manage manually" with auto-launch, secondary launch and run in background all on. Apps cannot read this setting.',
    label: 'Open app launch',
  },
  {
    id: 'oem.sleeping-apps',
    purpose: 'sleeping-apps',
    title: 'Sleeping apps',
    detail:
      'Samsung can put apps into "Sleeping" or "Deep sleeping". Add the app to "Never sleeping apps". Apps cannot read this list.',
    label: 'Open sleeping apps',
  },
  {
    id: 'oem.battery',
    purpose: 'battery',
    title: 'Maker battery saver',
    detail:
      "The maker's own battery manager may restrict this app beyond Android's settings. Apps cannot read it; set the app to no restrictions.",
    label: 'Open battery manager',
  },
];

function oemItems(
  input: AndroidRuleInput,
  isAggressive: boolean
): DiagnosisItem[] {
  const { device, dataset, props, snap } = input;
  const out: DiagnosisItem[] = [];
  const purposes = new Set(oemPurposesFor(dataset, deviceMatch(device)));
  const hit = findMaker(dataset, device);
  for (const o of OEM_ITEMS) {
    if (!purposes.has(o.purpose)) {
      continue;
    }
    out.push(
      makeItem({
        id: o.id,
        title: o.title,
        detail: o.detail,
        status: 'unknown',
        baseSeverity: isAggressive ? 'medium' : 'low',
        confidence: 'heuristic',
        source: SRC.oemDataset,
        evidence: {
          makerKey: hit?.key ?? null,
          rom: device.rom,
          romVersion: device.romVersion,
          aggressiveness: hit?.maker.aggressiveness ?? null,
        },
        platform: 'android',
        category: 'oem',
        fix: settingsFix(
          input,
          [o.purpose, 'manager-home', 'app-details'],
          o.label,
          {
            url: hit?.maker.dkmaUrl,
          }
        ),
      })
    );
  }
  if (device.rom === 'miui' || device.rom === 'hyperos') {
    const raw = (props['persist.sys.miui_optimization'] ?? '').trim();
    const cts = (props['ro.miui.cts'] ?? '').trim();
    const off = raw !== '' ? raw === 'false' || raw === '0' : cts === '1';
    out.push(
      makeItem({
        id: 'oem.miui.optimization-off',
        title: off ? 'MIUI optimization is off' : 'MIUI optimization',
        detail: off
          ? 'With MIUI optimization off (Developer options), MIUI permission screens open but changes may not take effect.'
          : 'MIUI optimization is on.',
        status: raw === '' && cts === '' ? 'unknown' : off ? 'problem' : 'ok',
        confidence: 'heuristic',
        source: SRC.miuiOptimization,
        evidence: {
          'persist.sys.miui_optimization': raw || null,
          'ro.miui.cts': cts || null,
        },
        platform: 'android',
        category: 'oem',
      })
    );
  }
  if (
    device.brand.toLowerCase() === 'sony' ||
    device.manufacturer.toLowerCase() === 'sony'
  ) {
    const stamina = val(snap.sonyStaminaMode);
    out.push(
      makeItem({
        id: 'oem.sony.stamina',
        title: stamina ? 'STAMINA mode is on' : 'STAMINA mode',
        detail: stamina
          ? 'Sony STAMINA mode stops background work for apps that are not exempt.'
          : 'STAMINA mode is off.',
        status:
          stamina === undefined ? 'unknown' : stamina > 0 ? 'problem' : 'ok',
        confidence: 'heuristic',
        source: SRC.sonyStamina,
        evidence: { stamina: stamina ?? null },
        platform: 'android',
        category: 'oem',
        fix: settingsFix(
          input,
          ['power-saver', 'battery'],
          'Open STAMINA settings'
        ),
      })
    );
  }
  return out;
}
