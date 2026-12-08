/**
 * Builds the same `open-settings` FixAction core builds for `oem.autostart`, so that when this
 * probe REPLACES core's item (same key, CONTRACT.md §10) core's fix() still has the dataset
 * candidate ids to try.
 *
 * Mirrors android-oem-settings/src/select.ts (findMaker + candidateMatches + selectCandidates,
 * same monorepo, MIT) without importing it at runtime. Remove once core passes its own items to
 * probes (an additive `ProbeContext.items`).
 */
import type { IntentCandidate } from './api';
import type {
  Candidate,
  DiagnosisItem,
  FixAction,
  ProbeContext,
  Purpose,
} from './contract';

const lower = (s: string | undefined | null) =>
  (s ?? '').replace(/[A-Z]/g, (c) => c.toLowerCase());

/** Numeric dotted compare ("2.0" vs "1.10"); non-numeric parts compare as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

function matches(c: Candidate, ctx: ProbeContext): boolean {
  const d = ctx.device;
  const sdk = d.sdkInt ?? 0;
  if (c.roms && c.roms.length > 0 && !c.roms.includes(d.rom as never))
    return false;
  if (c.minSdk !== undefined && sdk < c.minSdk) return false;
  if (c.maxSdk !== undefined && sdk > c.maxSdk) return false;
  if (d.romVersion) {
    if (c.minRom !== undefined && compareVersions(d.romVersion, c.minRom) < 0)
      return false;
    if (c.maxRom !== undefined && compareVersions(d.romVersion, c.maxRom) > 0)
      return false;
  }
  if (c.region) {
    const region = lower(d.region);
    const isCn = region === 'cn' || region === '';
    if (c.region === 'cn' && !isCn) return false;
    if (c.region === 'global' && isCn && region !== '') return false;
  }
  return true;
}

/** Ordered dataset candidate ids for the purposes (maker first, then AOSP), like core. */
export function candidateIds(
  ctx: ProbeContext,
  purposes: readonly Purpose[]
): string[] {
  const ds = ctx.dataset;
  if (!ds || typeof ds !== 'object' || !ds.makers) return [];
  const brand = lower(ctx.device.brand);
  const man = lower(ctx.device.manufacturer);
  const entries = Object.entries(ds.makers);
  const maker =
    (ctx.device.makerKey ? ds.makers[ctx.device.makerKey] : undefined) ??
    entries.find(([, m]) => m.aliases.brands.includes(brand))?.[1] ??
    entries.find(([, m]) => m.aliases.manufacturers.includes(man))?.[1];
  const out: string[] = [];
  for (const p of purposes) {
    for (const c of maker?.candidates ?? []) {
      if (c.purpose === p && !c.requires && matches(c, ctx)) out.push(c.id);
    }
    for (const c of ds.aosp?.candidates ?? []) {
      if (c.purpose === p && !c.requires && matches(c, ctx)) out.push(c.id);
    }
  }
  return Array.from(new Set(out));
}

export function autostartFix(ctx: ProbeContext): FixAction {
  const candidates = candidateIds(ctx, [
    'autostart',
    'manager-home',
    'app-details',
  ]);
  const fix: FixAction = {
    kind: 'open-settings',
    purpose: 'autostart',
    label: 'Allow autostart',
    candidates,
    available: candidates.length > 0,
    recheck: ['oem.autostart'],
    url: 'https://dontkillmyapp.com/xiaomi',
  };
  if (!candidates.length) fix.unavailableReason = 'no-screen';
  return fix;
}

export function batteryFix(ctx: ProbeContext): FixAction {
  const candidates = candidateIds(ctx, [
    'battery',
    'power-saver',
    'app-details',
  ]);
  const fix: FixAction = {
    kind: 'open-settings',
    purpose: 'battery',
    label: 'Set battery saver to No restrictions',
    candidates,
    available: candidates.length > 0,
    url: 'https://dontkillmyapp.com/xiaomi',
  };
  if (!candidates.length) fix.unavailableReason = 'no-screen';
  return fix;
}

export type { DiagnosisItem };

/**
 * Converts an android-oem-settings dataset candidate into an `openMiuiSettings` candidate.
 * Supports action / component / launchPackage / data / categories / string extras. Returns null
 * when the intent needs typed extras (boolean/int/long/array/bundle) the opener cannot pass, so a
 * half-built intent never opens the wrong page.
 */
export function fromDatasetCandidate(c: Candidate): IntentCandidate | null {
  const i = c?.intent;
  if (!i) return null;
  const extras: Record<string, string> = {};
  for (const e of i.extras ?? []) {
    if (e.type !== 'string') return null;
    extras[e.key] = e.value;
  }
  const out: IntentCandidate = { id: c.id, source: c.sources?.[0]?.url };
  if (i.component) {
    out.package = i.component.package;
    out.className = i.component.class;
    if (i.action) out.action = i.action;
  } else if (i.action) {
    out.action = i.action;
  } else if (i.launchPackage) {
    out.action = 'android.intent.action.MAIN';
    out.package = i.launchPackage;
    out.categories = ['android.intent.category.LAUNCHER'];
  } else {
    return null;
  }
  if (i.data) out.data = i.data;
  if (i.categories?.length)
    out.categories = [...(out.categories ?? []), ...i.categories];
  if (Object.keys(extras).length) out.extras = extras;
  return out;
}
