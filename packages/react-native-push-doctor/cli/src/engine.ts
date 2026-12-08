/**
 * Rule engine: runs rules (flutter-doctor style: a crashing rule becomes a
 * finding, never a doctor crash), applies config overrides + baseline, sorts,
 * fingerprints.
 */
import { createHash } from 'crypto';
import type { PolicyData } from './policy/policy';
import {
  materialize,
  type MaterializedRule,
  type RuleDef,
} from './rules/define';
import { SEVERITY_RANK } from './rules/context';
import type {
  Category,
  Finding,
  ResolvedFinding,
  RuleMeta,
  Severity,
} from './types';

export type RuleSetting = 'off' | Severity;

export interface EngineOptions {
  ruleSettings?: Record<string, RuleSetting>;
  only?: string[];
  /** Baseline fingerprints (fingerprint -> rule id). */
  baseline?: ReadonlyMap<string, string>;
  /** Custom profile weights (CONTRACT §3): severity shifts keyed by exact id or "prefix.*". */
  weights?: Record<string, number>;
}

/** Same resolution as src/severity.ts weightFor(): exact id wins, then the longest "prefix.*". */
export function weightFor(id: string, weights: Record<string, number>): number {
  if (Object.prototype.hasOwnProperty.call(weights, id))
    return weights[id] ?? 0;
  let best: { len: number; value: number } | null = null;
  for (const [key, value] of Object.entries(weights)) {
    if (!key.endsWith('.*')) continue;
    const prefix = key.slice(0, -1);
    if (id.startsWith(prefix) && (!best || prefix.length > best.len))
      best = { len: prefix.length, value };
  }
  return best ? best.value : 0;
}

function shift(s: Severity, by: number): Severity {
  const order: Severity[] = ['info', 'low', 'medium', 'high', 'critical'];
  return order[Math.max(0, Math.min(4, order.indexOf(s) + Math.round(by)))]!;
}

const CATEGORY_ORDER: Category[] = [
  'play-policy',
  'android',
  'ios',
  'dependencies',
  'expo',
  'payload',
  'project',
];

export function fingerprint(f: Finding): string {
  const libs = (f.attribution ?? [])
    .map((a) => a.library)
    .sort()
    .join(',');
  const subject = f.subject ?? f.location?.file ?? '';
  return createHash('sha256')
    .update(`${f.ruleId}\u0000${subject}\u0000${libs}`)
    .digest('hex')
    .slice(0, 16);
}

export function materializeAll<Ctx>(
  defs: RuleDef<Ctx>[],
  policy: PolicyData
): MaterializedRule<Ctx>[] {
  const seen = new Set<string>();
  return defs.map((d) => {
    if (seen.has(d.id)) throw new Error(`Duplicate rule id ${d.id}`);
    seen.add(d.id);
    return materialize(d, policy);
  });
}

/** Rules that actually run: --only filter, minus rules set to "off". */
export function selectRules<R extends { meta: RuleMeta }>(
  rules: R[],
  opts: Pick<EngineOptions, 'only' | 'ruleSettings'>
): R[] {
  const settings = opts.ruleSettings ?? {};
  return rules.filter(
    (r) =>
      (!opts.only?.length || opts.only.includes(r.meta.id)) &&
      settings[r.meta.id] !== 'off'
  );
}

export async function runRules<Ctx>(
  rules: MaterializedRule<Ctx>[],
  ctx: Ctx,
  opts: EngineOptions = {}
): Promise<ResolvedFinding[]> {
  const out: ResolvedFinding[] = [];
  const settings = opts.ruleSettings ?? {};
  const selected = selectRules(rules, opts);
  const results = await Promise.all(
    selected.map(async (r) => {
      try {
        return { r, findings: await r.check(ctx) };
      } catch (e) {
        const crash: Finding = {
          ruleId: r.meta.id,
          severity: 'info',
          confidence: 'low',
          subject: 'crashed',
          message: `The ${r.meta.id} check crashed: ${(e as Error).message}`,
          evidence: { crashed: true },
        };
        return { r, findings: [crash] };
      }
    })
  );
  for (const { r, findings } of results) {
    for (const f of findings) {
      const override = settings[r.meta.id];
      const base =
        f.baseSeverity ??
        (r.meta.profileSeverity ? r.meta.defaultSeverity : f.severity);
      const weighted = opts.weights
        ? shift(f.severity, weightFor(r.meta.id, opts.weights))
        : f.severity;
      const resolved: ResolvedFinding = {
        ...f,
        baseSeverity: override && override !== 'off' ? override : base,
        severity: override && override !== 'off' ? override : weighted,
        rule: r.meta,
        fingerprint: fingerprint(f),
      };
      if (opts.baseline?.has(resolved.fingerprint))
        resolved.suppressed = 'baseline';
      out.push(resolved);
    }
  }
  return sortFindings(out);
}

export function sortFindings<T extends ResolvedFinding>(list: T[]): T[] {
  return list.sort(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      CATEGORY_ORDER.indexOf(a.rule.category) -
        CATEGORY_ORDER.indexOf(b.rule.category) ||
      cmp(a.ruleId, b.ruleId) ||
      cmp(a.subject ?? '', b.subject ?? '') ||
      cmp(a.message, b.message)
  );
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function countBySeverity(
  list: ResolvedFinding[]
): Record<Severity, number> {
  const c: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  for (const f of list) if (!f.suppressed) c[f.severity]++;
  return c;
}

export function failing(
  list: ResolvedFinding[],
  failOn: Severity
): ResolvedFinding[] {
  return list.filter(
    (f) => !f.suppressed && SEVERITY_RANK[f.severity] >= SEVERITY_RANK[failOn]
  );
}

export type { RuleMeta };
