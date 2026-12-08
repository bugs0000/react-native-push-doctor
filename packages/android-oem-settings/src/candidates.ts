/**
 * getCandidates(): the one call most consumers need.
 *
 *   getCandidates({ manufacturer: 'Xiaomi', brand: 'Redmi', rom: 'hyperos',
 *                   romVersion: '2.0', sdkInt: 35, purpose: 'autostart',
 *                   packageName: 'com.example' })
 *
 * Returns the ordered list to TRY (maker candidates first, then AOSP), with
 * placeholders filled. Resolution on the device is a hint, never a gate: the
 * runtime starts each intent in order and catches ActivityNotFound /
 * SecurityException / RuntimeException (CONTRACT.md §4).
 *
 * Pure TypeScript, no React Native or Node imports. MIT.
 */
import { detectRom, lowerRoot } from './rom';
import type { BuildInfo, SystemProperties } from './rom';
import { candidateMatches, fillIntent, findMaker } from './select';
import type { DeviceMatch } from './select';
import type {
  Candidate,
  IntentSpec,
  OemDataset,
  Purpose,
  RestrictedFlag,
  RomId,
} from './types';
import datasetJson from '../data/dataset.json';

const bundled = datasetJson as unknown as OemDataset;

/**
 * Purposes that answer the same user question on some makers. Huawei/Honor
 * fold "autostart" into "App launch"; OEM "background activity" pages and the
 * Android 12+ per-app battery page both fix a Restricted app.
 */
export const RELATED_PURPOSES: Readonly<
  Partial<Record<Purpose, readonly Purpose[]>>
> = {
  'autostart': ['app-launch'],
  'app-launch': ['autostart'],
  'background-activity': ['battery-usage-detail'],
  'sleeping-apps': ['battery'],
};

/** The universal tail: app details, then Settings root (XXPermissions rule). */
export const FINAL_FALLBACK_IDS = [
  'aosp.app-details.package',
  'aosp.settings.root',
] as const;

export interface GetCandidatesInput {
  /** android.os.Build.MANUFACTURER */
  manufacturer: string;
  /** android.os.Build.BRAND */
  brand: string;
  /** ROM id. Omit and pass `props` to detect it with detectRom(). */
  rom?: RomId;
  /** Normalised dotted ROM version ("" or omitted = unknown: version bounds are ignored). */
  romVersion?: string;
  /** android.os.Build.VERSION.SDK_INT */
  sdkInt: number;
  /** One purpose, or several (tried in the order given). */
  purpose: Purpose | readonly Purpose[];
  /** MIUI/HyperOS region ("cn", "global", ...). */
  region?: string;
  /** System properties (only needed when `rom` is omitted). */
  props?: SystemProperties;
  /** App package name: fills {package}. Omit to get unfilled templates. */
  packageName?: string;
  /** Channel id: fills {channelId}. */
  channelId?: string;
  /**
   * Play-policy restricted candidates are SKIPPED unless their flag is listed
   * here (the app's config plugin turned it on). Default: none.
   */
  enabledFlags?: readonly RestrictedFlag[];
  /** Append AOSP candidates for the same purpose(s). Default true. */
  includeAosp?: boolean;
  /** Also try RELATED_PURPOSES after the asked ones. Default true. */
  includeRelated?: boolean;
  /** Append app details + Settings root at the end. Default false. */
  withFinalFallbacks?: boolean;
  /** Use another dataset (e.g. a verified remote refresh). Default: bundled. */
  dataset?: OemDataset;
}

export interface CandidateHit {
  /** Dataset candidate id (telemetry / FixResult.opened.candidateId). */
  id: string;
  candidate: Candidate;
  /** Intent with placeholders filled when packageName was given. */
  intent: IntentSpec;
  origin: 'oem' | 'aosp' | 'fallback';
  /** The purpose this hit was selected for (may be a related purpose). */
  purpose: Purpose;
  /** true when selected through RELATED_PURPOSES, not the asked purpose. */
  related: boolean;
  makerKey?: string;
  /** Number of real-device verification records with result "opened". */
  verifiedOpens: number;
}

export interface CandidateQueryResult {
  makerKey: string | null;
  rom: RomId;
  romVersion: string;
  hits: CandidateHit[];
  /** Restricted candidates skipped because their flag is off. */
  skippedRestricted: string[];
}

function intentKey(i: IntentSpec): string {
  return JSON.stringify([
    i.action ?? '',
    i.component?.package ?? '',
    i.component?.class ?? '',
    i.launchPackage ?? '',
    i.data ?? '',
    i.extras ?? [],
  ]);
}

/** Detailed query: hits plus what was matched and skipped. */
export function queryCandidates(
  input: GetCandidatesInput
): CandidateQueryResult {
  const dataset = input.dataset ?? bundled;
  let rom: RomId = input.rom ?? 'unknown';
  let romVersion = input.romVersion ?? '';
  let region = input.region;
  if (!input.rom && input.props) {
    const build: BuildInfo = {
      brand: input.brand,
      manufacturer: input.manufacturer,
      sdkInt: input.sdkInt,
    };
    const info = detectRom(build, input.props);
    rom = info.rom;
    romVersion = input.romVersion ?? info.romVersion;
    region = region ?? info.region;
  }
  const device: DeviceMatch = {
    brand: lowerRoot(input.brand),
    manufacturer: lowerRoot(input.manufacturer),
    rom,
    romVersion,
    sdkInt: input.sdkInt,
    region,
  };
  const asked: Purpose[] = Array.isArray(input.purpose)
    ? [...(input.purpose as Purpose[])]
    : [input.purpose as Purpose];
  const related: Purpose[] = [];
  if (input.includeRelated !== false) {
    for (const p of asked) {
      for (const r of RELATED_PURPOSES[p] ?? []) {
        if (!asked.includes(r) && !related.includes(r)) related.push(r);
      }
    }
  }
  const flags = new Set(input.enabledFlags ?? []);
  const hit = findMaker(dataset, device);
  const hits: CandidateHit[] = [];
  const skippedRestricted: string[] = [];
  const seenIntents = new Set<string>();
  const seenIds = new Set<string>();
  const fill = (c: Candidate): IntentSpec =>
    input.packageName
      ? fillIntent(c.intent, {
          package: input.packageName,
          channelId: input.channelId,
        })
      : c.intent;
  const push = (
    c: Candidate,
    origin: CandidateHit['origin'],
    purpose: Purpose,
    isRelated: boolean,
    makerKey?: string
  ) => {
    if (seenIds.has(c.id)) return;
    if (c.requires && !flags.has(c.requires)) {
      skippedRestricted.push(c.id);
      return;
    }
    const key = intentKey(c.intent);
    if (seenIntents.has(key)) return; // e.g. OEM copy of an AOSP action with quirks: keep the OEM one
    seenIds.add(c.id);
    seenIntents.add(key);
    hits.push({
      id: c.id,
      candidate: c,
      intent: fill(c),
      origin,
      purpose,
      related: isRelated,
      makerKey,
      verifiedOpens: c.verified.filter((v) => v.result === 'opened').length,
    });
  };
  const passes: Array<[Purpose[], boolean]> = [
    [asked, false],
    [related, true],
  ];
  for (const [purposes, isRelated] of passes) {
    for (const p of purposes) {
      if (hit) {
        for (const c of hit.maker.candidates) {
          if (c.purpose === p && candidateMatches(c, device))
            push(c, 'oem', p, isRelated, hit.key);
        }
      }
    }
  }
  if (input.includeAosp !== false) {
    for (const [purposes, isRelated] of passes) {
      for (const p of purposes) {
        for (const c of dataset.aosp.candidates) {
          if (c.purpose === p && candidateMatches(c, device))
            push(c, 'aosp', p, isRelated);
        }
      }
    }
  }
  if (input.withFinalFallbacks) {
    for (const id of FINAL_FALLBACK_IDS) {
      const c = dataset.aosp.candidates.find((x) => x.id === id);
      if (c) push(c, 'fallback', c.purpose, false);
    }
  }
  return {
    makerKey: hit?.key ?? null,
    rom,
    romVersion,
    hits,
    skippedRestricted,
  };
}

/** Ordered candidates to try for a purpose on a device. See queryCandidates() for details. */
export function getCandidates(input: GetCandidatesInput): CandidateHit[] {
  return queryCandidates(input).hits;
}

/** Every purpose that has at least one OEM candidate on this device (for UIs that list fixes). */
export function purposesWithOemScreens(
  input: Omit<GetCandidatesInput, 'purpose'>
): Purpose[] {
  const dataset = input.dataset ?? bundled;
  const device: DeviceMatch = {
    brand: lowerRoot(input.brand),
    manufacturer: lowerRoot(input.manufacturer),
    rom: input.rom ?? 'unknown',
    romVersion: input.romVersion ?? '',
    sdkInt: input.sdkInt,
    region: input.region,
  };
  const hit = findMaker(dataset, device);
  if (!hit) return [];
  const out: Purpose[] = [];
  for (const c of hit.maker.candidates) {
    if (!out.includes(c.purpose) && candidateMatches(c, device))
      out.push(c.purpose);
  }
  return out;
}
