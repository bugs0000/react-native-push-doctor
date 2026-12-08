/**
 * react-native-push-doctor-miui
 *
 * Opt-in add-on for react-native-push-doctor. Reads the Xiaomi MIUI / HyperOS "Autostart"
 * state through narrowly scoped non-SDK calls and answers `unknown` whenever it cannot be sure.
 * Works standalone (getMiuiAutostartState) or as a diagnose() probe (miuiProbe).
 */
import { Platform } from 'react-native';
import NativeModule from './native/NativePushDoctorMiui';
import type { Confidence } from './contract';

// ---------------------------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------------------------

export type MiuiRom =
  'hyperos' | 'miui' | 'xiaomi_other' | 'not_xiaomi' | 'unknown';

export interface MiuiRomInfo {
  rom: MiuiRom;
  isXiaomiFamily: boolean;
  manufacturer: string | null;
  brand: string | null;
  /** "OS2.0" (HyperOS) or "V140" (MIUI). */
  versionName: string | null;
  versionCode: string | null;
  incremental: string | null;
  /** HyperOS 1/2/3 or MIUI 10..14. */
  majorVersion: number | null;
  /** "cn", "global" or a raw region code. */
  region: string | null;
  /** false = "MIUI optimization" turned off in developer options: permission toggles may not apply. */
  miuiOptimization: boolean | null;
  sdkInt: number | null;
  evidence: string[];
}

export type AutostartStatus =
  'enabled' | 'disabled' | 'unknown' | 'not_applicable';

/** Probe rungs, in default order. See README "How it reads the state". */
export type AutostartMethod =
  'appops' | 'appOpsUtils' | 'hiddenApiBypassScoped';

export const DEFAULT_AUTOSTART_METHODS: readonly AutostartMethod[] = [
  'appops',
  'appOpsUtils',
  'hiddenApiBypassScoped',
];

export interface AutostartAttempt {
  method: AutostartMethod | string;
  status: AutostartStatus;
  /** ok | class_not_found | method_not_found_or_blocked | security | invocation_failed | unexpected_value | not_enabled | bypass_not_installed | error */
  outcome: string;
  raw: number | null;
  detail: string;
}

export interface MiuiAutostartState {
  status: AutostartStatus;
  /** Always 'probe': the value comes from a non-SDK interface. */
  source: 'probe';
  /** 'heuristic' for enabled/disabled (non-SDK, can change in any ROM update); null when not definitive. */
  confidence: Confidence | null;
  method: AutostartMethod | null;
  raw: number | null;
  rom: MiuiRom;
  romVersion: string | null;
  attempts: AutostartAttempt[];
  evidence: string[];
}

export interface AutostartOptions {
  /**
   * Allow the third rung: a per-method lookup through org.lsposed.hiddenapibypass.HiddenApiBypass.
   * Default false. Has an effect only if YOUR app also adds that dependency (we never ship it).
   * It never adds process-wide hidden-API exemptions.
   */
  allowHiddenApiBypass?: boolean;
  /** Run every rung and return `unknown` if they disagree. Default false. */
  crossCheck?: boolean;
  /** Override the rung order / subset. */
  methods?: readonly AutostartMethod[];
}

export type BatterySaverStatus =
  'no_restrictions' | 'restricted' | 'unknown' | 'not_applicable';

export interface MiuiBatterySaverState {
  status: BatterySaverStatus;
  /** 'certain' (AOSP isBackgroundRestricted), 'heuristic' (Doze allow-list mapping), null when unknown. */
  confidence: Confidence | null;
  method: string | null;
  rom: MiuiRom;
  isIgnoringBatteryOptimizations: boolean | null;
  isBackgroundRestricted: boolean | null;
  standbyBucket: number | null;
  evidence: string[];
}

export type MiuiSettingsTarget = 'autostart' | 'batterySaver' | 'appDetails';

/**
 * One screen to try. `{package}` / `{label}` are filled in natively. Convert android-oem-settings
 * dataset candidates with `fromDatasetCandidate()`.
 */
export interface IntentCandidate {
  id: string;
  action?: string;
  package?: string;
  className?: string;
  data?: string;
  categories?: string[];
  extras?: Record<string, string>;
  source?: string;
}

export interface OpenSettingsOptions {
  /** Tried first, in order (e.g. entries from the android-oem-settings dataset). */
  candidates?: IntentCandidate[];
  /** Append the built-in candidates after yours. Default true. */
  includeDefaults?: boolean;
}

export interface OpenSettingsResult {
  opened: boolean;
  openedId: string | null;
  target: string;
  attempts: { id: string; outcome: string; detail: string }[];
  evidence: string[];
}

// ---------------------------------------------------------------------------------------------
// Defensive normalisers (native maps are untrusted: vendor surprises must not crash JS)
// ---------------------------------------------------------------------------------------------

type AnyMap = Record<string, unknown>;

const asMap = (v: unknown): AnyMap =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as AnyMap) : {};
const asStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const asNum = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
const asBool = (v: unknown): boolean | null =>
  typeof v === 'boolean' ? v : null;
const asStrArr = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const oneOf = <T extends string>(
  v: unknown,
  allowed: readonly T[],
  fallback: T
): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v)
    ? (v as T)
    : fallback;

const ROMS: readonly MiuiRom[] = [
  'hyperos',
  'miui',
  'xiaomi_other',
  'not_xiaomi',
  'unknown',
];
const AUTOSTART_STATUSES: readonly AutostartStatus[] = [
  'enabled',
  'disabled',
  'unknown',
  'not_applicable',
];
const BATTERY_STATUSES: readonly BatterySaverStatus[] = [
  'no_restrictions',
  'restricted',
  'unknown',
  'not_applicable',
];
const CONFIDENCES: readonly Confidence[] = ['certain', 'likely', 'heuristic'];

const errMsg = (e: unknown): string =>
  e instanceof Error ? `${e.name}: ${e.message}` : String(e);

const isAndroid = (): boolean => Platform.OS === 'android';

const nativeMissingEvidence = (): string =>
  'native module PushDoctorMiui not found (rebuild the app; New Architecture required)';

export function normalizeRomInfo(raw: unknown): MiuiRomInfo {
  const m = asMap(raw);
  return {
    rom: oneOf(m.rom, ROMS, 'unknown'),
    isXiaomiFamily: asBool(m.isXiaomiFamily) ?? false,
    manufacturer: asStr(m.manufacturer),
    brand: asStr(m.brand),
    versionName: asStr(m.versionName),
    versionCode: asStr(m.versionCode),
    incremental: asStr(m.incremental),
    majorVersion: asNum(m.majorVersion),
    region: asStr(m.region),
    miuiOptimization: asBool(m.miuiOptimization),
    sdkInt: asNum(m.sdkInt),
    evidence: asStrArr(m.evidence),
  };
}

export function normalizeAutostart(raw: unknown): MiuiAutostartState {
  const m = asMap(raw);
  const status = oneOf(m.status, AUTOSTART_STATUSES, 'unknown');
  const definitive = status === 'enabled' || status === 'disabled';
  const attempts = Array.isArray(m.attempts)
    ? m.attempts.map((a) => {
        const am = asMap(a);
        return {
          method: asStr(am.method) ?? 'unknown',
          status: oneOf(am.status, AUTOSTART_STATUSES, 'unknown'),
          outcome: asStr(am.outcome) ?? 'error',
          raw: asNum(am.raw),
          detail: asStr(am.detail) ?? '',
        };
      })
    : [];
  return {
    status,
    source: 'probe',
    confidence: definitive ? 'heuristic' : null,
    method: definitive
      ? oneOf<AutostartMethod>(m.method, DEFAULT_AUTOSTART_METHODS, 'appops')
      : null,
    raw: definitive ? asNum(m.raw) : null,
    rom: oneOf(m.rom, ROMS, 'unknown'),
    romVersion: asStr(m.romVersion),
    attempts,
    evidence: asStrArr(m.evidence),
  };
}

export function normalizeBatterySaver(raw: unknown): MiuiBatterySaverState {
  const m = asMap(raw);
  const status = oneOf(m.status, BATTERY_STATUSES, 'unknown');
  return {
    status,
    confidence:
      status === 'unknown'
        ? null
        : typeof m.confidence === 'string' &&
            (CONFIDENCES as readonly string[]).includes(m.confidence)
          ? (m.confidence as Confidence)
          : null,
    method: asStr(m.method),
    rom: oneOf(m.rom, ROMS, 'unknown'),
    isIgnoringBatteryOptimizations: asBool(m.isIgnoringBatteryOptimizations),
    isBackgroundRestricted: asBool(m.isBackgroundRestricted),
    standbyBucket: asNum(m.standbyBucket),
    evidence: asStrArr(m.evidence),
  };
}

export function normalizeOpenResult(
  raw: unknown,
  target: string
): OpenSettingsResult {
  const m = asMap(raw);
  return {
    opened: asBool(m.opened) ?? false,
    openedId: asStr(m.openedId),
    target: asStr(m.target) ?? target,
    attempts: Array.isArray(m.attempts)
      ? m.attempts.map((a) => {
          const am = asMap(a);
          return {
            id: asStr(am.id) ?? '',
            outcome: asStr(am.outcome) ?? 'error',
            detail: asStr(am.detail) ?? '',
          };
        })
      : [],
    evidence: asStrArr(m.evidence),
  };
}

// ---------------------------------------------------------------------------------------------
// Independent API (works without react-native-push-doctor)
// ---------------------------------------------------------------------------------------------

/** HyperOS / MIUI detection + version. Never throws. */
export async function getMiuiRomInfo(): Promise<MiuiRomInfo> {
  if (!isAndroid()) {
    return {
      ...normalizeRomInfo({ rom: 'not_xiaomi' }),
      evidence: [`platform=${Platform.OS}`],
    };
  }
  if (!NativeModule)
    return { ...normalizeRomInfo({}), evidence: [nativeMissingEvidence()] };
  try {
    return normalizeRomInfo(await NativeModule.getRomInfo());
  } catch (e) {
    return {
      ...normalizeRomInfo({}),
      evidence: [`getRomInfo threw: ${errMsg(e)}`],
    };
  }
}

/**
 * Is "Autostart" enabled for this app on Xiaomi MIUI / HyperOS?
 * Returns `unknown` (with evidence) whenever it cannot be sure. Never throws.
 * iOS and non-Xiaomi Android: `not_applicable`.
 */
export async function getMiuiAutostartState(
  options: AutostartOptions = {}
): Promise<MiuiAutostartState> {
  if (!isAndroid()) {
    return normalizeAutostart({
      status: 'not_applicable',
      rom: 'not_xiaomi',
      evidence: [
        `platform=${Platform.OS}: autostart is an Android OEM setting`,
      ],
    });
  }
  if (!NativeModule) {
    return normalizeAutostart({
      status: 'unknown',
      evidence: [nativeMissingEvidence()],
    });
  }
  const methods = (options.methods ?? DEFAULT_AUTOSTART_METHODS).filter((x) =>
    DEFAULT_AUTOSTART_METHODS.includes(x)
  );
  try {
    const raw = await NativeModule.getAutostartState(
      options.allowHiddenApiBypass === true,
      options.crossCheck === true,
      methods
    );
    return normalizeAutostart(raw);
  } catch (e) {
    return normalizeAutostart({
      status: 'unknown',
      evidence: [`getAutostartState threw: ${errMsg(e)}`],
    });
  }
}

/** Battery-saver hints for MIUI / HyperOS (see README: the MIUI setting itself is not readable). */
export async function getMiuiBatterySaverState(): Promise<MiuiBatterySaverState> {
  if (!isAndroid()) {
    return normalizeBatterySaver({
      status: 'not_applicable',
      confidence: 'certain',
      rom: 'not_xiaomi',
      evidence: [`platform=${Platform.OS}`],
    });
  }
  if (!NativeModule) {
    return normalizeBatterySaver({
      status: 'unknown',
      evidence: [nativeMissingEvidence()],
    });
  }
  try {
    return normalizeBatterySaver(await NativeModule.getBatterySaverState());
  } catch (e) {
    return normalizeBatterySaver({
      status: 'unknown',
      evidence: [`getBatterySaverState threw: ${errMsg(e)}`],
    });
  }
}

function sanitizeCandidates(
  list: IntentCandidate[] | undefined
): IntentCandidate[] {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (c): c is IntentCandidate =>
      c !== null &&
      typeof c === 'object' &&
      typeof c.id === 'string' &&
      (typeof c.action === 'string' || typeof c.package === 'string')
  );
}

/**
 * Opens a Xiaomi settings screen: tries each candidate (yours first, then built-ins), catches
 * ActivityNotFound / SecurityException, moves on, and reports which one opened. Never throws.
 */
export async function openMiuiSettings(
  target: MiuiSettingsTarget,
  options: OpenSettingsOptions = {}
): Promise<OpenSettingsResult> {
  if (!isAndroid()) {
    return normalizeOpenResult(
      { opened: false, evidence: [`platform=${Platform.OS}`] },
      target
    );
  }
  if (!NativeModule) {
    return normalizeOpenResult(
      { opened: false, evidence: [nativeMissingEvidence()] },
      target
    );
  }
  try {
    const raw = await NativeModule.openSettings(
      target,
      JSON.stringify(sanitizeCandidates(options.candidates)),
      options.includeDefaults !== false
    );
    return normalizeOpenResult(raw, target);
  } catch (e) {
    return normalizeOpenResult(
      { opened: false, evidence: [`openSettings threw: ${errMsg(e)}`] },
      target
    );
  }
}

/** Opens the Autostart screen (AutoStartManagementActivity, then fallbacks). */
export const openMiuiAutostartSettings = (options?: OpenSettingsOptions) =>
  openMiuiSettings('autostart', options);

/** Opens the per-app battery saver screen (HiddenAppsConfigActivity, then fallbacks). */
export const openMiuiBatterySaverSettings = (options?: OpenSettingsOptions) =>
  openMiuiSettings('batterySaver', options);
