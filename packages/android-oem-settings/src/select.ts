/**
 * Candidate selection: maker lookup + filtering by ROM / ROM version / SDK /
 * region + placeholder filling. Pure functions (no React Native imports).
 */
import { compareVersions, lowerRoot } from './rom';
import type {
  Candidate,
  IntentExtra,
  IntentSpec,
  MakerEntry,
  OemDataset,
  Purpose,
  RomId,
} from './types';
import { AGGRESSIVE_THRESHOLD } from './types';

export interface DeviceMatch {
  brand: string;
  manufacturer: string;
  rom: RomId;
  /** Normalised dotted version ("" = unknown: version bounds are then ignored). */
  romVersion: string;
  sdkInt: number;
  region?: string;
}

export interface MakerHit {
  key: string;
  maker: MakerEntry;
}

/** Match by Build.BRAND first (sub-brands like redmi/poco), then MANUFACTURER. */
export function findMaker(
  dataset: OemDataset,
  device: Pick<DeviceMatch, 'brand' | 'manufacturer'>
): MakerHit | null {
  const brand = lowerRoot(device.brand);
  const manufacturer = lowerRoot(device.manufacturer);
  const entries = Object.entries(dataset.makers);
  for (const [key, maker] of entries) {
    if (maker.aliases.brands.includes(brand)) {
      return { key, maker };
    }
  }
  for (const [key, maker] of entries) {
    if (maker.aliases.manufacturers.includes(manufacturer)) {
      return { key, maker };
    }
  }
  return null;
}

export function isAggressive(maker: MakerEntry | null | undefined): boolean {
  return !!maker && maker.aggressiveness >= AGGRESSIVE_THRESHOLD;
}

/** Does this candidate apply to this device? */
export function candidateMatches(c: Candidate, d: DeviceMatch): boolean {
  if (c.roms && c.roms.length > 0 && !c.roms.includes(d.rom)) {
    return false;
  }
  if (c.minSdk !== undefined && d.sdkInt < c.minSdk) {
    return false;
  }
  if (c.maxSdk !== undefined && d.sdkInt > c.maxSdk) {
    return false;
  }
  if (d.romVersion) {
    if (c.minRom !== undefined && compareVersions(d.romVersion, c.minRom) < 0) {
      return false;
    }
    // Inclusive at the bound's precision: maxRom "15" covers 15.0.2.
    if (
      c.maxRom !== undefined &&
      compareVersions(d.romVersion, c.maxRom, true) > 0
    ) {
      return false;
    }
  }
  if (c.region) {
    const region = (d.region ?? '').toLowerCase();
    const isCn = region === 'cn' || region === '';
    if (c.region === 'cn' && !isCn) {
      return false;
    }
    if (c.region === 'global' && isCn && region !== '') {
      return false;
    }
  }
  return true;
}

export interface SelectOptions {
  /** Also append AOSP candidates for the same purpose (default true). */
  includeAosp?: boolean;
}

export interface SelectedCandidate {
  candidate: Candidate;
  /** "oem" = from the maker entry, "aosp" = generic. */
  origin: 'oem' | 'aosp';
  makerKey?: string;
}

/**
 * Ordered candidates for a purpose: maker candidates first (dataset order),
 * then AOSP ones. Resolution on the device is a HINT, never a gate (study A
 * TL;DR 4): the runtime tries each in order and catches failures.
 */
export function selectCandidates(
  dataset: OemDataset,
  device: DeviceMatch,
  purpose: Purpose | readonly Purpose[],
  options: SelectOptions = {}
): SelectedCandidate[] {
  const purposes = Array.isArray(purpose) ? purpose : [purpose];
  const out: SelectedCandidate[] = [];
  const hit = findMaker(dataset, device);
  if (hit) {
    for (const c of hit.maker.candidates) {
      if (purposes.includes(c.purpose) && candidateMatches(c, device)) {
        out.push({ candidate: c, origin: 'oem', makerKey: hit.key });
      }
    }
  }
  if (options.includeAosp !== false) {
    for (const c of dataset.aosp.candidates) {
      if (purposes.includes(c.purpose) && candidateMatches(c, device)) {
        out.push({ candidate: c, origin: 'aosp' });
      }
    }
  }
  return out;
}

/** Purposes that have at least one OEM candidate for this device. */
export function oemPurposesFor(
  dataset: OemDataset,
  device: DeviceMatch
): Purpose[] {
  const hit = findMaker(dataset, device);
  if (!hit) {
    return [];
  }
  const set = new Set<Purpose>();
  for (const c of hit.maker.candidates) {
    if (candidateMatches(c, device)) {
      set.add(c.purpose);
    }
  }
  return Array.from(set);
}

export interface PlaceholderValues {
  package: string;
  channelId?: string;
  /** App display label (additive v1.1). Falls back to the package name. */
  appLabel?: string;
}

function fill(s: string, v: PlaceholderValues): string {
  return s
    .split('{package}')
    .join(v.package)
    .split('{channelId}')
    .join(v.channelId ?? '')
    .split('{appLabel}')
    .join(v.appLabel || v.package);
}

function fillExtra(e: IntentExtra, v: PlaceholderValues): IntentExtra {
  switch (e.type) {
    case 'string':
      return { ...e, value: fill(e.value, v) };
    case 'string-array':
    case 'string-array-list':
      return { ...e, value: e.value.map((x) => fill(x, v)) };
    case 'bundle':
      return { ...e, value: e.value.map((x) => fillExtra(x, v)) };
    default:
      return e;
  }
}

/** Replace {package} / {channelId} in data, extras and launchPackage. */
export function fillIntent(
  intent: IntentSpec,
  v: PlaceholderValues
): IntentSpec {
  const out: IntentSpec = { ...intent };
  if (intent.data !== undefined) {
    out.data = fill(intent.data, v);
  }
  if (intent.extras) {
    out.extras = intent.extras.map((e) => fillExtra(e, v));
  }
  return out;
}

/**
 * Every package referenced by explicit components / launch intents. The
 * config plugin writes these as <queries><package/></queries> so resolution
 * hints work on API 30+ (real package names, not AutoStarter's prefixes).
 */
export function referencedPackages(dataset: OemDataset): string[] {
  const set = new Set<string>();
  const all = [
    ...Object.values(dataset.makers).flatMap((m) => m.candidates),
    ...dataset.aosp.candidates,
  ];
  for (const c of all) {
    if (
      c.intent.component &&
      c.intent.component.package !== 'com.android.settings'
    ) {
      set.add(c.intent.component.package);
    }
    if (c.intent.launchPackage) {
      set.add(c.intent.launchPackage);
    }
  }
  return Array.from(set).sort();
}

/** Find a candidate by id anywhere in the dataset. */
export function findCandidate(
  dataset: OemDataset,
  id: string
): Candidate | undefined {
  for (const m of Object.values(dataset.makers)) {
    const c = m.candidates.find((x) => x.id === id);
    if (c) {
      return c;
    }
  }
  return dataset.aosp.candidates.find((x) => x.id === id);
}
