/**
 * Play / Android / Apple / Firebase policy data. Bundled as dated JSON with a
 * source URL (and verbatim quote where confirmed) for every fact, so it can be
 * refreshed without a code release (`--update-policy`, signed with ed25519).
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { Severity, SourceRef } from '../types';

const bundled: PolicyData = require('./policy-data.json');

export interface PlayTargetRequirement {
  id: string;
  /** Minimum targetSdk once `effectiveDate` has passed. */
  minTargetSdk: number;
  effectiveDate: string;
  appliesTo: 'new-apps-and-updates' | 'existing-apps';
  /** Optional extension date Play may grant on request. */
  extensionDate?: string;
  sourceKey: string;
}

export interface DeprecatedLibrary {
  package: string;
  status: 'archived' | 'unmaintained' | 'deprecated';
  severity: Severity;
  replacement?: string;
  message: string;
  url: string;
  sourceKey?: string;
  /** Only flag when the installed major is <= this (e.g. react-native-firebase v5 monolith). */
  maxMajor?: number;
}

export interface PolicyData {
  schemaVersion: 1;
  version: string;
  date: string;
  /** Optional ISO date after which a signed copy is no longer accepted (update + cache). */
  expiresAt?: string;
  sources: Record<string, SourceRef & { title?: string }>;
  playTargetSdk: PlayTargetRequirement[];
  sdkDefaults: {
    expo: Record<string, { targetSdk: number; compileSdk?: number }>;
    reactNative: Record<string, { targetSdk: number; compileSdk?: number }>;
  };
  deprecatedLibraries: DeprecatedLibrary[];
  /** Android 14+ foreground service type -> required permission (null = none). */
  fgsTypePermissions: Record<string, string | null>;
  /** Android 15: types BOOT_COMPLETED receivers may not launch. */
  fgsBootRestrictedTypes: string[];
}

export function bundledPolicy(): PolicyData {
  return bundled;
}

export function defaultCacheDir(): string {
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(base, 'react-native-push-doctor');
}

/** Bundled data, or a newer verified cached copy written by --update-policy. */
export function loadPolicy(
  opts: {
    cacheDir?: string;
    policyFile?: string;
    verify?: (doc: Record<string, unknown>) => PolicyData;
  } = {}
): { data: PolicyData; origin: string } {
  if (opts.policyFile) {
    const data = JSON.parse(
      fs.readFileSync(opts.policyFile, 'utf8')
    ) as PolicyData;
    assertPolicy(data);
    return { data, origin: opts.policyFile };
  }
  const cacheFile = path.join(
    opts.cacheDir ?? defaultCacheDir(),
    'policy.json'
  );
  try {
    // The cache holds the signed document; without a verifier (no trusted key) it is ignored.
    if (!opts.verify) throw new Error('no verifier');
    const cached = opts.verify(JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
    if (compareVersion(cached.version, bundled.version) > 0)
      return { data: cached, origin: cacheFile };
  } catch {
    /* no cache */
  }
  return { data: bundled, origin: 'bundled' };
}

export function assertPolicy(d: PolicyData): void {
  if (
    !d ||
    d.schemaVersion !== 1 ||
    typeof d.version !== 'string' ||
    !d.sources ||
    !Array.isArray(d.playTargetSdk)
  ) {
    throw new Error('Invalid policy data (schemaVersion 1 expected)');
  }
}

/** Compare dotted versions like 2026.12.07. */
export function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export function sourceRefs(
  policy: PolicyData,
  keys: readonly string[]
): SourceRef[] {
  return keys.map((k) => {
    const s = policy.sources[k];
    if (!s) return { url: `missing-source:${k}` };
    const { title: _t, ...ref } = s;
    return ref;
  });
}
