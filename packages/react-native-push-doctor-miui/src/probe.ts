/**
 * react-native-push-doctor DiagnosisProbe (frozen contract v1, CONTRACT.md §10).
 *
 * - Definitive answer (enabled/disabled): emits `oem.autostart`, which REPLACES core's
 *   always-unknown `oem.autostart` item (same key). core's fix() then re-runs diagnose() with this
 *   probe after the user returns, so `stateChanged` becomes a real true/false instead of 'unknown'.
 * - Probe failed (unknown): emits NOTHING by default, so core's honest `oem.autostart` item stays
 *   with its dataset fix and any attest() answer. `reportProbeFailures: true` adds a separate
 *   `probe.miui.autostart` item (status unknown) carrying the failure evidence.
 * - Non-MIUI/HyperOS: emits nothing and makes no native call.
 */
import type {
  DiagnosisItem,
  DiagnosisProbe,
  Evidence,
  ItemSource,
  ProbeContext,
} from './contract';
import { autostartFix, batteryFix } from './datasetFix';
import {
  getMiuiAutostartState,
  getMiuiBatterySaverState,
  type AutostartOptions,
  type MiuiAutostartState,
  type MiuiBatterySaverState,
} from './api';

export const MIUI_PROBE_ID = 'probe.miui.autostart';

export const ITEM_IDS = {
  /** Core's id; we replace it when we have a definitive answer. */
  autostart: 'oem.autostart',
  /** Our own id, only with reportProbeFailures. */
  probeFailure: 'probe.miui.autostart',
  /** Core's id; replaced only with `batterySaver: true` and a readable signal. */
  battery: 'oem.battery',
} as const;

export interface MiuiProbeOptions extends AutostartOptions {
  /**
   * Also refine core's `oem.battery` item from AOSP signals (isBackgroundRestricted = certain,
   * Doze allow-list = heuristic "No restrictions"). Default false: core already reports
   * android.battery.* from the same APIs and the MIUI mapping is unverified on HyperOS.
   */
  batterySaver?: boolean;
  /** Emit `probe.miui.autostart` (status unknown + evidence) when the probe cannot read the state. Default false. */
  reportProbeFailures?: boolean;
}

const README =
  'https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/react-native-push-doctor-miui#readme';

const SOURCES: Record<string, ItemSource> = {
  appops: {
    api: 'AppOpsManager.checkOpNoThrow(int,int,String) with MIUI OP_AUTO_START (10008), non-SDK',
    url: 'https://developer.android.com/guide/app-compatibility/restrictions-non-sdk-interfaces',
    kind: 'probe',
  },
  appOpsUtils: {
    api: 'android.miui.AppOpsUtils.getApplicationAutoStart(Context,String), non-SDK (XomaDev/MIUI-autostart)',
    url: 'https://github.com/XomaDev/MIUI-autostart',
    kind: 'probe',
  },
  hiddenApiBypassScoped: {
    api: 'android.miui.AppOpsUtils.getApplicationAutoStart via HiddenApiBypass.getDeclaredMethod (opt-in), non-SDK',
    url: 'https://github.com/LSPosed/AndroidHiddenApiBypass',
    kind: 'probe',
  },
  none: {
    api: 'MIUI autostart probe (no rung answered)',
    url: README,
    kind: 'probe',
  },
  backgroundRestricted: {
    api: 'ActivityManager.isBackgroundRestricted',
    url: 'https://developer.android.com/reference/android/app/ActivityManager#isBackgroundRestricted()',
    kind: 'api',
  },
  dozeAllowList: {
    api: 'PowerManager.isIgnoringBatteryOptimizations (MIUI "No restrictions" mapping, heuristic)',
    url: 'https://developer.android.com/reference/android/os/PowerManager#isIgnoringBatteryOptimizations(java.lang.String)',
    kind: 'heuristic',
  },
};

const romLabel = (rom: string, version: string | null | undefined) =>
  `${rom === 'hyperos' ? 'HyperOS' : rom === 'miui' ? 'MIUI' : 'Xiaomi'}${version ? ` ${version}` : ''}`;

function autostartEvidence(s: MiuiAutostartState): Evidence {
  return {
    probeMethod: s.method,
    raw: s.raw,
    rom: s.rom,
    romVersion: s.romVersion,
    attempts: s.attempts.map(
      (a) => `${a.method}:${a.outcome}${a.raw !== null ? `:${a.raw}` : ''}`
    ),
    notes: s.evidence,
  };
}

export function autostartItem(
  s: MiuiAutostartState,
  ctx: ProbeContext
): DiagnosisItem | null {
  const label = romLabel(
    s.rom === 'unknown' ? ctx.device.rom : s.rom,
    s.romVersion ?? ctx.device.romVersion
  );
  const common = {
    platform: 'android' as const,
    category: 'oem' as const,
    evidence: autostartEvidence(s),
  };
  if (s.status === 'enabled' || s.status === 'disabled') {
    const on = s.status === 'enabled';
    return {
      ...common,
      id: ITEM_IDS.autostart,
      title: on ? 'Autostart is on' : 'Autostart is off',
      detail: on
        ? `${label} reports Autostart ON for this app (read through a non-SDK interface; see evidence).`
        : `${label} reports Autostart OFF for this app. The phone can block the app from starting in the background (after a reboot or when a push arrives) until the user opens it. Turn on Autostart for this app.`,
      status: on ? 'ok' : 'problem',
      // CONTRACT §3: "autostart likely off" = high. ok keeps core's base for the id.
      severity: on ? 'medium' : 'high',
      baseSeverity: on ? 'medium' : 'high',
      // Non-SDK interface, unverified on HyperOS: never "certain".
      confidence: 'heuristic',
      source: SOURCES[s.method ?? 'none'] ?? SOURCES.none!,
      ...(on ? {} : { fix: autostartFix(ctx) }),
    };
  }
  return null;
}

export function probeFailureItem(
  s: MiuiAutostartState,
  ctx: ProbeContext
): DiagnosisItem {
  return {
    platform: 'android',
    category: 'oem',
    evidence: autostartEvidence(s),
    id: ITEM_IDS.probeFailure,
    title: 'Autostart could not be read',
    detail: `The MIUI autostart probe could not read the setting on ${romLabel(ctx.device.rom, ctx.device.romVersion)} (the non-SDK interface is missing, blocked or changed). Ask the user to check that Autostart is on for this app.`,
    status: 'unknown',
    severity: 'low',
    baseSeverity: 'low',
    confidence: 'heuristic',
    source: SOURCES.none!,
    fix: autostartFix(ctx),
  };
}

export function batteryItem(
  s: MiuiBatterySaverState,
  ctx: ProbeContext
): DiagnosisItem | null {
  if (s.status !== 'restricted' && s.status !== 'no_restrictions') return null;
  const restricted = s.status === 'restricted';
  return {
    id: ITEM_IDS.battery,
    title: restricted
      ? 'Background activity restricted'
      : 'Battery saver: likely No restrictions',
    detail: restricted
      ? 'Android reports this app as background-restricted. On MIUI / HyperOS set App battery saver to "No restrictions".'
      : 'The app is on the Doze allow-list, which on MIUI usually means battery saver "No restrictions" (heuristic, unverified on HyperOS).',
    status: restricted ? 'problem' : 'ok',
    severity: restricted ? 'high' : 'medium',
    baseSeverity: restricted ? 'high' : 'medium',
    confidence: restricted ? 'certain' : 'heuristic',
    source: restricted ? SOURCES.backgroundRestricted! : SOURCES.dozeAllowList!,
    evidence: {
      isBackgroundRestricted: s.isBackgroundRestricted,
      isIgnoringBatteryOptimizations: s.isIgnoringBatteryOptimizations,
      standbyBucket: s.standbyBucket,
      notes: s.evidence,
    },
    platform: 'android',
    category: 'oem',
    ...(restricted ? { fix: batteryFix(ctx) } : {}),
  };
}

const isMiuiRom = (rom: string) => rom === 'miui' || rom === 'hyperos';

/**
 * The probe for diagnose({ probes: [miuiProbe()] }). Never throws: any failure yields [] (or the
 * probe-failure item when reportProbeFailures is on).
 */
export function miuiProbe(options: MiuiProbeOptions = {}): DiagnosisProbe {
  return {
    id: MIUI_PROBE_ID,
    platforms: ['android'],
    async run(ctx: ProbeContext): Promise<DiagnosisItem[]> {
      try {
        if (!ctx?.device || !isMiuiRom(ctx.device.rom)) return [];
        const items: DiagnosisItem[] = [];
        const s = await getMiuiAutostartState(options);
        const item = autostartItem(s, ctx);
        if (item) items.push(item);
        else if (options.reportProbeFailures && s.status === 'unknown')
          items.push(probeFailureItem(s, ctx));
        if (options.batterySaver) {
          const b = batteryItem(await getMiuiBatterySaverState(), ctx);
          if (b) items.push(b);
        }
        return items;
      } catch {
        return [];
      }
    },
  };
}

/**
 * Registers the probe through a callback, so this package never imports core at runtime:
 *   registerMiuiProbe((p) => probes.push(p))
 * Intended to be replaced by a core `registerProbe()` once core exposes one.
 */
export function registerMiuiProbe(
  register: (probe: DiagnosisProbe) => unknown,
  options: MiuiProbeOptions = {}
): DiagnosisProbe {
  const probe = miuiProbe(options);
  register(probe);
  return probe;
}
