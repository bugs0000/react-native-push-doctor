/** Programmatic API: runCheck() / runPayloadLint(). Used by main.ts, the healthCheck and tests. */
import * as fs from 'fs';
import * as path from 'path';
import { readBaseline } from './baseline';
import {
  loadConfig,
  loadPlugins,
  profilesOf,
  type PushDoctorConfig,
} from './config';
import {
  materializeAll,
  runRules,
  selectRules,
  sortFindings,
  type RuleSetting,
} from './engine';
import { parseJsonWithPositions } from './payload/jsonpos';
import { normalize } from './payload/normalize';
import type { PayloadContext } from './payload/rules';
import { loadPolicy, type PolicyData } from './policy/policy';
import { trustedKeys, verifyPolicyDocument } from './policy/update';
import { loadProject, type ProjectModel } from './project/load';
import type { CheckContext } from './rules/context';
import type { RuleDef } from './rules/define';
import { payloadRuleDefs, projectRuleDefs } from './rules/index';
import type { RunInputs, RunReport } from './output/report';
import type { Profile, ResolvedFinding, Severity } from './types';
import { VERSION } from './version';

export interface CommonOptions {
  root: string;
  profiles?: Profile[];
  failOn?: Severity;
  strict?: boolean;
  configFile?: string | false;
  baselineFile?: string;
  ruleSettings?: Record<string, RuleSetting>;
  only?: string[];
  policyFile?: string;
  policyCacheDir?: string;
  publicKeys?: Record<string, string>;
  now?: Date;
}

export interface CheckOptions extends CommonOptions {
  allowExec?: boolean;
  expoMode?: 'auto' | 'cli' | 'static';
  expoConfigFile?: string;
  variant?: string;
  manifestPath?: string;
  mergedManifestPath?: string;
  mergerReportPath?: string;
  useMerged?: boolean;
  targetSdk?: number;
}

export interface Prepared {
  config: PushDoctorConfig;
  configFile?: string;
  profiles: Profile[];
  failOn: Severity;
  policy: { data: PolicyData; origin: string };
  baseline?: Map<string, string>;
  baselineFile?: string;
  pluginRules: RuleDef<any>[];
  ruleSettings: Record<string, RuleSetting>;
  weights?: Record<string, number>;
}

export function prepare(o: CommonOptions): Prepared {
  const root = path.resolve(o.root);
  const { config, file } =
    o.configFile === false
      ? { config: {} as PushDoctorConfig, file: undefined }
      : loadConfig(root, o.configFile || undefined);
  const strict = o.strict ?? config.strict ?? false;
  const profiles = o.profiles?.length ? o.profiles : profilesOf(config);
  const failOn: Severity =
    o.failOn ?? (strict ? 'low' : (config.failOn ?? 'high'));
  const keys = trustedKeys({
    ...(config.policy?.publicKeys ?? {}),
    ...(o.publicKeys ?? {}),
  });
  const policy = loadPolicy({
    policyFile:
      o.policyFile ??
      (config.policy?.file
        ? path.resolve(root, config.policy.file)
        : undefined),
    cacheDir: o.policyCacheDir ?? config.policy?.cacheDir,
    verify: Object.keys(keys).length
      ? (doc) => verifyPolicyDocument(doc, keys, o.now)
      : undefined,
  });
  const baselinePath =
    o.baselineFile ??
    (config.baseline ? path.resolve(root, config.baseline) : undefined);
  const baselineFile = baselinePath
    ? path.resolve(root, baselinePath)
    : undefined;
  const baseline = baselineFile ? readBaseline(baselineFile) : undefined;
  const ruleSettings: Record<string, RuleSetting> = {
    ...(config.rules ?? {}),
    ...(o.ruleSettings ?? {}),
  };
  if (strict) {
    // Strict CI: "could not evaluate" must fail too.
    for (const id of [
      'config.target-sdk-unknown',
      'config.expo-config-unevaluated',
    ])
      if (!ruleSettings[id]) ruleSettings[id] = 'low';
  }
  const pluginRules = loadPlugins(root, config.plugins).flatMap((p) => p.rules);
  return {
    config,
    configFile: file,
    profiles,
    failOn,
    policy,
    baseline,
    baselineFile,
    pluginRules,
    ruleSettings,
    weights: config.profileWeights,
  };
}

/** "Did you mean" for rule ids: same last segment, or edit distance <= 3. */
export function suggestRuleIds(id: string, known: string[]): string[] {
  const tail = id.split('.').pop() ?? id;
  const near = known.filter(
    (k) =>
      k.endsWith(`.${tail}`) ||
      k.split('.').pop() === tail ||
      distance(id, k) <= 3
  );
  return near.slice(0, 3);
}

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [
    i,
    ...new Array<number>(b.length).fill(0),
  ]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i]![j] = Math.min(
        d[i - 1]![j]! + 1,
        d[i]![j - 1]! + 1,
        d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
  return d[a.length]![b.length]!;
}

/** ESLint/knip-style config hints: a typo in a rule id must not silently disable nothing. */
function ruleIdWarnings(
  prepared: Prepared,
  only: string[] | undefined
): string[] {
  const known = [
    ...projectRuleDefs,
    ...payloadRuleDefs,
    ...prepared.pluginRules,
  ].map((r) => r.id);
  const set = new Set(known);
  const out: string[] = [];
  for (const [where, ids] of [
    ['rules', Object.keys(prepared.ruleSettings)],
    ['--only', only ?? []],
  ] as const) {
    for (const id of ids) {
      if (set.has(id)) continue;
      const s = suggestRuleIds(id, known);
      out.push(
        `${where}: unknown rule id "${id}"${s.length ? ` (did you mean ${s.join(', ')}?)` : ''}; it has no effect.`
      );
    }
  }
  return out;
}

/** Baseline entries of rules that RAN this time but matched nothing (fixed). Entries of rules that did not run are not judged. */
function staleBaselineCount(
  baseline: Map<string, string> | undefined,
  ran: { meta: { id: string } }[],
  findings: { fingerprint: string }[]
): number | undefined {
  if (!baseline) return undefined;
  const ranIds = new Set(ran.map((r) => r.meta.id));
  const seen = new Set(findings.map((f) => f.fingerprint));
  let n = 0;
  for (const [fp, ruleId] of baseline)
    if (ranIds.has(ruleId) && !seen.has(fp)) n++;
  return n;
}

/**
 * "X is missing" rules judge ABSENCE in the Expo config. When app.config.(js|ts)
 * could not be evaluated and there are no native folders to read, the value
 * may well be set there (real case: googleServicesFile computed per build
 * variant), so these findings become low-confidence advice, capped at low.
 */
const ABSENCE_RULES = new Set([
  'config.google-services-json-missing',
  'config.google-service-info-plist-missing',
  'manifest.post-notifications-missing',
  'manifest.fcm-default-channel-missing',
  'manifest.fcm-default-icon-missing',
  'plist.aps-environment-missing',
  'plist.remote-notification-mode-missing',
  'plist.time-sensitive-entitlement-missing',
]);
const RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

function softenUnevaluatedAbsence(
  project: ProjectModel,
  findings: ResolvedFinding[],
  settings: Record<string, RuleSetting>
): void {
  const e = project.expo;
  if (
    !e ||
    !e.dynamic ||
    e.source === 'cli-introspect' ||
    e.source === 'cli-public' ||
    e.source === 'provided'
  )
    return;
  for (const f of findings) {
    if (!ABSENCE_RULES.has(f.ruleId) || settings[f.ruleId]) continue;
    const nativeAndroid =
      f.rule.platform === 'android' && project.android.appManifest;
    const nativeIos = f.rule.platform === 'ios' && project.ios.appInfoPlist;
    if (nativeAndroid || nativeIos) continue;
    f.confidence = 'low';
    if (RANK[f.severity] > RANK.low) f.severity = 'low';
    f.message += ` (${e.file ?? 'app.config'} was not evaluated and may set this.)`;
  }
}

export interface CheckResult {
  report: RunReport;
  project: ProjectModel;
  prepared: Prepared;
}

export async function runCheck(o: CheckOptions): Promise<CheckResult> {
  const root = path.resolve(o.root);
  const prepared = prepare(o);
  const { config, policy } = prepared;
  const project = loadProject(root, {
    expoMode: o.expoMode ?? config.expo?.config ?? 'auto',
    allowExec: o.allowExec ?? true,
    expoConfigFile: o.expoConfigFile ?? config.expo?.configFile,
    variant: o.variant ?? config.android?.variant,
    manifestPath: o.manifestPath ?? config.android?.manifest,
    mergedManifestPath: o.mergedManifestPath ?? config.android?.mergedManifest,
    mergerReportPath: o.mergerReportPath ?? config.android?.mergerReport,
    useMerged: o.useMerged ?? config.android?.useMerged,
    sdkDefaults: policy.data.sdkDefaults,
  });
  const forcedSdk = o.targetSdk ?? config.android?.targetSdk;
  if (forcedSdk)
    project.android.targetSdk = {
      value: forcedSdk,
      source: '--target-sdk',
      confidence: 'high',
    };

  const defs: RuleDef<CheckContext>[] = [
    ...projectRuleDefs,
    ...prepared.pluginRules.filter((r) => (r.scope ?? 'project') === 'project'),
  ];
  const rules = materializeAll(defs, policy.data);
  const ctx: CheckContext = {
    project,
    profiles: prepared.profiles,
    policy: policy.data,
    now: o.now ?? new Date(),
  };
  const findings = await runRules(rules, ctx, {
    ruleSettings: prepared.ruleSettings,
    only: o.only,
    baseline: prepared.baseline,
    weights: prepared.weights,
  });
  softenUnevaluatedAbsence(project, findings, prepared.ruleSettings);
  sortFindings(findings); // severities may have changed
  const report: RunReport = {
    command: 'check',
    toolVersion: VERSION,
    root,
    projectKind: project.kind,
    inputs: describeInputs(project),
    profiles: prepared.profiles,
    policy: {
      version: policy.data.version,
      date: policy.data.date,
      origin: policy.origin === 'bundled' ? 'bundled' : 'cache',
    },
    failOn: prepared.failOn,
    findings,
    rules: rules.map((r) => r.meta),
    generatedAt: (o.now ?? new Date()).toISOString(),
    warnings: ruleIdWarnings(prepared, o.only),
    staleBaseline: staleBaselineCount(
      prepared.baseline,
      selectRules(rules, { only: o.only, ruleSettings: prepared.ruleSettings }),
      findings
    ),
    baselineFile: prepared.baselineFile,
  };
  return { report, project, prepared };
}

export function describeInputs(p: ProjectModel): RunInputs {
  const a = p.android;
  return {
    manifest: a.appManifest?.file,
    merged: a.effective.mergedFile
      ? `${a.effective.mergedFile}${a.mergedStale ? ' (older than AndroidManifest.xml: rebuild)' : ''}`
      : undefined,
    mergerReport: a.effective.mergerReportFile,
    libraries: p.missingDeps.length
      ? `${new Set(a.libraryManifests.map((l) => l.pkg)).size} library manifests; ${p.missingDeps.length} dependencies NOT INSTALLED (run npm install for full results)`
      : a.libraryManifests.length
        ? `${new Set(a.libraryManifests.map((l) => l.pkg)).size} library manifests`
        : undefined,
    expo: p.expo
      ? `${p.expo.file ?? 'app.json'} (${p.expo.source})`
      : undefined,
    targetSdk: a.targetSdk
      ? `${a.targetSdk.value} (${a.targetSdk.source})`
      : undefined,
    infoPlist: p.ios.appInfoPlist?.file,
    entitlements: p.ios.appEntitlements?.file,
  };
}

export interface PayloadOptions extends CommonOptions {
  /** File path, or '-' with `text`. */
  file: string;
  text?: string;
}

export async function runPayloadLint(o: PayloadOptions): Promise<RunReport> {
  const prepared = prepare(o);
  const text = o.text ?? fs.readFileSync(path.resolve(o.root, o.file), 'utf8');
  const { value, positions } = parseJsonWithPositions(text);
  const fileRel =
    o.file === '-'
      ? '<stdin>'
      : path
          .relative(path.resolve(o.root), path.resolve(o.root, o.file))
          .split(path.sep)
          .join('/');
  const ctx: PayloadContext = {
    file: fileRel,
    text,
    messages: normalize(value),
    positions,
    profiles: prepared.profiles,
  };
  const defs: RuleDef<PayloadContext>[] = [
    ...payloadRuleDefs,
    ...prepared.pluginRules.filter((r) => r.scope === 'payload'),
  ];
  const rules = materializeAll(defs, prepared.policy.data);
  const findings = await runRules(rules, ctx, {
    ruleSettings: prepared.ruleSettings,
    only: o.only,
    baseline: prepared.baseline,
    weights: prepared.weights,
  });
  return {
    command: 'lint-payload',
    toolVersion: VERSION,
    root: path.resolve(o.root),
    inputs: {
      payload: fileRel,
      formats: [...new Set(ctx.messages.map((m) => m.format))],
      messages: ctx.messages.length,
    },
    profiles: prepared.profiles,
    policy: {
      version: prepared.policy.data.version,
      date: prepared.policy.data.date,
      origin: prepared.policy.origin === 'bundled' ? 'bundled' : 'cache',
    },
    failOn: prepared.failOn,
    findings,
    rules: rules.map((r) => r.meta),
    generatedAt: (o.now ?? new Date()).toISOString(),
    warnings: ruleIdWarnings(prepared, o.only),
    staleBaseline: staleBaselineCount(
      prepared.baseline,
      selectRules(rules, { only: o.only, ruleSettings: prepared.ruleSettings }),
      findings
    ),
    baselineFile: prepared.baselineFile,
  };
}
