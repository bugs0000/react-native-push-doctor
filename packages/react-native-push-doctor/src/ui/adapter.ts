/**
 * The ONLY file that maps the frozen contract (DiagnosisReport) to what the
 * screen draws. Pure functions, no React, fully unit-tested.
 */
import type {
  DeviceInfo,
  DiagnosisItem,
  DiagnosisReport,
  Severity,
} from '../contract';
import { itemKey } from '../contract';
import type { HealthStrings, ItemCopy, SectionKey } from './strings';
import { fmt } from './strings';
import type { HealthTheme, ToneKey } from './theme';
import { tone } from './theme';

/** Where an item is drawn. */
export type ItemGroup =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'unknown'
  | 'ok'
  | 'info'
  | 'notApplicable';

export type SourceLabelKey = keyof HealthStrings['source'];

export interface HealthItemView {
  key: string;
  item: DiagnosisItem;
  group: ItemGroup;
  /** Tone for icon + ring segment. */
  tone: ToneKey;
  title: string;
  detail: string;
  okTitle: string;
  fixLabel: string;
  /** Label of the "it is already right" answer for unknown items. */
  attestLabel: string;
  /** fix() can open something useful. */
  canFix: boolean;
  /** There is guidance even without a fix (steps or a note). */
  sourceLabel: SourceLabelKey;
  /** User confirmed via attest(true): shown as passed, labelled honestly. */
  attestedOk: boolean;
}

export interface HealthSection {
  key: SectionKey;
  title: string;
  items: HealthItemView[];
}

/**
 * `notChecked`: the report holds no countable check (native module missing,
 * Expo Go, web). Never shown as "all good".
 */
export type Verdict =
  'blocking' | 'delaying' | 'unknownOnly' | 'allGood' | 'notChecked';

export interface HealthView {
  items: HealthItemView[];
  sections: HealthSection[];
  /** Ring segments in drawing order (clockwise from 12 o'clock). */
  segments: ToneKey[];
  counts: {
    problems: number;
    unknown: number;
    ok: number;
    /** Items that count in "x of y checks passed" (excludes info / n/a). */
    total: number;
  };
  score: number;
  verdict: Verdict;
  device: DeviceInfo;
  profile: string | null;
}

export interface BuildViewOptions {
  strings: HealthStrings;
  appName: string;
  /** Show status not_applicable items in their own collapsed section. */
  showNotApplicable?: boolean;
  /** Item keys to hide entirely. */
  hide?: (item: DiagnosisItem) => boolean;
  /** Re-sort inside each section (default keeps report order, which is profile-ranked). */
  sortItems?: (a: DiagnosisItem, b: DiagnosisItem) => number;
  /** Replace items by key (fresh `after` items from fix results). */
  overrides?: Readonly<Record<string, DiagnosisItem>>;
  /** Section order. */
  sectionOrder?: readonly SectionKey[];
  /**
   * Keys just fixed: the card stays in its section (to show "Fixed") but
   * counts and ring segments already treat it as passed.
   */
  displayAsFixed?: ReadonlySet<string>;
}

export const DEFAULT_SECTION_ORDER: readonly SectionKey[] = [
  'critical',
  'high',
  'medium',
  'unknown',
  'low',
  'ok',
  'notApplicable',
  'info',
];

const SEVERITY_GROUP: Record<Severity, ItemGroup> = {
  critical: 'critical',
  high: 'high',
  medium: 'medium',
  low: 'low',
  info: 'low',
};

export function groupOf(item: DiagnosisItem): ItemGroup {
  if (item.id.startsWith('device.')) {
    return 'info';
  }
  switch (item.status) {
    case 'ok':
      return 'ok';
    case 'not_applicable':
      return 'notApplicable';
    case 'unknown':
      if (item.attested?.value === true) {
        return 'ok';
      }
      if (item.attested?.value === false) {
        // The user told us it is NOT set: treat it as a real problem.
        return SEVERITY_GROUP[item.severity];
      }
      return 'unknown';
    default:
      return SEVERITY_GROUP[item.severity];
  }
}

function toneOf(group: ItemGroup): ToneKey {
  switch (group) {
    case 'notApplicable':
    case 'info':
      return 'info';
    default:
      return group;
  }
}

export function sourceLabelOf(item: DiagnosisItem): SourceLabelKey {
  if (item.attested) {
    return 'userAttested';
  }
  if (item.status === 'unknown') {
    return 'unknown';
  }
  const kind = item.source?.kind;
  if (kind === 'heuristic' || item.confidence === 'heuristic') {
    return 'heuristic';
  }
  if (kind === 'probe') {
    return 'probe';
  }
  if (kind === 'dataset') {
    return 'dataset';
  }
  if (kind === 'userAttested') {
    return 'userAttested';
  }
  return item.confidence === 'likely' ? 'likely' : 'certain';
}

/** Copy for one item: strings.items[id] -> item text -> generic. */
/** Copy for one item after picking subject/plain variants and filling placeholders. */
export type ResolvedCopy = Required<
  Pick<ItemCopy, 'title' | 'detail' | 'okTitle' | 'fixLabel' | 'attestLabel'>
>;

/** User-visible name of the item's subject: channel name from evidence, else the id. */
export function subjectNameOf(item: DiagnosisItem): string {
  const name = (item.evidence as Record<string, unknown> | undefined)?.name;
  if (typeof name === 'string' && name.trim()) return name.trim();
  return item.subject ?? '';
}

export function copyFor(
  item: DiagnosisItem,
  strings: HealthStrings,
  appName: string
): ResolvedCopy {
  const c: ItemCopy = strings.items[item.id] ?? {};
  const vars = { app: appName, subject: subjectNameOf(item) };
  const title = fmt(
    (item.subject ? c.subjectTitle : undefined) ?? c.title ?? item.title,
    vars
  );
  return {
    title,
    detail: fmt(c.detail ?? item.detail, vars),
    okTitle: fmt(
      (item.subject ? c.subjectOkTitle : undefined) ?? c.okTitle ?? item.title,
      vars
    ),
    fixLabel: fmt(
      c.fixLabel ?? item.fix?.label ?? strings.fix.defaultLabel,
      vars
    ),
    attestLabel: fmt(c.attestLabel ?? strings.fix.attestOk, vars),
  };
}

export function canFix(item: DiagnosisItem): boolean {
  const f = item.fix;
  if (!f || f.kind === 'manual') {
    return false;
  }
  return f.available !== false;
}

export function buildView(
  report: DiagnosisReport,
  opts: BuildViewOptions
): HealthView {
  const { strings, appName } = opts;
  const order = opts.sectionOrder ?? DEFAULT_SECTION_ORDER;
  const present = new Set(report.items.map(itemKey));
  // A pinned card (fix in flight / "Fixed" hold) stays even when the re-check
  // dropped the item (diagnose({ includeHealthy: false }) omits passed items).
  const orphans = Object.entries(opts.overrides ?? {})
    .filter(([k]) => !present.has(k))
    .map(([, it]) => it);
  const sourceItems = report.items
    .map((it) => opts.overrides?.[itemKey(it)] ?? it)
    .concat(orphans)
    .filter((it) => !opts.hide?.(it));
  const sorted = opts.sortItems
    ? [...sourceItems].sort(opts.sortItems)
    : sourceItems;

  const items: HealthItemView[] = sorted.map((item) => {
    const group = groupOf(item);
    const copy = copyFor(item, strings, appName);
    return {
      key: itemKey(item),
      item,
      group,
      tone: toneOf(group),
      title: copy.title,
      detail: copy.detail,
      okTitle: copy.okTitle,
      fixLabel: copy.fixLabel,
      attestLabel: copy.attestLabel,
      canFix: canFix(item),
      sourceLabel: sourceLabelOf(item),
      attestedOk: item.attested?.value === true,
    };
  });

  const byGroup = new Map<ItemGroup, HealthItemView[]>();
  for (const v of items) {
    const list = byGroup.get(v.group) ?? [];
    list.push(v);
    byGroup.set(v.group, list);
  }
  const sections: HealthSection[] = [];
  for (const key of order) {
    if (key === 'notApplicable' && !opts.showNotApplicable) {
      continue;
    }
    const list = byGroup.get(key);
    if (list && list.length) {
      sections.push({ key, title: strings.sections[key], items: list });
    }
  }

  const fixedNow = opts.displayAsFixed;
  const effGroup = (v: HealthItemView): ItemGroup =>
    fixedNow?.has(v.key) && v.group !== 'info' && v.group !== 'notApplicable'
      ? 'ok'
      : v.group;
  const isProblem = (g: ItemGroup) =>
    g === 'critical' || g === 'high' || g === 'medium' || g === 'low';
  const problems = items.filter((v) => isProblem(effGroup(v))).length;
  const unknown = items.filter((v) => effGroup(v) === 'unknown').length;
  const ok = items.filter((v) => effGroup(v) === 'ok').length;

  // Ring: problems by severity, then unknown, then passed. A just-fixed item
  // keeps its slot and turns green in place.
  const problemOrder: ItemGroup[] = [
    'critical',
    'high',
    'medium',
    'low',
    'unknown',
    'ok',
  ];
  const segments: ToneKey[] = problemOrder.flatMap((g) =>
    (byGroup.get(g) ?? []).map((v) => (effGroup(v) === 'ok' ? 'ok' : v.tone))
  );

  const hasBlocking = items.some((v) => {
    const g = effGroup(v);
    return g === 'critical' || g === 'high';
  });
  const verdict: Verdict = hasBlocking
    ? 'blocking'
    : problems + unknown + ok === 0
      ? 'notChecked'
      : problems > 0
        ? 'delaying'
        : unknown > 0
          ? 'unknownOnly'
          : 'allGood';

  return {
    items,
    sections,
    segments,
    counts: { problems, unknown, ok, total: problems + unknown + ok },
    score: report.score,
    verdict,
    device: report.device,
    profile: report.profile,
  };
}

/** Headline + sub line for the summary. */
export function summaryText(
  view: HealthView,
  strings: HealthStrings,
  appName: string,
  fixing?: { fixed: number; active: boolean }
): { headline: string; sub: string } {
  const profileKey = (view.profile ??
    'default') as keyof HealthStrings['profileNoun'];
  const noun = strings.profileNoun[profileKey] ?? strings.profileNoun.default;
  const vars = {
    noun,
    nounLower: noun.toLocaleLowerCase(strings.locale),
    app: appName,
  };
  const { problems, unknown, ok, total } = view.counts;
  const passed = fmt(strings.summary.passed, { passed: ok, total });
  if (fixing?.active) {
    return {
      headline: strings.headline.fixing,
      sub: fmt(strings.summary.fixingTail, {
        fixed: fixing.fixed,
        left: problems,
      }),
    };
  }
  switch (view.verdict) {
    case 'blocking':
    case 'delaying': {
      const need =
        problems === 1
          ? strings.summary.needChangeOne
          : fmt(strings.summary.needChange, { count: problems });
      return {
        headline: fmt(
          view.verdict === 'blocking'
            ? strings.headline.blocking
            : strings.headline.delaying,
          vars
        ),
        sub: `${need} ${passed}`,
      };
    }
    case 'notChecked':
      return {
        headline: fmt(strings.headline.notChecked, vars),
        sub: fmt(strings.summary.notCheckedBody, vars),
      };
    case 'unknownOnly':
      return {
        headline: fmt(strings.headline.unknownOnly, vars),
        sub: `${passed} ${
          unknown === 1
            ? strings.summary.onlyYouOne
            : fmt(strings.summary.onlyYou, { count: unknown })
        }`,
      };
    default:
      return {
        headline: fmt(strings.headline.allGood, vars),
        sub: `${passed} ${fmt(strings.summary.allGoodTail, vars)}`,
      };
  }
}

/** Resolve tone colours for a ring. */
export function segmentColors(
  segments: readonly ToneKey[],
  theme: HealthTheme
): string[] {
  return segments.map((k) => tone(theme, k).fg);
}

/** "Samsung Galaxy A22 5G" style display name. */
export function deviceName(d: DeviceInfo): string {
  if (d.platform === 'ios') {
    return d.model;
  }
  const maker = d.makerName ?? d.manufacturer;
  if (!maker) {
    return d.model;
  }
  return d.model.toLowerCase().startsWith(maker.toLowerCase())
    ? d.model
    : `${maker.charAt(0).toUpperCase()}${maker.slice(1)} ${d.model}`;
}

/** "Android 13, One UI 5.1" / "iOS 26.1". */
export function deviceOs(d: DeviceInfo): string {
  if (d.platform === 'ios') {
    return `iOS ${d.osVersion}`;
  }
  const skin =
    d.rom !== 'stock' && d.rom !== 'unknown' && d.romName
      ? `, ${d.romName}${d.romVersion ? ' ' + d.romVersion : ''}`
      : '';
  return `Android ${d.osVersion}${skin}`;
}
