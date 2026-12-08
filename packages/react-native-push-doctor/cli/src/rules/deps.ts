/** Dependency and project-level rules. Library status is data (policy-data.json `deprecatedLibraries`). */
import type { Finding } from '../types';
import type { RuleDef } from './define';
import { pushLibraries, type CheckContext } from './context';

type R = RuleDef<CheckContext>;

export const deprecatedLibrary: R = {
  id: 'config.deprecated-library',
  title: 'Archived or unmaintained notification/background library',
  category: 'dependencies',
  platform: 'both',
  scope: 'project',
  defaultSeverity: 'medium',
  sourceKeys: ['deps-status'],
  description:
    'Archived libraries get no fixes for new Android/iOS behaviour (Android 14/15 foreground service types, exact alarms, POST_NOTIFICATIONS). The list, with each repo status and its replacement, ships in the policy data.',
  fixHint: 'Move to the maintained replacement shown.',
  tags: [
    'react-native-background-timer replacement',
    'notifee archived',
    'react-native-push-notification alternative',
  ],
  check(ctx) {
    const out: Finding[] = [];
    for (const lib of ctx.policy.deprecatedLibraries) {
      if (!ctx.project.hasDep(lib.package)) continue;
      const version = ctx.project.depVersion(lib.package);
      if (lib.maxMajor != null) {
        const major = parseInt(/(\d+)/.exec(version ?? '')?.[1] ?? 'NaN', 10);
        if (!Number.isFinite(major) || major > lib.maxMajor) continue;
      }
      out.push({
        ruleId: deprecatedLibrary.id,
        severity: lib.severity,
        confidence: 'high',
        subject: lib.package,
        message: `${lib.package}${version ? `@${version}` : ''}: ${lib.message}${lib.replacement ? ` Replacement: ${lib.replacement}.` : ''}`,
        location: { file: 'package.json' },
        hint: lib.url,
        evidence: { status: lib.status, replacement: lib.replacement ?? null },
      });
    }
    return out;
  },
};

export const noPushLibrary: R = {
  id: 'config.no-push-library',
  title: 'No push notification library found',
  category: 'dependencies',
  platform: 'both',
  scope: 'project',
  defaultSeverity: 'info',
  sourceKeys: ['fcm-receive'],
  description:
    'No known push library (expo-notifications, @react-native-firebase/messaging, react-native-notify-kit, OneSignal, ...) is in package.json, so push-specific rules were skipped.',
  check(ctx) {
    if (!ctx.project.pkg) return [];
    if (pushLibraries(ctx).length) return [];
    return [
      {
        ruleId: noPushLibrary.id,
        severity: 'info',
        confidence: 'high',
        message: 'No push notification library is listed in package.json.',
        location: { file: 'package.json' },
      },
    ];
  },
};

export const parseErrors: R = {
  id: 'config.parse-error',
  title: 'A project file could not be parsed',
  category: 'project',
  platform: 'both',
  scope: 'project',
  defaultSeverity: 'high',
  sourceKeys: ['manifest-merge'],
  description:
    'A manifest, plist or entitlements file could not be parsed, so rules that depend on it may be incomplete.',
  check(ctx) {
    return ctx.project.problems.map((p) => ({
      ruleId: parseErrors.id,
      severity: 'high' as const,
      confidence: 'high' as const,
      subject: p.file,
      message: `${p.file}: ${p.message}`,
      location: { file: p.file },
    }));
  },
};

export const noNativeProject: R = {
  id: 'config.project-not-found',
  title: 'No React Native or Expo project found',
  category: 'project',
  platform: 'both',
  scope: 'project',
  defaultSeverity: 'info',
  sourceKeys: ['manifest-merge'],
  description:
    'Nothing to check: no android/ or ios/ folder and no Expo config in this directory. Pass the project root as the first argument.',
  check(ctx) {
    if (ctx.project.kind !== 'unknown') return [];
    return [
      {
        ruleId: noNativeProject.id,
        severity: 'info',
        confidence: 'high',
        message: `No android/, ios/ or Expo config found in ${ctx.project.root}.`,
      },
    ];
  },
};

export const expoUnevaluated: R = {
  id: 'config.expo-config-unevaluated',
  title: 'Dynamic Expo config was not evaluated',
  category: 'expo',
  platform: 'both',
  scope: 'project',
  defaultSeverity: 'info',
  sourceKeys: ['expo-config'],
  description:
    'push-doctor never runs app.config.(js|ts) itself. It asks the local Expo CLI (`expo config --json --type introspect`) and falls back to app.json when the CLI is missing, fails, or `--no-exec` is set; findings then have lower confidence.',
  fixHint:
    'Run `npm install` so node_modules/expo exists, or pass --expo-config <file> with the output of `npx expo config --json --type introspect`.',
  check(ctx) {
    const e = ctx.project.expo;
    if (
      !e ||
      !e.dynamic ||
      e.source === 'cli-introspect' ||
      e.source === 'cli-public' ||
      e.source === 'provided'
    )
      return [];
    return [
      {
        ruleId: expoUnevaluated.id,
        severity: 'info',
        confidence: 'high',
        subject: e.file,
        message: `${e.file} was not evaluated (${e.note ?? 'static fallback'}); results use ${e.source === 'static-json' ? 'app.json' : 'library manifests only'}.`,
        location: e.file ? { file: e.file } : undefined,
      },
    ];
  },
};

export const projectRules: R[] = [
  deprecatedLibrary,
  noPushLibrary,
  parseErrors,
  noNativeProject,
  expoUnevaluated,
];
