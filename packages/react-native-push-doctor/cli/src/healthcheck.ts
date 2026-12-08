/**
 * `npx react-native doctor` integration. @react-native-community/cli loads
 * `healthChecks` from every dependency's react-native.config.js (cli-config
 * loadConfig merges `config.healthChecks`), so installing this package adds a
 * "Push notifications" section to `react-native doctor`.
 *
 * This module is loaded on EVERY RN CLI command: it must be cheap and must not
 * throw at load. The engine is required lazily inside getDiagnostics.
 */
import type { CheckResult } from './run';
import type { ResolvedFinding, Severity } from './types';

type Loader = {
  start?(t?: string): unknown;
  succeed?(t?: string): unknown;
  fail?(t?: string): unknown;
  info?(t?: string): unknown;
};
type LogManual = (a: {
  healthcheck?: string;
  url?: string;
  command?: string;
  message?: string;
}) => void;

interface HealthCheck {
  label: string;
  isRequired: boolean;
  description: string;
  getDiagnostics(
    env: unknown,
    config?: { root?: string }
  ): Promise<{ needsToBeFixed: boolean | string; description?: string }>;
  runAutomaticFix(a: {
    loader: Loader;
    logManualInstallation: LogManual;
    config?: { root?: string };
  }): Promise<void>;
}

const cache = new Map<string, Promise<CheckResult>>();

function run(root: string): Promise<CheckResult> {
  let p = cache.get(root);
  if (!p) {
    const { runCheck } = require('./run') as typeof import('./run');
    p = runCheck({ root, allowExec: false });
    cache.set(root, p);
  }
  return p;
}

const RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

function group(
  label: string,
  categories: string[],
  isRequired: boolean,
  minSeverity: Severity
): HealthCheck {
  const pick = (r: CheckResult): ResolvedFinding[] =>
    r.report.findings.filter(
      (f) =>
        !f.suppressed &&
        categories.includes(f.rule.category) &&
        RANK[f.severity] >= RANK[minSeverity]
    );
  return {
    label,
    isRequired,
    description: `react-native-push-doctor: ${label}`,
    async getDiagnostics(_env, config) {
      try {
        const res = await run(config?.root ?? process.cwd());
        const list = pick(res);
        if (!list.length) return { needsToBeFixed: false, description: 'OK' };
        const text = list
          .map((f) => `${f.severity}: ${f.message} [${f.ruleId}]`)
          .join('\n');
        return { needsToBeFixed: text, description: text };
      } catch (e) {
        return {
          needsToBeFixed: false,
          description: `push-doctor could not run: ${(e as Error).message}`,
        };
      }
    },
    async runAutomaticFix({ loader, logManualInstallation, config }) {
      const root = config?.root ?? process.cwd();
      const res = await run(root);
      const list = pick(res);

      const { applyFixes } = require('./fix') as typeof import('./fix');
      const plan = applyFixes(list, { root, unsafe: false, dryRun: false });
      cache.delete(root);
      if (plan.some((p) => p.applied))
        loader.succeed?.(
          `${label}: applied ${plan.filter((p) => p.applied).length} safe fix(es)`
        );
      else loader.info?.(`${label}: no safe automatic fix`);
      for (const f of list.filter((x) => !x.fix?.safe)) {
        logManualInstallation({
          healthcheck: label,
          message: `${f.message} ${f.rule.fixHint ?? ''}`.trim(),
          url: f.rule.docsUrl,
        });
      }
    },
  };
}

export const healthChecks = [
  {
    label: 'Push notifications (react-native-push-doctor)',
    healthchecks: [
      group('Google Play policy', ['play-policy'], true, 'high'),
      group('Android push setup', ['android'], false, 'medium'),
      group('iOS push setup', ['ios'], false, 'medium'),
      group(
        'Push dependencies',
        ['dependencies', 'expo', 'project'],
        false,
        'medium'
      ),
    ],
  },
];
