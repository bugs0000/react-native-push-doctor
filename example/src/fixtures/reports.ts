/**
 * Copied from packages/react-native-push-doctor/src/ui/__fixtures__/reports.ts
 * (fixtures are not published). Used by the Gallery screen only.
 */
import type {
  DeviceInfo,
  DiagnosisItem,
  DiagnosisReport,
  FixResult,
  Severity,
  Status,
  UseDiagnosisResult,
} from 'react-native-push-doctor';

export const SAMSUNG: DeviceInfo = {
  platform: 'android',
  manufacturer: 'samsung',
  brand: 'samsung',
  model: 'Galaxy A22 5G',
  rom: 'oneui',
  romName: 'One UI',
  romVersion: '5.1',
  sdkInt: 33,
  osVersion: '13',
  makerKey: 'samsung',
  makerName: 'Samsung',
  aggressiveness: 4,
};

export const IPHONE: DeviceInfo = {
  platform: 'ios',
  manufacturer: 'Apple',
  brand: 'Apple',
  model: 'iPhone 16',
  rom: 'ios',
  romName: 'iOS',
  romVersion: '26.1',
  sdkInt: null,
  osVersion: '26.1',
  makerKey: null,
  makerName: null,
  aggressiveness: null,
};

export function item(
  id: string,
  status: Status,
  severity: Severity,
  extra: Partial<DiagnosisItem> = {}
): DiagnosisItem {
  return {
    id,
    title: `${id} title`,
    detail: `${id} detail`,
    severity,
    baseSeverity: severity,
    status,
    confidence: 'certain',
    source: {
      api: 'Test.api',
      url: 'https://developer.android.com/',
      kind: 'api',
    },
    evidence: { sample: true },
    platform:
      id.startsWith('ios.') || id.startsWith('apns.') ? 'ios' : 'android',
    ...extra,
  };
}

const openSettings = (
  purpose: NonNullable<DiagnosisItem['fix']>['purpose'],
  label = 'Open'
) => ({
  kind: 'open-settings' as const,
  purpose,
  label,
});

export function androidProblems(): DiagnosisReport {
  const items: DiagnosisItem[] = [
    item('android.channel.blocked', 'problem', 'critical', {
      subject: 'messages',
      evidence: { channelId: 'messages', importance: 0, name: 'Messages' },
      fix: { ...openSettings('channel-notifications'), channelId: 'messages' },
    }),
    item('android.battery.restricted', 'problem', 'high', {
      fix: openSettings('battery-usage-detail'),
      evidence: {
        isIgnoringBatteryOptimizations: false,
        isBackgroundRestricted: true,
        sdk: 33,
      },
    }),
    item('android.process.killed', 'problem', 'medium', {
      confidence: 'heuristic',
      source: {
        api: 'ActivityManager.getHistoricalProcessExitReasons',
        url: 'https://developer.android.com/',
        kind: 'heuristic',
      },
    }),
    item('android.standby.bucket', 'problem', 'medium'),
    item('oem.sleeping-apps', 'unknown', 'medium', {
      fix: openSettings('sleeping-apps'),
    }),
    item('android.dnd.active', 'problem', 'low', { fix: openSettings('dnd') }),
    item('android.notifications.permission-denied', 'ok', 'critical'),
    item('android.gms.unavailable', 'ok', 'critical'),
    item('fcm.token.missing', 'ok', 'critical'),
    item('android.data-saver.restricted', 'ok', 'medium'),
    item('android.hibernation.eligible', 'ok', 'medium'),
    item('android.exact-alarm.denied', 'not_applicable', 'info'),
    item('device.info', 'ok', 'info'),
  ];
  return report(items, SAMSUNG, 'chat', 31);
}

export function androidUnknownOnly(): DiagnosisReport {
  const r = androidProblems();
  r.items = r.items.map((i) =>
    i.status === 'problem' ? { ...i, status: 'ok' as const } : i
  );
  r.score = 96;
  return r;
}

export function iosAllGood(): DiagnosisReport {
  const items = [
    'ios.notifications.denied',
    'ios.alerts.disabled',
    'ios.sound.disabled',
    'ios.time-sensitive.disabled',
    'ios.scheduled-summary.enabled',
    'ios.background-refresh.disabled',
    'ios.low-power-mode.on',
    'apns.registration.missing',
  ].map((id) => item(id, 'ok', 'medium'));
  return report(items, IPHONE, 'chat', 100);
}

export function iosProblems(): DiagnosisReport {
  const r = iosAllGood();
  r.items = r.items.map((i) => {
    if (i.id === 'ios.time-sensitive.disabled') {
      return {
        ...i,
        status: 'problem',
        severity: 'high',
        fix: { kind: 'open-settings', label: 'Open' },
      };
    }
    if (i.id === 'ios.scheduled-summary.enabled') {
      return {
        ...i,
        status: 'problem',
        severity: 'medium',
        fix: { kind: 'open-settings', label: 'Open' },
      };
    }
    return i;
  });
  r.score = 72;
  return r;
}

export function report(
  items: DiagnosisItem[],
  device: DeviceInfo,
  profile: string | null,
  score: number
): DiagnosisReport {
  const counts = { ok: 0, problem: 0, unknown: 0, not_applicable: 0 };
  items.forEach((i) => counts[i.status]++);
  return {
    schemaVersion: 1,
    items,
    score,
    profile,
    device,
    datasetVersion: '0.1.0',
    datasetSource: 'bundled',
    generatedAt: new Date().toISOString(),
    libraryVersion: '0.1.0',
    durationMs: 42,
    counts,
  };
}

export function fixResult(
  before: DiagnosisItem,
  stateChanged: FixResult['stateChanged'],
  opened: FixResult['opened'] = {
    candidateId: 'samsung.battery-usage-detail.oneui5',
    kind: 'oem',
  }
): FixResult {
  return {
    itemId: before.id,
    subject: before.subject,
    opened,
    attempts: [],
    stateChanged,
    before,
    durationMs: 1200,
  };
}

/** A controllable UseDiagnosisResult for render tests. */
export function fakeDiagnosis(
  initial: DiagnosisReport | null,
  over: Partial<UseDiagnosisResult> = {}
): UseDiagnosisResult & {
  calls: {
    fix: DiagnosisItem[];
    attest: [DiagnosisItem, boolean][];
    refresh: number;
  };
} {
  const calls = {
    fix: [] as DiagnosisItem[],
    attest: [] as [DiagnosisItem, boolean][],
    refresh: 0,
  };
  return {
    report: initial,
    loading: false,
    error: null,
    fixing: null,
    lastFix: null,
    refresh: async () => {
      calls.refresh++;
      return initial;
    },
    fix: async (it) => {
      const i =
        typeof it === 'string'
          ? (initial?.items.find((x) => x.id === it) as DiagnosisItem)
          : it;
      calls.fix.push(i);
      return fixResult(i, true);
    },
    attest: async (it, v) => {
      calls.attest.push([it as DiagnosisItem, v]);
    },
    ...over,
    calls,
  };
}
