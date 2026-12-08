import type { PolicyData } from '../policy/policy';
import {
  OWN_PLUGIN_META,
  type EffectivePermission,
  type ProjectModel,
} from '../project/load';
import {
  SEVERITIES,
  type Attribution,
  type Finding,
  type Profile,
  type RuleMeta,
  type Severity,
} from '../types';

export interface CheckContext {
  project: ProjectModel;
  profiles: Profile[];
  policy: PolicyData;
  now: Date;
}

export const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

/** Severity for the declared profiles: the least severe of the profiles wins (an app that is chat + calling may use calling permissions). */
export function severityFor(
  meta: Pick<RuleMeta, 'defaultSeverity' | 'profileSeverity'>,
  profiles: readonly Profile[]
): Severity {
  if (!profiles.length || !meta.profileSeverity) return meta.defaultSeverity;
  let best: Severity | undefined;
  for (const p of profiles) {
    const s = meta.profileSeverity[p] ?? meta.defaultSeverity;
    if (best === undefined || SEVERITY_RANK[s] < SEVERITY_RANK[best]) best = s;
  }
  return best ?? meta.defaultSeverity;
}

export function bumpSeverity(s: Severity, by: number): Severity {
  const idx = SEVERITIES.indexOf(s) - by;
  return SEVERITIES[Math.max(0, Math.min(SEVERITIES.length - 1, idx))]!;
}

export function perm(
  ctx: CheckContext,
  name: string
): EffectivePermission | undefined {
  return ctx.project.android.effective.permissions.get(name);
}

export function addedBy(a: Attribution[] | undefined): string {
  if (!a || !a.length) return 'unknown';
  return a.map((x) => x.library).join(', ');
}

/** Non-app contributors (libraries), used to word "added by <lib>" messages. */
export function libraryContributors(a: Attribution[] | undefined): string[] {
  return (a ?? [])
    .filter((x) => x.library !== 'app' && !x.library.startsWith('app config'))
    .map((x) => x.library);
}

export function profileText(profiles: readonly Profile[]): string {
  return profiles.length ? profiles.join(', ') : 'not set';
}

/**
 * Standard "remove a permission" fix: tools:node="remove" for native projects,
 * android.blockedPermissions for Expo managed projects.
 */
/** Dynamic Expo configs (app.config.js/ts) are never rewritten by --fix. */
const dynamicExpo = (ctx: CheckContext) => !!ctx.project.expo?.dynamic;

export function removePermissionFix(
  ctx: CheckContext,
  permission: string,
  safe = false
): Finding['fix'] {
  const expoManaged = ctx.project.kind === 'expo-managed';
  return expoManaged
    ? {
        kind: 'expo-block-permission',
        safe,
        ...(dynamicExpo(ctx) ? { automatic: false } : {}),
        description: `Add "${permission}" to expo.android.blockedPermissions in ${ctx.project.expo?.file ?? 'app.json'}`,
        params: { permission },
      }
    : {
        kind: 'manifest-remove-permission',
        safe,
        description: `Add <uses-permission android:name="${permission}" tools:node="remove" /> to android/app/src/main/AndroidManifest.xml`,
        params: { permission },
      };
}

export function addPermissionFix(
  ctx: CheckContext,
  permission: string,
  safe = true
): Finding['fix'] {
  const expoManaged = ctx.project.kind === 'expo-managed';
  return expoManaged
    ? {
        kind: 'expo-add-permission',
        safe,
        ...(dynamicExpo(ctx) ? { automatic: false } : {}),
        description: `Add "${permission}" to expo.android.permissions in ${ctx.project.expo?.file ?? 'app.json'}`,
        params: { permission },
      }
    : {
        kind: 'manifest-add-permission',
        safe,
        description: `Add <uses-permission android:name="${permission}" /> to android/app/src/main/AndroidManifest.xml`,
        params: { permission },
      };
}

export const P = (short: string) => `android.permission.${short}`;

/**
 * Push / notification libraries. One list for `config.no-push-library` and the
 * rules that assume the app posts notifications (POST_NOTIFICATIONS severity).
 * react-native-push-doctor itself is NOT one: it diagnoses, it does not deliver.
 */
export const PUSH_LIBRARIES: readonly string[] = [
  'expo-notifications',
  '@react-native-firebase/messaging',
  'react-native-notify-kit',
  '@notifee/react-native',
  'react-native-onesignal',
  'react-native-notifications',
  'react-native-push-notification',
  '@react-native-community/push-notification-ios',
  '@braze/react-native-sdk',
  'customerio-reactnative',
  'react-native-firebase',
];

export function pushLibraries(ctx: CheckContext): string[] {
  return PUSH_LIBRARIES.filter((d) => ctx.project.hasDep(d));
}

/**
 * Fix for a restricted permission added by one of our own config plugin flags:
 * turn the flag off (editing the generated manifest would be undone by prebuild).
 * `keep` = the flag value that is acceptable instead (e.g. exactAlarm "schedule").
 */
export function ownPluginFlagFix(
  p: EffectivePermission,
  keep?: string
): Finding['fix'] {
  const f = p.pluginFlag!;
  return {
    kind: 'manual',
    safe: false,
    automatic: false,
    description:
      `Turn the flag off: ${keep ? `set "${f.flag}": ${keep} or ` : ''}remove "${f.flag}" (or set it to false) in the react-native-push-doctor plugin options in ${f.file}` +
      `${f.line ? `:${f.line}` : ''}, then run npx expo prebuild --clean.`,
    params: { permission: p.name, flag: f.flag },
  };
}

/** Bare apps that opted in by hand: the matching com.pushdoctor.allow_* meta-data goes with the permission. */
export function ownMetaHint(
  ctx: CheckContext,
  p: EffectivePermission
): string | undefined {
  if (p.pluginFlag) return undefined;
  const meta = OWN_PLUGIN_META[p.name];
  if (!meta || !ctx.project.android.effective.metaData.has(meta))
    return undefined;
  return `If you remove ${p.name.replace('android.permission.', '')}, also remove the <meta-data android:name="${meta}"> opt-in, so react-native-push-doctor stops offering that restricted action.`;
}
