/**
 * Helpers shared by the Android and iOS rule sets.
 */
import {
  findMaker,
  isAggressive,
  selectCandidates,
  type DeviceMatch,
  type OemDataset,
  type Purpose,
  type RestrictedFlag,
} from 'android-oem-settings';
import type {
  Confidence,
  DeviceInfo,
  DiagnoseOptions,
  DiagnosisItem,
  Evidence,
  FixAction,
  ItemCategory,
  ItemSource,
  Platform,
  Severity,
  Status,
} from './contract';
import { BASE_SEVERITY } from './severity';

export interface ItemInput {
  id: string;
  subject?: string;
  title: string;
  detail: string;
  status: Status;
  /** Defaults to BASE_SEVERITY[id] ?? "info". */
  baseSeverity?: Severity;
  confidence: Confidence;
  source: ItemSource;
  evidence?: Evidence;
  platform: Platform;
  fix?: FixAction;
  category: ItemCategory;
}

export function makeItem(p: ItemInput): DiagnosisItem {
  const base = p.baseSeverity ?? BASE_SEVERITY[p.id] ?? 'info';
  const item: DiagnosisItem = {
    id: p.id,
    title: p.title,
    detail: p.detail,
    severity: base,
    baseSeverity: base,
    status: p.status,
    confidence: p.confidence,
    source: p.source,
    evidence: p.evidence ?? {},
    platform: p.platform,
    category: p.category,
  };
  if (p.subject !== undefined) {
    item.subject = p.subject;
  }
  if (p.fix) {
    item.fix = p.fix;
  }
  return item;
}

/** Context handed to rule sets. */
export interface RuleContext {
  device: DeviceInfo;
  dataset: OemDataset;
  options: DiagnoseOptions;
  /** Which restricted flags the app enabled through the config plugin. */
  flags: Record<RestrictedFlag, boolean>;
}

export function deviceMatch(device: DeviceInfo): DeviceMatch {
  const m: DeviceMatch = {
    brand: device.brand,
    manufacturer: device.manufacturer,
    rom: device.rom === 'ios' ? 'unknown' : device.rom,
    romVersion: device.romVersion,
    sdkInt: device.sdkInt ?? 0,
  };
  if (device.region !== undefined) {
    m.region = device.region;
  }
  return m;
}

export function aggressive(ctx: RuleContext): boolean {
  const hit = findMaker(ctx.dataset, ctx.device);
  return isAggressive(hit?.maker);
}

/**
 * Build an "open-settings" FixAction for purposes (in priority order).
 * Restricted candidates are kept but flagged; availability is computed.
 */
export function settingsFix(
  ctx: RuleContext,
  purposes: Purpose[],
  label: string,
  extra: Partial<FixAction> = {}
): FixAction {
  const selected = selectCandidates(
    ctx.dataset,
    deviceMatch(ctx.device),
    purposes
  );
  // Keep the purpose order the rule asked for (OEM first inside each purpose).
  const ordered = purposes.flatMap((p) =>
    selected.filter((s) => s.candidate.purpose === p)
  );
  const usable = ordered.filter(
    (s) => !s.candidate.requires || ctx.flags[s.candidate.requires]
  );
  const blockedFlag = ordered.find(
    (s) => s.candidate.requires && !ctx.flags[s.candidate.requires]
  )?.candidate.requires;
  const fix: FixAction = {
    kind: 'open-settings',
    purpose: purposes[0],
    label,
    candidates: ordered.map((s) => s.candidate.id),
    available: usable.length > 0,
    ...extra,
  };
  if (usable.length === 0) {
    fix.unavailableReason = blockedFlag ? 'restricted-flag-off' : 'no-screen';
    if (blockedFlag) {
      fix.requires = blockedFlag;
    }
  }
  return fix;
}

export function matchesFilter(
  id: string,
  patterns: readonly string[]
): boolean {
  return patterns.some((p) =>
    p.endsWith('.*') ? id.startsWith(p.slice(0, -1)) : p === id
  );
}
