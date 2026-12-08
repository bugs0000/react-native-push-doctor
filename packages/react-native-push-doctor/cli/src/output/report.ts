/** The run result every renderer consumes. */
import {
  CONTRACT_VERSION,
  toDiagnosisItem,
  type CliDiagnosisItem,
} from '../contract';
import { countBySeverity, failing } from '../engine';
import type {
  Category,
  Profile,
  ResolvedFinding,
  RuleMeta,
  Severity,
} from '../types';

export const TOOL_NAME = 'react-native-push-doctor';
export const TOOL_URI =
  'https://github.com/farisbasha/react-native-push-doctor';

export interface RunInputs {
  [key: string]: string | number | boolean | string[] | undefined;
}

export interface RunReport {
  command: 'check' | 'lint-payload';
  toolVersion: string;
  root: string;
  projectKind?: string;
  inputs: RunInputs;
  profiles: Profile[];
  policy: { version: string; date: string; origin: string };
  failOn: Severity;
  findings: ResolvedFinding[];
  /** All rules that ran (SARIF `tool.driver.rules`). */
  rules: RuleMeta[];
  generatedAt: string;
  /** Config/flag problems that did not stop the run (unknown rule ids...). */
  warnings?: string[];
  /** Baseline entries that no longer match any finding (fixed): prune with --write-baseline. */
  staleBaseline?: number;
  /** Absolute path of the baseline in use (not serialised). */
  baselineFile?: string;
}

export function exitCodeFor(r: RunReport): number {
  return failing(r.findings, r.failOn).length ? 1 : 0;
}

export interface JsonReport {
  schemaVersion: 1;
  tool: { name: string; version: string; contractVersion: number };
  command: RunReport['command'];
  generatedAt: string;
  project: { root: string; kind?: string; inputs: RunInputs };
  profiles: Profile[];
  policy: RunReport['policy'];
  failOn: Severity;
  summary: Record<Severity, number> & {
    total: number;
    suppressed: number;
    failing: number;
    staleBaseline?: number;
  };
  /** 0-100, same formula as the runtime DiagnosisReport.score (CONTRACT §3). */
  score: number;
  exitCode: number;
  warnings?: string[];
  items: CliDiagnosisItem[];
  /** Metadata of the rules that produced items, keyed by id (eslint json-with-metadata). */
  rules: Record<string, JsonRuleMeta>;
}

export interface JsonRuleMeta {
  title: string;
  category: string;
  defaultSeverity: Severity;
  docsUrl: string;
  sources: { url: string; quote?: string; verbatim?: boolean }[];
  fixHint?: string;
}

export function toJsonReport(r: RunReport): JsonReport {
  const counts = countBySeverity(r.findings);
  const items = r.findings.map(toDiagnosisItem);
  return {
    schemaVersion: 1,
    tool: {
      name: TOOL_NAME,
      version: r.toolVersion,
      contractVersion: CONTRACT_VERSION,
    },
    command: r.command,
    generatedAt: r.generatedAt,
    project: { root: '.', kind: r.projectKind, inputs: r.inputs },
    profiles: r.profiles,
    policy: r.policy,
    failOn: r.failOn,
    summary: {
      ...counts,
      total: r.findings.filter((f) => !f.suppressed).length,
      suppressed: r.findings.filter((f) => f.suppressed).length,
      failing: failing(r.findings, r.failOn).length,
      ...(r.staleBaseline ? { staleBaseline: r.staleBaseline } : {}),
    },
    score: scoreOf(items),
    exitCode: exitCodeFor(r),
    ...(r.warnings?.length ? { warnings: r.warnings } : {}),
    items,
    rules: Object.fromEntries(
      [...new Map(r.findings.map((f) => [f.rule.id, f.rule])).values()]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map((m) => [
          m.id,
          {
            title: m.title,
            category: m.category,
            defaultSeverity: m.defaultSeverity,
            docsUrl: m.docsUrl,
            sources: m.sources.map((s) => ({
              url: s.url,
              ...(s.quote ? { quote: s.quote, verbatim: !!s.verbatim } : {}),
            })),
            ...(m.fixHint ? { fixHint: m.fixHint } : {}),
          },
        ])
    ),
  };
}

export const CATEGORY_LABEL: Record<Category, string> = {
  'play-policy': 'Google Play policy',
  'android': 'Android',
  'ios': 'iOS',
  'dependencies': 'Dependencies',
  'expo': 'Expo',
  'payload': 'Payload',
  'project': 'Project',
};

const PENALTY: Record<Severity, number> = {
  critical: 40,
  high: 20,
  medium: 8,
  low: 3,
  info: 0,
};

/** CONTRACT §3 score: problem = full penalty (x0.5 when heuristic), unknown = x0.25; suppressed items excluded. */
export function scoreOf(items: CliDiagnosisItem[]): number {
  let sum = 0;
  for (const i of items) {
    if (i.suppressed) continue;
    const p = PENALTY[i.severity];
    if (i.status === 'problem')
      sum += i.confidence === 'heuristic' ? p * 0.5 : p;
    else if (i.status === 'unknown') sum += p * 0.25;
  }
  return Math.max(0, Math.round(100 - sum));
}
