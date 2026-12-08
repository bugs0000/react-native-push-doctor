/**
 * Android + Google Play policy rules. Every rule cites primary docs through
 * policy-data.json source keys (DECISIONS R6).
 */
import type { Finding } from '../types';
import type { RuleDef } from './define';
import {
  P,
  addPermissionFix,
  addedBy,
  libraryContributors,
  ownMetaHint,
  ownPluginFlagFix,
  perm,
  profileText,
  pushLibraries,
  removePermissionFix,
  severityFor,
  type CheckContext,
} from './context';

type R = RuleDef<CheckContext>;

const sdk = (ctx: CheckContext) => ctx.project.android.targetSdk;
const manifestConfidence = (ctx: CheckContext) =>
  ctx.project.android.effective.source === 'merged'
    ? 'high'
    : ctx.project.android.appManifest
      ? 'medium'
      : 'low';
const usesFcm = (ctx: CheckContext) =>
  [
    '@react-native-firebase/messaging',
    'expo-notifications',
    'react-native-onesignal',
    'react-native-notify-kit',
  ].some((d) => ctx.project.hasDep(d)) ||
  ctx.project.android.effective.components.some((c) =>
    c.actions.includes('com.google.firebase.MESSAGING_EVENT')
  );

/** Push libraries that post notifications on Android (iOS-only ones do not count here). */
const IOS_ONLY_PUSH = ['@react-native-community/push-notification-ios'];
const androidPushLibraries = (ctx: CheckContext) =>
  pushLibraries(ctx).filter((l) => !IOS_ONLY_PUSH.includes(l));
/** Apps that use a notification library, or this package, are expected to post notifications. */
const showsNotifications = (ctx: CheckContext) =>
  androidPushLibraries(ctx).length > 0 ||
  ctx.project.hasDep('react-native-push-doctor');

const libText = (a: Parameters<typeof libraryContributors>[0]) => {
  const libs = libraryContributors(a);
  return libs.length ? ` (added by ${libs.join(', ')})` : '';
};

// ---------------------------------------------------------------------------
export const fsiRestricted: R = {
  id: 'policy.full-screen-intent',
  title: 'USE_FULL_SCREEN_INTENT is limited to calling and alarm apps',
  category: 'play-policy',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'high',
  profileSeverity: { calling: 'low', alarm: 'low' },
  sourceKeys: ['fsi-android14', 'fsi-play', 'fsi-play-policy'],
  description:
    'From Android 14, `USE_FULL_SCREEN_INTENT` is only granted by default to apps whose core function is calling or alarms. ' +
    'Google Play revokes the default grant for other apps and asks for a Play Console declaration. Apps that keep it must check ' +
    '`NotificationManager.canUseFullScreenIntent()` and send users to `ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT` when it is off.',
  fixHint:
    'Not a calling/alarm app: remove the permission (tools:node="remove"). Calling/alarm app: fill in the Play Console full-screen intent declaration and guard with canUseFullScreenIntent().',
  tags: [
    'Google Play rejected USE_FULL_SCREEN_INTENT',
    'full-screen intent declaration',
  ],
  check(ctx) {
    const p = perm(ctx, P('USE_FULL_SCREEN_INTENT'));
    if (!p) return [];
    const sev = severityFor(fsiRestricted, ctx.profiles);
    const allowed = ctx.profiles.some((x) => x === 'calling' || x === 'alarm');
    return [
      {
        ruleId: fsiRestricted.id,
        severity: sev,
        confidence: manifestConfidence(ctx),
        subject: p.name,
        message: allowed
          ? `USE_FULL_SCREEN_INTENT is declared${libText(p.attribution)}. Allowed for ${profileText(ctx.profiles)} apps, but you still need the Play Console declaration and a canUseFullScreenIntent() check.`
          : `USE_FULL_SCREEN_INTENT is declared${libText(p.attribution)} but the app profile is ${profileText(ctx.profiles)}. Play only allows it for calling and alarm apps.`,
        location: p.location,
        attribution: p.attribution,
        fix: allowed
          ? undefined
          : p.pluginFlag
            ? ownPluginFlagFix(p)
            : removePermissionFix(ctx, p.name),
        hint: ownMetaHint(ctx, p),
      },
    ];
  },
};

export const exactAlarmSchedule: R = {
  id: 'policy.schedule-exact-alarm',
  title: 'SCHEDULE_EXACT_ALARM is denied by default on Android 14+',
  category: 'play-policy',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'medium',
  profileSeverity: { alarm: 'info', reminders: 'low' },
  sourceKeys: ['exact-alarm-schedule', 'exact-alarm-guide'],
  description:
    '`SCHEDULE_EXACT_ALARM` is no longer pre-granted to most newly installed apps that target Android 13+. Calls to `setExact*()` / `setAlarmClock()` throw ' +
    '`SecurityException` without it, so code must check `AlarmManager.canScheduleExactAlarms()`. Libraries (for example react-native-notify-kit / Notifee) ' +
    'declare it in their own manifest, so every app that installs them inherits it.',
  fixHint:
    'If you do not need exact timing, remove it with tools:node="remove" (or Expo blockedPermissions) and use inexact alarms or WorkManager. Otherwise guard every exact alarm with canScheduleExactAlarms().',
  tags: ['exact alarm permission policy', 'SCHEDULE_EXACT_ALARM'],
  check(ctx) {
    const p = perm(ctx, P('SCHEDULE_EXACT_ALARM'));
    if (!p) return [];
    if (p.maxSdk != null && p.maxSdk <= 32) return []; // only requested where it is auto-granted
    const libs = libraryContributors(p.attribution);
    return [
      {
        ruleId: exactAlarmSchedule.id,
        severity: severityFor(exactAlarmSchedule, ctx.profiles),
        confidence: manifestConfidence(ctx),
        subject: p.name,
        message:
          `SCHEDULE_EXACT_ALARM is declared${libText(p.attribution)}. On Android 14+ it is denied by default for new installs; ` +
          (libs.length
            ? `if you do not use exact alarms from ${libs.join(', ')}, remove it.`
            : 'guard exact alarms with canScheduleExactAlarms().'),
        location: p.location,
        attribution: p.attribution,
        fix: ctx.profiles.includes('alarm')
          ? undefined
          : p.pluginFlag
            ? ownPluginFlagFix(p)
            : removePermissionFix(ctx, p.name),
        hint: ownMetaHint(ctx, p),
      },
    ];
  },
};

export const exactAlarmUse: R = {
  id: 'policy.use-exact-alarm',
  title: 'USE_EXACT_ALARM is only for alarm clock, timer and calendar apps',
  category: 'play-policy',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'critical',
  profileSeverity: { alarm: 'info', reminders: 'high' },
  sourceKeys: ['exact-alarm-use-play', 'exact-alarm-schedule'],
  description:
    '`USE_EXACT_ALARM` is granted at install time, so Google Play restricts it to apps whose core function is an alarm clock, a timer, or calendar event notifications. ' +
    'Other apps that declare it cannot be published. Use `SCHEDULE_EXACT_ALARM` (user-grantable) instead.',
  fixHint:
    'Remove USE_EXACT_ALARM unless the app is an alarm clock, timer or calendar app; use SCHEDULE_EXACT_ALARM or inexact alarms.',
  tags: ['USE_EXACT_ALARM policy', 'exact alarm permission policy'],
  check(ctx) {
    const p = perm(ctx, P('USE_EXACT_ALARM'));
    if (!p) return [];
    return [
      {
        ruleId: exactAlarmUse.id,
        severity: severityFor(exactAlarmUse, ctx.profiles),
        confidence: manifestConfidence(ctx),
        subject: p.name,
        message: `USE_EXACT_ALARM is declared${libText(p.attribution)} (profile: ${profileText(ctx.profiles)}). Play rejects it unless the app's core function is an alarm, timer or calendar.`,
        location: p.location,
        attribution: p.attribution,
        fix: ctx.profiles.includes('alarm')
          ? undefined
          : p.pluginFlag
            ? ownPluginFlagFix(p, '"schedule"')
            : removePermissionFix(ctx, p.name),
        hint: ownMetaHint(ctx, p),
      },
    ];
  },
};

export const batteryOpt: R = {
  id: 'policy.ignore-battery-optimizations',
  title:
    'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS needs a Play-acceptable use case',
  category: 'play-policy',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'high',
  profileSeverity: { calling: 'medium', alarm: 'medium' },
  sourceKeys: ['battery-opt', 'battery-opt-play'],
  description:
    'Google Play prohibits asking for a direct Doze/App Standby exemption unless the core function of the app is adversely affected. ' +
    'Chat or messaging apps that can use FCM high-priority messages are explicitly not acceptable. Any app may open ' +
    '`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS` without this permission.',
  fixHint:
    'Remove the permission and send users to the battery settings list (ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS) instead, or document the acceptable use case in your Play listing.',
  tags: [
    'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS policy',
    'battery optimization Play rejection',
  ],
  check(ctx) {
    const p = perm(ctx, P('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'));
    if (!p) return [];
    return [
      {
        ruleId: batteryOpt.id,
        severity: severityFor(batteryOpt, ctx.profiles),
        confidence: manifestConfidence(ctx),
        subject: p.name,
        message: `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS is declared${libText(p.attribution)} (profile: ${profileText(ctx.profiles)}). Play only accepts it when the app cannot work with FCM/AlarmManager/WorkManager.`,
        location: p.location,
        attribution: p.attribution,
        fix: p.pluginFlag
          ? ownPluginFlagFix(p)
          : removePermissionFix(ctx, p.name),
        hint: ownMetaHint(ctx, p),
      },
    ];
  },
};

export const queryAllPackages: R = {
  id: 'policy.query-all-packages',
  title: 'QUERY_ALL_PACKAGES is a restricted Play permission',
  category: 'play-policy',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'high',
  sourceKeys: ['query-all-packages'],
  description:
    'Google Play treats broad package visibility (`QUERY_ALL_PACKAGES`) as high risk and only allows it when the core purpose needs to see every installed app. ' +
    'OEM "autostart" helper libraries sometimes add it; use targeted `<queries>` entries instead.',
  fixHint:
    'Remove it (tools:node="remove") and declare <queries> for the specific packages or intents you need.',
  check(ctx) {
    const p = perm(ctx, P('QUERY_ALL_PACKAGES'));
    if (!p) return [];
    return [
      {
        ruleId: queryAllPackages.id,
        severity: 'high',
        confidence: manifestConfidence(ctx),
        subject: p.name,
        message: `QUERY_ALL_PACKAGES is declared${libText(p.attribution)}. It needs a Play Console declaration and a core use case.`,
        location: p.location,
        attribution: p.attribution,
        fix: removePermissionFix(ctx, p.name),
      },
    ];
  },
};

export const targetSdkPlayMin: R = {
  id: 'policy.target-sdk-minimum',
  title: 'targetSdk is below the Google Play requirement',
  category: 'play-policy',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'critical',
  sourceKeys: ['play-target-api'],
  description:
    'Google Play requires new apps and app updates to target a recent Android API level. The dated requirements ship in the policy data (`--update-policy` refreshes them).',
  fixHint:
    'Raise targetSdkVersion (and compileSdkVersion) in android/build.gradle, or expo-build-properties for Expo.',
  tags: ['target API level requirement'],
  check(ctx) {
    const t = sdk(ctx);
    if (!t) return [];
    const out: Finding[] = [];
    const reqs = [...ctx.policy.playTargetSdk]
      .filter((r) => r.appliesTo === 'new-apps-and-updates')
      .sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : 1));
    const today = ctx.now.toISOString().slice(0, 10);
    const current = reqs.filter((r) => r.effectiveDate <= today).pop();
    const upcoming = reqs.find((r) => r.effectiveDate > today);
    if (current && t.value < current.minTargetSdk) {
      // A lower-bound guess (version missing from the policy table) cannot prove a violation.
      out.push({
        ruleId: targetSdkPlayMin.id,
        severity: t.lowerBound ? 'low' : 'critical',
        confidence: t.confidence,
        subject: `targetSdk<${current.minTargetSdk}`,
        message: `targetSdk is ${t.value} (from ${t.source}); since ${current.effectiveDate} new apps and updates must target API ${current.minTargetSdk} or higher.`,
        evidence: {
          targetSdk: t.value,
          required: current.minTargetSdk,
          since: current.effectiveDate,
        },
      });
    } else if (upcoming && t.value < upcoming.minTargetSdk) {
      out.push({
        ruleId: targetSdkPlayMin.id,
        severity: t.lowerBound ? 'low' : 'medium',
        confidence: t.confidence,
        subject: `targetSdk<${upcoming.minTargetSdk}`,
        message: `targetSdk is ${t.value} (from ${t.source}); from ${upcoming.effectiveDate} new apps and updates must target API ${upcoming.minTargetSdk}.`,
        evidence: {
          targetSdk: t.value,
          required: upcoming.minTargetSdk,
          from: upcoming.effectiveDate,
        },
      });
    }
    return out;
  },
};

export const targetSdkUnknown: R = {
  id: 'config.target-sdk-unknown',
  title: 'targetSdk could not be determined',
  category: 'project',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'info',
  sourceKeys: ['play-target-api'],
  description:
    'Several rules depend on targetSdk (POST_NOTIFICATIONS, foreground service types, Play minimum). Build once so the merged manifest exists, or pass `--target-sdk <n>`.',
  check(ctx) {
    if (!ctx.project.android.present || sdk(ctx)) return [];
    return [
      {
        ruleId: targetSdkUnknown.id,
        severity: 'info',
        confidence: 'high',
        message:
          'targetSdk is unknown, so targetSdk-dependent rules used conservative defaults. Run a Gradle build (merged manifest) or pass --target-sdk.',
      },
    ];
  },
};

/**
 * Libraries whose own AndroidManifest declares POST_NOTIFICATIONS (merged into
 * the app). Used only when the library is in package.json but not installed.
 * expo-notifications: android/src/main/AndroidManifest.xml declares it in 0.29.14
 * (Expo SDK 52, the oldest supported) and on expo/expo main (checked 2026-12-08).
 */
const LIBS_DECLARING_POST_NOTIFICATIONS: Record<string, string> = {
  'expo-notifications':
    'https://github.com/expo/expo/blob/main/packages/expo-notifications/android/src/main/AndroidManifest.xml',
};

export const postNotifications: R = {
  id: 'manifest.post-notifications-missing',
  title: 'POST_NOTIFICATIONS not declared (Android 13+)',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'high',
  sourceKeys: ['post-notifications'],
  description:
    'Apps that target Android 13 (API 33) or higher must declare `POST_NOTIFICATIONS` and request it at runtime; without it notifications are silently not shown on Android 13+.',
  fixHint:
    'Declare android.permission.POST_NOTIFICATIONS and request it at runtime (PermissionsAndroid / expo-notifications requestPermissionsAsync).',
  tags: ['notifications not showing Android 13', 'POST_NOTIFICATIONS'],
  check(ctx) {
    const a = ctx.project.android;
    if (!a.present || a.effective.source === 'none' || !showsNotifications(ctx))
      return [];
    const declared = perm(ctx, P('POST_NOTIFICATIONS'));
    // android:maxSdkVersion below 33 means the permission does not exist on Android 13+.
    if (declared && !(declared.maxSdk != null && declared.maxSdk < 33))
      return [];
    const t = sdk(ctx);
    if (t && t.value < 33) return [];
    // Listed but not installed: its own manifest (which declares the permission) was not read.
    // Not when the merged manifest is the input (libraries are already in it) or the app removed it.
    const unread =
      a.effective.source !== 'merged' &&
      !a.effective.removedPermissions.has(P('POST_NOTIFICATIONS'))
        ? Object.keys(LIBS_DECLARING_POST_NOTIFICATIONS).filter(
            (lib) =>
              ctx.project.hasDep(lib) &&
              !a.libraryManifests.some((m) => m.pkg === lib)
          )
        : [];
    if (unread.length) return [];
    // Only this package (no push/notification library): the app may not post notifications at all.
    const libs = androidPushLibraries(ctx);
    const conditional = libs.length === 0;
    const base = conditional ? 'medium' : 'high';
    const message = conditional
      ? t
        ? `targetSdk ${t.value} and POST_NOTIFICATIONS is not declared. No notification library was found; if this app shows notifications, they will not show on Android 13+ until you declare and request it.`
        : 'POST_NOTIFICATIONS is not declared (targetSdk unknown). No notification library was found; if this app shows notifications, it is required when targeting API 33+.'
      : t
        ? `targetSdk ${t.value} but POST_NOTIFICATIONS is not declared: notifications will not show on Android 13+.`
        : 'POST_NOTIFICATIONS is not declared (targetSdk unknown); required when targeting API 33+.';
    return [
      {
        ruleId: postNotifications.id,
        severity: t ? base : conditional ? 'low' : 'medium',
        confidence: t ? manifestConfidence(ctx) : 'low',
        subject: P('POST_NOTIFICATIONS'),
        message,
        location: a.appManifest
          ? { file: a.appManifest.file, line: a.appManifest.root.line }
          : ctx.project.expo?.file
            ? { file: ctx.project.expo.file }
            : undefined,
        fix: addPermissionFix(ctx, P('POST_NOTIFICATIONS'), true),
      },
    ];
  },
};

// --- Foreground services ----------------------------------------------------

const fgsPermFor = (ctx: CheckContext, type: string) =>
  ctx.policy.fgsTypePermissions[type];

/**
 * Library foreground services that are only started when the app turns them on.
 * expo-location declares LocationTaskService (type "location") in its own manifest, but
 * its config plugin adds FOREGROUND_SERVICE_LOCATION only when isAndroidForegroundServiceEnabled
 * (default: isAndroidBackgroundLocationEnabled) is on:
 * https://github.com/expo/expo/blob/main/packages/expo-location/plugin/src/withLocation.ts
 */
const FGS_LIBRARY_SWITCHES: Record<
  string,
  {
    enabled(props: Record<string, unknown> | undefined): boolean;
    how: string;
    fix: string;
  }
> = {
  'expo-location': {
    enabled: (p) =>
      Boolean(
        p?.isAndroidForegroundServiceEnabled ??
        p?.isAndroidBackgroundLocationEnabled ??
        false
      ),
    how: 'expo-location adds it when isAndroidForegroundServiceEnabled (or isAndroidBackgroundLocationEnabled) is on in its config plugin',
    fix: 'set isAndroidForegroundServiceEnabled: true in the expo-location config plugin (it adds FOREGROUND_SERVICE_LOCATION)',
  },
};

const isLibraryOnly = (a: Parameters<typeof libraryContributors>[0]) =>
  !!a?.length && libraryContributors(a).length === a.length;

export const fgsTypePermission: R = {
  id: 'manifest.fgs-type-permission-missing',
  title:
    'Foreground service type without its FOREGROUND_SERVICE_<TYPE> permission',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'critical',
  sourceKeys: ['fgs-types-14'],
  description:
    'When targeting Android 14+, each foreground service type needs its matching `FOREGROUND_SERVICE_<TYPE>` permission; `startForeground()` throws a `SecurityException` otherwise. ' +
    'A service that only a library declares, and that the app never starts in the foreground, does not crash: those findings are `low` and worded "if you start this service". ' +
    'When the library has a known switch (expo-location: `isAndroidForegroundServiceEnabled`) that is on, the finding stays `critical`.',
  fixHint:
    'Declare the matching FOREGROUND_SERVICE_<TYPE> permission next to FOREGROUND_SERVICE.',
  check(ctx) {
    const t = sdk(ctx);
    if (t && t.value < 34) return [];
    const out: Finding[] = [];
    for (const c of ctx.project.android.effective.components) {
      if (c.kind !== 'service') continue;
      for (const type of c.foregroundServiceTypes) {
        const need = fgsPermFor(ctx, type);
        if (!need || perm(ctx, need)) continue;
        const base: Pick<
          Finding,
          'ruleId' | 'confidence' | 'subject' | 'location' | 'attribution'
        > = {
          ruleId: fgsTypePermission.id,
          confidence: t ? manifestConfidence(ctx) : 'low',
          subject: `${c.name}:${type}`,
          location: c.location,
          attribution: c.attribution,
        };
        const problem = `Service ${c.name}${libText(c.attribution)} uses foregroundServiceType="${type}" but ${need} is not declared.`;
        let conditional = isLibraryOnly(c.attribution);
        let how: string | undefined;
        let switchFix: string | undefined;
        if (conditional) {
          for (const lib of libraryContributors(c.attribution)) {
            const sw = FGS_LIBRARY_SWITCHES[lib];
            if (!sw) continue;
            how = sw.how;
            switchFix = sw.fix;
            const props = ctx.project.expo?.pluginProps[lib] as
              Record<string, unknown> | undefined;
            // Only an Expo config tells us the switch; in a bare app it stays unknown.
            if (ctx.project.expo && sw.enabled(props)) conditional = false;
          }
        }
        if (!conditional) {
          out.push({
            ...base,
            severity: t ? 'critical' : 'high',
            message: problem,
            fix: addPermissionFix(ctx, need, true),
          });
          continue;
        }
        out.push({
          ...base,
          severity: 'low',
          message:
            `${problem} The service comes from a library: if you start it as a foreground service, startForeground() throws a SecurityException on Android 14+. ` +
            `A declared service that is never started does not crash${how ? `; ${how}` : ''}.`,
          fix: {
            kind: 'manual',
            safe: false,
            automatic: false,
            description: switchFix
              ? `Only if you start this service: ${switchFix}. Otherwise nothing to do.`
              : `Only if you start this service: declare ${need} (Play then asks for the foreground service declaration). Otherwise nothing to do, or drop the service with tools:node="remove".`,
            params: { permission: need },
          },
        });
      }
    }
    return out;
  },
};

export const fgsTypeMissing: R = {
  id: 'manifest.fgs-type-missing',
  title: 'FOREGROUND_SERVICE declared but no foreground service type',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'high',
  sourceKeys: ['fgs-types-14'],
  description:
    'Apps targeting Android 14+ must declare `android:foregroundServiceType` on every foreground service and the matching type permission, or `startForeground()` throws ' +
    '`MissingForegroundServiceTypeException`. Libraries that add `FOREGROUND_SERVICE` but leave the type to you (for example notify-kit/Notifee foreground services) need a manifest override.',
  fixHint:
    'Override the library service in your manifest with tools:node="merge" and android:foregroundServiceType="<type>", plus the FOREGROUND_SERVICE_<TYPE> permission. If you never start a foreground service, remove FOREGROUND_SERVICE.',
  check(ctx) {
    const t = sdk(ctx);
    if (t && t.value < 34) return [];
    const fgs = perm(ctx, P('FOREGROUND_SERVICE'));
    if (!fgs) return [];
    const typed = ctx.project.android.effective.components.some(
      (c) => c.kind === 'service' && c.foregroundServiceTypes.length
    );
    const typePerms = [
      ...ctx.project.android.effective.permissions.keys(),
    ].some((k) => k.startsWith('android.permission.FOREGROUND_SERVICE_'));
    if (typed || typePerms) return [];
    return [
      {
        ruleId: fgsTypeMissing.id,
        severity: t ? 'high' : 'medium',
        confidence: t ? manifestConfidence(ctx) : 'low',
        subject: fgs.name,
        message: `FOREGROUND_SERVICE is declared${libText(fgs.attribution)} but no service declares a foregroundServiceType; startForeground() will crash on Android 14+ for targetSdk ${t?.value ?? '34+'}.`,
        location: fgs.location,
        attribution: fgs.attribution,
      },
    ];
  },
};

export const fgsSpecialUse: R = {
  id: 'manifest.fgs-special-use-subtype-missing',
  title:
    'specialUse foreground service without PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'medium',
  sourceKeys: ['fgs-special-use'],
  description:
    'A `specialUse` foreground service should declare a `<property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="..."/>` explaining the use case; Google Play reviews it with the FGS declaration.',
  fixHint:
    'Add the PROPERTY_SPECIAL_USE_FGS_SUBTYPE <property> inside the <service>.',
  check(ctx) {
    return ctx.project.android.effective.components
      .filter(
        (c) =>
          c.kind === 'service' &&
          c.foregroundServiceTypes.includes('specialUse') &&
          !c.properties['android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE']
      )
      .map((c) => ({
        ruleId: fgsSpecialUse.id,
        severity: 'medium' as const,
        confidence: manifestConfidence(ctx),
        subject: c.name,
        message: `Service ${c.name}${libText(c.attribution)} is specialUse but has no PROPERTY_SPECIAL_USE_FGS_SUBTYPE property.`,
        location: c.location,
        attribution: c.attribution,
      }));
  },
};

export const fgsPlayDeclaration: R = {
  id: 'policy.fgs-declaration',
  title: 'Foreground service types need a Play Console declaration',
  category: 'play-policy',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'info',
  sourceKeys: ['fgs-play-declaration', 'fgs-play-policy'],
  description:
    'Apps targeting Android 14+ that use foreground services must declare each type and its user-facing use case in Play Console (App content > Foreground service permissions), often with a video.',
  fixHint:
    'Fill in the Foreground service permissions declaration in Play Console for each listed type.',
  check(ctx) {
    const t = sdk(ctx);
    if (t && t.value < 34) return [];
    const types = new Map<string, string[]>();
    for (const c of ctx.project.android.effective.components) {
      if (c.kind !== 'service') continue;
      for (const ty of c.foregroundServiceTypes) {
        const l = types.get(ty) ?? [];
        l.push(
          ...(libraryContributors(c.attribution).length
            ? libraryContributors(c.attribution)
            : ['app'])
        );
        types.set(ty, l);
      }
    }
    return [...types.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([ty, libs]) => ({
        ruleId: fgsPlayDeclaration.id,
        severity: 'info' as const,
        confidence: manifestConfidence(ctx),
        subject: ty,
        message: `Foreground service type "${ty}" (from ${[...new Set(libs)].join(', ')}) must be declared in Play Console.`,
      }));
  },
};

export const fgsBootRestricted: R = {
  id: 'manifest.fgs-boot-completed-restricted',
  title:
    'BOOT_COMPLETED cannot start some foreground service types (Android 15)',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'medium',
  sourceKeys: ['fgs-boot-15'],
  description:
    'Apps targeting Android 15 cannot launch certain foreground service types (dataSync, camera, mediaPlayback, phoneCall, mediaProjection, microphone) from a `BOOT_COMPLETED` receiver; the system throws `ForegroundServiceStartNotAllowedException`.',
  fixHint:
    'Do not start these foreground service types from the boot receiver; schedule work with WorkManager instead.',
  check(ctx) {
    const t = sdk(ctx);
    if (!t || t.value < 35) return [];
    const eff = ctx.project.android.effective;
    const bootReceivers = eff.components.filter(
      (c) =>
        c.kind === 'receiver' &&
        c.actions.includes('android.intent.action.BOOT_COMPLETED')
    );
    if (!bootReceivers.length || !perm(ctx, P('RECEIVE_BOOT_COMPLETED')))
      return [];
    const restricted = new Set(ctx.policy.fgsBootRestrictedTypes);
    const out: Finding[] = [];
    for (const c of eff.components) {
      if (c.kind !== 'service') continue;
      const hit = c.foregroundServiceTypes.filter((x) => restricted.has(x));
      if (!hit.length) continue;
      // Only flag when the same library ships the boot receiver and the service.
      const libs = new Set(libraryContributors(c.attribution));
      const sameLib = bootReceivers.find(
        (r) =>
          libraryContributors(r.attribution).some((l) => libs.has(l)) ||
          (libs.size === 0 && libraryContributors(r.attribution).length === 0)
      );
      if (!sameLib) continue;
      out.push({
        ruleId: fgsBootRestricted.id,
        severity: 'medium',
        confidence: 'medium',
        subject: c.name,
        message: `${c.name}${libText(c.attribution)} is a ${hit.join('|')} foreground service and ${sameLib.name} listens for BOOT_COMPLETED; starting it from boot fails on Android 15.`,
        location: c.location,
        attribution: c.attribution,
      });
    }
    return out;
  },
};

/** Android 15: these types share a 6-hour-per-24-hours budget, then Service.onTimeout(). */
const FGS_TIMEOUT_TYPES = ['dataSync', 'mediaProcessing'];

export const fgsDataSyncTimeout: R = {
  id: 'manifest.fgs-data-sync-timeout',
  title:
    'dataSync / mediaProcessing foreground services time out after 6 hours (Android 15)',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'low',
  sourceKeys: ['fgs-datasync-15'],
  description:
    'On Android 15, `dataSync` foreground services (and the new `mediaProcessing` type) may run for 6 hours in a 24-hour period; then `Service.onTimeout()` is called and the service must stop.',
  fixHint:
    'Implement Service.onTimeout(int, int) and stop the service, or move the work to WorkManager / user-initiated data transfer jobs.',
  check(ctx) {
    const t = sdk(ctx);
    if (!t || t.value < 35) return [];
    return ctx.project.android.effective.components
      .filter(
        (c) =>
          c.kind === 'service' &&
          c.foregroundServiceTypes.some((ty) => FGS_TIMEOUT_TYPES.includes(ty))
      )
      .map((c) => ({
        ruleId: fgsDataSyncTimeout.id,
        severity: 'low' as const,
        confidence: manifestConfidence(ctx),
        subject: c.name,
        message: `${c.name}${libText(c.attribution)} is a ${c.foregroundServiceTypes.filter((ty) => FGS_TIMEOUT_TYPES.includes(ty)).join('|')} foreground service; on Android 15 it gets 6 hours per 24 hours before onTimeout().`,
        location: c.location,
        attribution: c.attribution,
      }));
  },
};

// --- FCM wiring ----------------------------------------------------------------

export const fcmMultipleServices: R = {
  id: 'manifest.fcm-multiple-messaging-services',
  title: 'More than one FirebaseMessagingService (MESSAGING_EVENT) is declared',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'medium',
  sourceKeys: ['fcm-receive'],
  description:
    "Android delivers the `com.google.firebase.MESSAGING_EVENT` intent to a single service. When two libraries (for example expo-notifications and @react-native-firebase/messaging, or OneSignal) each declare one, only one of them receives messages, so the other library's handlers never fire.",
  fixHint:
    'Keep one FCM library as the receiver, or remove the extra service with tools:node="remove" and forward messages yourself.',
  tags: [
    'onMessageReceived not called',
    'setBackgroundMessageHandler not called',
  ],
  check(ctx) {
    const services = ctx.project.android.effective.components.filter(
      (c) =>
        c.kind === 'service' &&
        c.actions.includes('com.google.firebase.MESSAGING_EVENT') &&
        c.name !== 'com.google.firebase.messaging.FirebaseMessagingService'
    );
    if (services.length < 2) return [];
    return [
      {
        ruleId: fcmMultipleServices.id,
        severity: 'medium',
        confidence: manifestConfidence(ctx),
        subject: services
          .map((s) => s.name)
          .sort()
          .join('+'),
        message: `${services.length} MESSAGING_EVENT services are declared: ${services.map((s) => `${s.name} (${addedBy(s.attribution)})`).join('; ')}. Only one receives FCM messages.`,
        location: services[0]!.location,
        attribution: services.flatMap((s) => s.attribution),
      },
    ];
  },
};

export const fcmDefaultChannel: R = {
  id: 'manifest.fcm-default-channel-missing',
  title: 'No default FCM notification channel',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'low',
  sourceKeys: ['fcm-default-channel'],
  description:
    'Notification messages that arrive without a channel id use `com.google.firebase.messaging.default_notification_channel_id`; without it FCM posts to a generic fallback channel the user cannot tell apart from others.',
  fixHint:
    'Create your channel at startup and set the meta-data com.google.firebase.messaging.default_notification_channel_id (expo-notifications: defaultChannel plugin option).',
  check(ctx) {
    if (!usesFcm(ctx) || ctx.project.android.effective.source === 'none')
      return [];
    if (
      ctx.project.android.effective.metaData.has(
        'com.google.firebase.messaging.default_notification_channel_id'
      )
    )
      return [];
    if (
      ctx.project.kind === 'expo-managed' &&
      ctx.project.expo?.source !== 'cli-introspect'
    )
      return [];
    return [
      {
        ruleId: fcmDefaultChannel.id,
        severity: 'low',
        confidence: manifestConfidence(ctx),
        subject: 'default_notification_channel_id',
        message:
          'FCM is used but com.google.firebase.messaging.default_notification_channel_id is not set.',
        location: ctx.project.android.appManifest
          ? {
              file: ctx.project.android.appManifest.file,
              line: ctx.project.android.appManifest.applicationLine,
            }
          : undefined,
      },
    ];
  },
};

export const fcmDefaultIcon: R = {
  id: 'manifest.fcm-default-icon-missing',
  title: 'No default FCM notification icon',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'low',
  sourceKeys: ['fcm-default-channel'],
  description:
    'Notification messages displayed by the FCM SDK use `com.google.firebase.messaging.default_notification_icon`; without it Android shows the launcher icon, which renders as a white square on many devices.',
  fixHint:
    'Add a monochrome notification icon and set com.google.firebase.messaging.default_notification_icon (expo-notifications: icon plugin option).',
  tags: ['notification icon white square'],
  check(ctx) {
    if (!usesFcm(ctx) || ctx.project.android.effective.source === 'none')
      return [];
    if (
      ctx.project.android.effective.metaData.has(
        'com.google.firebase.messaging.default_notification_icon'
      )
    )
      return [];
    if (ctx.project.kind === 'expo-managed') {
      if (ctx.project.expo?.source !== 'cli-introspect') {
        const props = ctx.project.expo?.pluginProps['expo-notifications'] as
          { icon?: string } | undefined;
        if (props?.icon || ctx.project.expo?.config.notification?.icon)
          return [];
      }
    }
    return [
      {
        ruleId: fcmDefaultIcon.id,
        severity: 'low',
        confidence: manifestConfidence(ctx),
        subject: 'default_notification_icon',
        message:
          'FCM is used but com.google.firebase.messaging.default_notification_icon is not set; background notifications may show a white square icon.',
        location: ctx.project.android.appManifest
          ? {
              file: ctx.project.android.appManifest.file,
              line: ctx.project.android.appManifest.applicationLine,
            }
          : undefined,
      },
    ];
  },
};

export const googleServicesJson: R = {
  id: 'config.google-services-json-missing',
  title: 'google-services.json missing',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'high',
  sourceKeys: ['fcm-android-setup'],
  description:
    'Firebase Cloud Messaging on Android needs `google-services.json` (in `android/app/`, or `expo.android.googleServicesFile` for Expo). Without it, getToken() fails and no push arrives.',
  fixHint:
    'Download google-services.json from the Firebase console into android/app/ (Expo: set android.googleServicesFile).',
  check(ctx) {
    const needs =
      ctx.project.hasDep('@react-native-firebase/messaging') ||
      ctx.project.hasDep('@react-native-firebase/app');
    const expoFcm =
      ctx.project.hasDep('expo-notifications') && ctx.project.kind !== 'bare';
    if (
      !(needs || expoFcm) ||
      ctx.project.android.googleServicesJson ||
      !ctx.project.android.present
    )
      return [];
    return [
      {
        ruleId: googleServicesJson.id,
        severity: needs ? 'high' : 'medium',
        confidence: 'high',
        subject: 'google-services.json',
        message: needs
          ? '@react-native-firebase is a dependency but android/app/google-services.json was not found.'
          : 'expo-notifications is a dependency but no google-services.json is configured (expo.android.googleServicesFile); Android push tokens need FCM credentials.',
        location: ctx.project.expo?.file
          ? { file: ctx.project.expo.file }
          : undefined,
      },
    ];
  },
};

export const compileBelowTarget: R = {
  id: 'config.compile-sdk-below-target',
  title: 'compileSdk is lower than targetSdk',
  category: 'android',
  platform: 'android',
  scope: 'project',
  defaultSeverity: 'medium',
  sourceKeys: ['sdk-levels'],
  description:
    'compileSdk should be at least targetSdk; otherwise the APIs you need to handle the new behaviour (for example `canUseFullScreenIntent()`, foreground service types) are not available at compile time.',
  fixHint: 'Set compileSdkVersion >= targetSdkVersion.',
  check(ctx) {
    const t = sdk(ctx);
    const c = ctx.project.android.compileSdk;
    if (!t || !c || c.value >= t.value) return [];
    return [
      {
        ruleId: compileBelowTarget.id,
        severity: 'medium',
        confidence:
          c.confidence === 'high' && t.confidence === 'high'
            ? 'high'
            : 'medium',
        subject: 'compileSdk',
        message: `compileSdk ${c.value} (${c.source}) is lower than targetSdk ${t.value} (${t.source}).`,
      },
    ];
  },
};

export const androidRules: R[] = [
  fsiRestricted,
  exactAlarmSchedule,
  exactAlarmUse,
  batteryOpt,
  queryAllPackages,
  targetSdkPlayMin,
  targetSdkUnknown,
  postNotifications,
  fgsTypePermission,
  fgsTypeMissing,
  fgsSpecialUse,
  fgsPlayDeclaration,
  fgsBootRestricted,
  fgsDataSyncTimeout,
  fcmMultipleServices,
  fcmDefaultChannel,
  fcmDefaultIcon,
  googleServicesJson,
  compileBelowTarget,
];
