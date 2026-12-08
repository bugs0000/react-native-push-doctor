/**
 * diagnose(): read native state, turn it into ranked DiagnosisItems.
 */
import {
  detectRom,
  findMaker,
  ROM_PROPERTY_KEYS,
  type OemDataset,
  type RestrictedFlag,
  type SystemProperties,
} from 'android-oem-settings';
import { Platform } from 'react-native';
import type {
  Attestation,
  DeviceInfo,
  DiagnoseOptions,
  DiagnosisItem,
  DiagnosisReport,
  ProbeContext,
  Status,
} from './contract';
import { itemKey } from './contract';
import { androidItems } from './android/rules';
import type { AndroidSnapshot } from './android/snapshot';
import { ensureDataset } from './dataset/store';
import { iosItems } from './ios/rules';
import type { IosSnapshot } from './ios/snapshot';
import { makeItem, matchesFilter } from './items';
import { getNative, withTimeout } from './native';
import { compareItems, rankItem, resolveWeights, scoreItems } from './severity';
import { resolveProbes } from './probes';
import { SRC } from './sources';
import { LIBRARY_VERSION } from './version';

const ATTEST_KEY = 'pushdoctor.attestations';

/** Runtime state shared with fix(). */
export interface RuntimeState {
  report: DiagnosisReport | null;
  options: DiagnoseOptions;
  dataset: OemDataset;
  appId: string;
  /** App display label (Android), for the {appLabel} placeholder. */
  appLabel?: string;
  flags: Record<RestrictedFlag, boolean>;
  /** itemKey -> id of the add-on probe that emitted (or replaced) the item. */
  probeOwners: Map<string, string>;
}

const NO_FLAGS: Record<RestrictedFlag, boolean> = {
  batteryExemptionRequest: false,
  fullScreenIntent: false,
  exactAlarm: false,
};

export const state: RuntimeState = {
  report: null,
  options: {},
  dataset: undefined as unknown as OemDataset,
  appId: '',
  flags: { ...NO_FLAGS },
  probeOwners: new Map(),
};

export function buildAndroidDevice(
  snap: Pick<AndroidSnapshot, 'build'>,
  props: SystemProperties,
  dataset: OemDataset
): DeviceInfo {
  const b = snap.build;
  const rom = detectRom(
    {
      brand: b.brand,
      manufacturer: b.manufacturer,
      model: b.model,
      display: b.display,
      sdkInt: b.sdkInt,
    },
    props
  );
  const hit = findMaker(dataset, b);
  const device: DeviceInfo = {
    platform: 'android',
    manufacturer: b.manufacturer,
    brand: b.brand,
    model: b.model,
    rom: rom.rom,
    romName: rom.romName === rom.rom ? romDisplayName(rom.rom) : rom.romName,
    romVersion: rom.romVersion,
    sdkInt: b.sdkInt,
    osVersion: b.release,
    makerKey: hit?.key ?? null,
    makerName: hit?.maker.name ?? null,
    aggressiveness: hit?.maker.aggressiveness ?? null,
  };
  if (rom.region) {
    device.region = rom.region;
  }
  return device;
}

function romDisplayName(rom: string): string {
  const names: Record<string, string> = {
    oneui: 'One UI',
    hios: 'HiOS',
    xos: 'XOS',
    itelos: 'itel OS',
    stock: 'Android',
    unknown: 'Android',
  };
  return names[rom] ?? rom;
}

export function buildIosDevice(snap: IosSnapshot): DeviceInfo {
  return {
    platform: 'ios',
    manufacturer: 'Apple',
    brand: 'Apple',
    model: snap.device.model,
    rom: 'ios',
    romName: snap.device.systemName || 'iOS',
    romVersion: snap.device.systemVersion,
    sdkInt: null,
    osVersion: snap.device.systemVersion,
    makerKey: null,
    makerName: 'Apple',
    aggressiveness: null,
  };
}

// ------------------------------------------------------------- attestations

export async function readAttestations(): Promise<Record<string, Attestation>> {
  const n = getNative();
  if (!n) {
    return {};
  }
  try {
    const raw = await n.readCache(ATTEST_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Attestation>) : {};
  } catch {
    return {};
  }
}

/**
 * Record the user's answer for an item that can't be read (OEM autostart,
 * sleeping apps). The status stays "unknown"; the item gets `attested`.
 */
export async function attest(
  item: DiagnosisItem | string,
  value: boolean
): Promise<void> {
  const key = typeof item === 'string' ? item : itemKey(item);
  const n = getNative();
  if (!n) {
    return;
  }
  const all = await readAttestations();
  all[key] = { value, at: new Date().toISOString() };
  await n.writeCache(ATTEST_KEY, JSON.stringify(all));
}

/** Forget all attestations (e.g. after a ROM update). */
export async function clearAttestations(): Promise<void> {
  const n = getNative();
  if (n) {
    await n.writeCache(ATTEST_KEY, '{}');
  }
}

// ------------------------------------------------------------------ diagnose

function nativeMissingReport(
  start: number,
  datasetVersion: string,
  snapshotError?: string
): DiagnosisReport {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const item = makeItem({
    id: 'device.info',
    title:
      snapshotError === undefined
        ? 'Native module not available'
        : 'Device state could not be read',
    detail:
      snapshotError === undefined
        ? 'react-native-push-doctor is not linked in this build (Expo Go, web, or the app was not rebuilt). Nothing can be checked.'
        : `The native snapshot failed (${snapshotError}). Nothing could be checked; try again.`,
    status: 'unknown',
    confidence: 'certain',
    source: SRC.build,
    platform,
    category: 'device',
    ...(snapshotError === undefined
      ? {
          fix: {
            kind: 'manual' as const,
            label: 'Rebuild the app',
            available: false,
            unavailableReason: 'native-unavailable' as const,
          },
        }
      : { evidence: { error: snapshotError } }),
  });
  return finalise([item], {
    start,
    profileName: null,
    device: {
      platform,
      manufacturer: 'unknown',
      brand: 'unknown',
      model: 'unknown',
      rom: 'unknown',
      romName: 'unknown',
      romVersion: '',
      sdkInt: null,
      osVersion: String(Platform.Version ?? ''),
      makerKey: null,
      makerName: null,
      aggressiveness: null,
    },
    datasetVersion,
    datasetSource: 'bundled',
  });
}

function finalise(
  items: DiagnosisItem[],
  meta: {
    start: number;
    profileName: string | null;
    device: DeviceInfo;
    datasetVersion: string;
    datasetSource: DiagnosisReport['datasetSource'];
  }
): DiagnosisReport {
  const sorted = [...items].sort(compareItems);
  const counts: Record<Status, number> = {
    ok: 0,
    problem: 0,
    unknown: 0,
    not_applicable: 0,
  };
  for (const it of sorted) {
    counts[it.status]++;
  }
  return {
    schemaVersion: 1,
    items: sorted,
    score: scoreItems(sorted),
    profile: meta.profileName,
    device: meta.device,
    datasetVersion: meta.datasetVersion,
    datasetSource: meta.datasetSource,
    generatedAt: new Date().toISOString(),
    libraryVersion: LIBRARY_VERSION,
    durationMs: Date.now() - meta.start,
    counts,
  };
}

/**
 * Run every check and return a ranked report. Never throws for device
 * state: anything unreadable becomes status "unknown".
 */
export async function diagnose(
  options: DiagnoseOptions = {}
): Promise<DiagnosisReport> {
  const start = Date.now();
  const ds = options.dataset
    ? { dataset: options.dataset, source: 'custom' as const }
    : await ensureDataset();
  const dataset = ds.dataset;
  const timeoutMs = options.timeoutMs ?? 3000;
  const native = getNative();
  state.options = options;
  state.dataset = dataset;
  if (!native) {
    const r = nativeMissingReport(start, dataset.datasetVersion);
    state.report = r;
    return r;
  }

  let device: DeviceInfo;
  let items: DiagnosisItem[];
  let flags = { ...NO_FLAGS };
  // "Never throws for device state": a rejected snapshot (E_SNAPSHOT, a
  // module invalidated during reload) becomes an honest unknown report.
  try {
    if (Platform.OS === 'ios') {
      const snap = (await native.getIosSnapshot()) as unknown as IosSnapshot;
      device = buildIosDevice(snap);
      state.appId = snap.bundleId;
      items = iosItems({ snap, device, dataset, options, flags });
    } else {
      const channels = (options.channels ?? []).map((c) =>
        typeof c === 'string' ? c : c.id
      );
      const [snap, props] = await Promise.all([
        native.getAndroidSnapshot({
          channelIds: channels,
          channelGroupIds: [],
          exitReasonsLimit: 50,
          includeFcmToken: options.checkFcmToken !== false,
        }) as unknown as Promise<AndroidSnapshot>,
        withTimeout(
          native.getSystemProperties([
            ...ROM_PROPERTY_KEYS,
          ]) as Promise<SystemProperties>,
          timeoutMs,
          {} as SystemProperties
        ),
      ]);
      device = buildAndroidDevice(snap, props, dataset);
      flags = { ...NO_FLAGS, ...snap.restrictedFlags };
      state.appId = snap.packageName;
      state.appLabel = snap.appLabel;
      items = androidItems({
        snap,
        props,
        device,
        dataset,
        options,
        flags,
        now: Date.now(),
      });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const r = nativeMissingReport(start, dataset.datasetVersion, msg);
    state.report = r;
    state.probeOwners = new Map();
    return r;
  }
  state.flags = flags;

  // Add-on probes: their items REPLACE core items with the same key.
  const owners = new Map<string, string>();
  const probes = resolveProbes(options.probes).filter((p) =>
    p.platforms.includes(device.platform)
  );
  if (probes.length) {
    const ctx: ProbeContext = {
      device,
      dataset,
      profile: options.profile,
      appId: state.appId,
      items: items.slice(),
    };
    const results = await Promise.all(
      probes.map((p) =>
        withTimeout(
          // Promise.resolve().then(): a run() that throws synchronously
          // (not async) must not break diagnose().
          Promise.resolve()
            .then(() => p.run(ctx))
            .then((r) => (Array.isArray(r) ? r : []))
            .catch(() => [] as DiagnosisItem[]),
          timeoutMs,
          [] as DiagnosisItem[]
        )
      )
    );
    const byKey = new Map(items.map((it) => [itemKey(it), it] as const));
    results.forEach((list, i) => {
      for (const it of list) {
        byKey.set(itemKey(it), it);
        owners.set(itemKey(it), probes[i]!.id);
      }
    });
    items = Array.from(byKey.values());
  }
  state.probeOwners = owners;

  // Attestations for items that cannot be read.
  const attestations = await readAttestations();
  items = items.map((it) => {
    const a = attestations[itemKey(it)];
    return a && it.status === 'unknown' ? { ...it, attested: a } : it;
  });

  if (options.include?.length) {
    const inc = options.include;
    items = items.filter(
      (it) => matchesFilter(it.id, inc) || it.id === 'device.info'
    );
  }
  if (options.exclude?.length) {
    const exc = options.exclude;
    items = items.filter((it) => !matchesFilter(it.id, exc));
  }
  const { name, weights } = resolveWeights(options.profile);
  items = items.map((it) => rankItem(it, weights));
  if (options.includeHealthy === false) {
    items = items.filter(
      (it) => it.status === 'problem' || it.status === 'unknown'
    );
  }
  const report = finalise(items, {
    start,
    profileName: name,
    device,
    datasetVersion: dataset.datasetVersion,
    datasetSource: ds.source,
  });
  state.report = report;
  return report;
}

/** Last report produced by diagnose() in this JS context. */
export function getLastReport(): DiagnosisReport | null {
  return state.report;
}
