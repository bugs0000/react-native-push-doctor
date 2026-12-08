/**
 * fix(item) and openSettings(purpose).
 *
 * Android: try-open -> catch -> next candidate (in native, one call), always
 * ending at app details then Settings root; resolution is never a gate.
 * After launch, wait for AppState "active" and re-check the item.
 */
import {
  findCandidate,
  fillIntent,
  selectCandidates,
  type Candidate,
  type IntentSpec,
  type Purpose,
} from 'android-oem-settings';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import type {
  AttemptOutcome,
  DiagnosisItem,
  FixAttempt,
  FixOptions,
  FixResult,
  IosAuthorizationOption,
  PermissionRequestResult,
} from './contract';
import { itemKey } from './contract';
import { diagnose, state } from './diagnose';
import { deviceMatch } from './items';
import { getNative, PushDoctorError, requireNative } from './native';
import { resolveProbes } from './probes';
import { emitTelemetry, telemetryEnabled } from './telemetry';
import { LIBRARY_VERSION } from './version';

/** Always appended so the user lands somewhere (study A 5.3, XXPermissions chain). */
const GENERIC_FALLBACKS = ['aosp.app-details.package', 'aosp.settings.root'];
const GENERIC_IDS = new Set([
  'aosp.app-details.package',
  'aosp.settings.manage-applications',
  'aosp.settings.application',
  'aosp.settings.root',
]);

export type OpenedInfo = NonNullable<FixResult['opened']>;

export interface OpenSettingsResult {
  opened: FixResult['opened'];
  attempts: FixAttempt[];
}

interface NativeOpenResult {
  openedIndex: number | null;
  attempts: { index: number; outcome: AttemptOutcome; error?: string }[];
}

function kindOf(c: Candidate): OpenedInfo['kind'] {
  if (GENERIC_IDS.has(c.id)) {
    return 'generic';
  }
  return c.id.startsWith('aosp.') ? 'aosp' : 'oem';
}

/** Turn candidate ids into filled intents; restricted ones without flag are skipped. */
function planCandidates(
  ids: string[],
  channelId: string | undefined
): {
  plan: { candidate: Candidate; intent: IntentSpec }[];
  skipped: FixAttempt[];
} {
  const plan: { candidate: Candidate; intent: IntentSpec }[] = [];
  const skipped: FixAttempt[] = [];
  const seen = new Set<string>();
  const sdk = state.report?.device.sdkInt ?? 0;
  for (const id of [...ids, ...GENERIC_FALLBACKS]) {
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    const c = findCandidate(state.dataset, id);
    if (!c) {
      skipped.push({
        candidateId: id,
        outcome: 'skipped',
        error: 'not in dataset',
      });
      continue;
    }
    if (c.requires && !state.flags[c.requires]) {
      skipped.push({
        candidateId: id,
        outcome: 'skipped',
        error: `config flag ${c.requires} is off`,
      });
      continue;
    }
    if ((c.minSdk && sdk && sdk < c.minSdk) || (c.maxSdk && sdk > c.maxSdk)) {
      skipped.push({
        candidateId: id,
        outcome: 'skipped',
        error: `sdk ${sdk} out of range`,
      });
      continue;
    }
    if (c.purpose === 'channel-notifications' && !channelId) {
      skipped.push({
        candidateId: id,
        outcome: 'skipped',
        error: 'no channel id',
      });
      continue;
    }
    plan.push({
      candidate: c,
      intent: fillIntent(c.intent, {
        package: state.appId,
        channelId,
        appLabel: state.appLabel,
      }),
    });
  }
  return { plan, skipped };
}

async function openCandidates(
  ids: string[],
  channelId?: string
): Promise<OpenSettingsResult> {
  const native = requireNative();
  const { plan, skipped } = planCandidates(ids, channelId);
  if (plan.length === 0) {
    return { opened: null, attempts: skipped };
  }
  const res = (await native.openIntents(
    plan.map((p) => p.intent as unknown as object)
  )) as unknown as NativeOpenResult;
  const attempts: FixAttempt[] = [...skipped];
  for (const a of res.attempts ?? []) {
    const p = plan[a.index];
    if (p) {
      const att: FixAttempt = {
        candidateId: p.candidate.id,
        outcome: a.outcome,
      };
      if (a.error) {
        att.error = a.error;
      }
      attempts.push(att);
    }
  }
  // Spec: -1 = none. Guard null/undefined too (null >= 0 is true in JS).
  const idx = res.openedIndex;
  const hit = typeof idx === 'number' && idx >= 0 ? plan[idx] : undefined;
  return {
    opened: hit
      ? {
          candidateId: hit.candidate.id,
          kind: kindOf(hit.candidate),
          purpose: hit.candidate.purpose,
        }
      : null,
    attempts,
  };
}

async function ensureState(): Promise<void> {
  if (!state.report) {
    await diagnose(state.options);
  }
}

/**
 * Open the best settings screen for a purpose on this device (OEM first,
 * then AOSP, then app details / Settings). iOS: purpose "notifications"
 * opens the app's notification settings, anything else the app settings.
 */
export async function openSettings(
  purpose: Purpose | Purpose[],
  options: { channelId?: string } = {}
): Promise<OpenSettingsResult> {
  await ensureState();
  const purposes = Array.isArray(purpose) ? purpose : [purpose];
  if (Platform.OS === 'ios') {
    return openIos(
      purposes.includes('notifications') ? 'notifications' : 'app'
    );
  }
  const device = state.report!.device;
  const selected = selectCandidates(
    state.dataset,
    deviceMatch(device),
    purposes
  );
  const ordered = purposes.flatMap((p) =>
    selected.filter((s) => s.candidate.purpose === p)
  );
  const result = await openCandidates(
    ordered.map((s) => s.candidate.id),
    options.channelId
  );
  report(result.attempts, purposes[0]);
  return result;
}

async function openIos(
  kind: 'notifications' | 'app'
): Promise<OpenSettingsResult> {
  const native = requireNative();
  const r = (await native.openIosSettings(kind)) as unknown as {
    opened: boolean;
    url: string;
  };
  const candidateId =
    kind === 'notifications' ? 'ios:notification-settings' : 'ios:app-settings';
  return {
    opened: r.opened
      ? { candidateId: `ios:${r.url}`, kind: 'ios-settings' }
      : null,
    attempts: [{ candidateId, outcome: r.opened ? 'opened' : 'error' }],
  };
}

function report(
  attempts: FixAttempt[],
  purpose: Purpose | undefined,
  extra?: AttemptOutcome | 'state-changed' | 'state-unchanged'
): void {
  if (!telemetryEnabled()) {
    return;
  }
  const d = state.report?.device;
  const base = {
    type: 'fix-attempt' as const,
    purpose,
    makerKey: d?.makerKey ?? null,
    rom: d?.rom ?? 'unknown',
    romVersion: d?.romVersion ?? '',
    sdk: d?.sdkInt ?? null,
    datasetVersion: state.dataset?.datasetVersion ?? '',
    libraryVersion: LIBRARY_VERSION,
  };
  for (const a of attempts) {
    if (
      a.outcome === 'skipped' ||
      a.candidateId.startsWith('ios:') ||
      a.candidateId.startsWith('permission:')
    ) {
      continue;
    }
    emitTelemetry({ ...base, intentId: a.candidateId, outcome: a.outcome });
  }
  if (extra) {
    const opened = attempts.find((a) => a.outcome === 'opened');
    if (opened) {
      emitTelemetry({ ...base, intentId: opened.candidateId, outcome: extra });
    }
  }
}

const DEFAULT_IOS_OPTIONS: IosAuthorizationOption[] = [
  'alert',
  'sound',
  'badge',
];

function iosOptions(o: IosAuthorizationOption[] | undefined): string[] {
  return o && o.length ? [...o] : [...DEFAULT_IOS_OPTIONS];
}

/**
 * Ask for notification permission directly (no diagnose() needed).
 * Android 13+: the POST_NOTIFICATIONS dialog ("blocked" = only Settings can
 * change it). iOS: requestAuthorization with `ios` options (default alert,
 * sound, badge); already-authorized apps can add options such as
 * criticalAlert later.
 */
export async function requestNotificationPermission(
  options: { ios?: IosAuthorizationOption[] } = {}
): Promise<PermissionRequestResult> {
  const native = requireNative();
  const r = await native.requestNotificationPermission(
    Platform.OS === 'ios' ? iosOptions(options.ios) : []
  );
  return r as PermissionRequestResult;
}

/** Resolve when the app goes to background and comes back, or on timeout. */
export function waitForReturn(timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let left = AppState.currentState !== 'active';
    let done = false;
    const finish = (v: boolean) => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(timer);
      sub?.remove();
      resolve(v);
    };
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s !== 'active') {
        left = true;
      } else if (left) {
        finish(true);
      }
    });
    const timer = setTimeout(() => finish(false), timeoutMs);
  });
}

function findItem(id: string, subject?: string): DiagnosisItem | undefined {
  return state.report?.items.find(
    (it) => it.id === id && (subject === undefined || it.subject === subject)
  );
}

/**
 * Run an item's fix and re-check it when the user returns.
 * Accepts an item or "id" / "id#subject".
 */
export async function fix(
  itemOrId: DiagnosisItem | string,
  options: FixOptions = {}
): Promise<FixResult> {
  const start = Date.now();
  await ensureState();
  let before: DiagnosisItem | undefined;
  if (typeof itemOrId === 'string') {
    const [id, subject] = itemOrId.split('#');
    before = findItem(id!, subject);
  } else {
    before = itemOrId;
  }
  if (!before) {
    throw new PushDoctorError(
      'E_UNKNOWN_ITEM',
      `No item "${String(itemOrId)}" in the last report. Call diagnose() first.`
    );
  }
  const action = before.fix;
  const base = {
    itemId: before.id,
    ...(before.subject ? { subject: before.subject } : {}),
  };

  // Probe-owned fixer
  // Route to the probe that emitted (or replaced) this item in the last
  // diagnose(); else to a probe whose id is the item id or a dotted prefix.
  const owner = state.probeOwners.get(itemKey(before));
  const probes = resolveProbes(state.options.probes).filter((p) => p.fix);
  const probe =
    (owner !== undefined ? probes.find((p) => p.id === owner) : undefined) ??
    probes.find(
      (p) => before!.id === p.id || before!.id.startsWith(`${p.id}.`)
    );
  if (probe?.fix && state.report) {
    const r = await probe.fix(before, {
      device: state.report.device,
      dataset: state.dataset,
      profile: state.options.profile,
      appId: state.appId,
      items: state.report.items,
    });
    if (r) {
      return r;
    }
  }

  if (!action || action.kind === 'manual' || !getNative()) {
    return {
      ...base,
      opened: null,
      attempts: [],
      stateChanged: 'unknown',
      before,
      durationMs: Date.now() - start,
    };
  }

  let opened: FixResult['opened'] = null;
  const attempts: FixAttempt[] = [];
  const native = requireNative();
  let waitReturn = true;
  const channelId = options.channelId ?? action.channelId ?? before.subject;

  if (action.kind === 'request-permission') {
    const result = await native.requestNotificationPermission(
      Platform.OS === 'ios' ? iosOptions(options.iosPermissionOptions) : []
    );
    attempts.push({
      candidateId: `permission:${action.permission ?? 'notifications'}`,
      outcome:
        result === 'granted' || result === 'denied' ? 'opened' : 'skipped',
      error: result,
    });
    if (result === 'granted' || result === 'denied') {
      opened = {
        candidateId: `permission:${action.permission ?? 'notifications'}`,
        kind: 'permission-dialog',
        purpose: 'notifications',
      };
      waitReturn = false; // the promise resolves after the dialog closes
    }
    if (result === 'blocked' || result === 'unavailable') {
      // The OS will not show the dialog again: go to settings instead.
      const r =
        Platform.OS === 'ios'
          ? await openIos('notifications')
          : await openCandidates(action.candidates ?? [], channelId);
      opened = r.opened;
      attempts.push(...r.attempts);
    }
  } else if (action.kind === 'request-restricted') {
    try {
      const r =
        (await native.requestIgnoreBatteryOptimizations()) as unknown as {
          opened: boolean;
        };
      attempts.push({
        candidateId: 'aosp.battery-optimization.request',
        outcome: r.opened ? 'opened' : 'error',
      });
      if (r.opened) {
        opened = {
          candidateId: 'aosp.battery-optimization.request',
          kind: 'aosp',
          purpose: 'battery-optimization',
        };
      }
    } catch (e) {
      attempts.push({
        candidateId: 'aosp.battery-optimization.request',
        outcome: 'skipped',
        error: e instanceof Error ? e.message : String(e),
      });
    }
    if (!opened) {
      const r = await openCandidates(
        (action.candidates ?? []).filter(
          (c) => c !== 'aosp.battery-optimization.request'
        ),
        channelId
      );
      opened = r.opened;
      attempts.push(...r.attempts);
    }
  } else if (Platform.OS === 'ios') {
    const r = await openIos(
      action.purpose === 'notifications' ? 'notifications' : 'app'
    );
    opened = r.opened;
    attempts.push(...r.attempts);
  } else {
    const r = await openCandidates(action.candidates ?? [], channelId);
    opened = r.opened;
    attempts.push(...r.attempts);
  }

  let after: DiagnosisItem | undefined;
  let stateChanged: FixResult['stateChanged'] = 'unknown';
  if (opened && options.recheck !== false) {
    if (waitReturn) {
      await waitForReturn(options.recheckTimeoutMs ?? 120000);
    }
    // Full re-run (keeps the cached report complete for the UI).
    const rep = await diagnose(state.options);
    after = rep.items.find((it) => itemKey(it) === itemKey(before!));
    if (after) {
      // A change is only claimed between two real readings: problem ->
      // unknown (probe failed on return) proves nothing.
      if (before.status === 'unknown' || after.status === 'unknown') {
        stateChanged = 'unknown';
      } else {
        stateChanged = after.status !== before.status;
      }
    }
  }
  report(
    attempts,
    action.purpose,
    stateChanged === true
      ? 'state-changed'
      : stateChanged === false
        ? 'state-unchanged'
        : undefined
  );
  const result: FixResult = {
    ...base,
    opened,
    attempts,
    stateChanged,
    before,
    durationMs: Date.now() - start,
  };
  if (after) {
    result.after = after;
  }
  return result;
}
