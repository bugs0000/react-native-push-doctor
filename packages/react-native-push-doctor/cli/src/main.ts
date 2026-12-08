/**
 * `npx react-native-push-doctor [command] [options]`
 * Exit codes: 0 = nothing at/above --fail-on, 1 = findings at/above --fail-on,
 * 2 = usage/config error, 3 = internal error.
 */
import * as fs from 'fs';
import * as path from 'path';
import { parseArgs, UsageError, type OptionSpec } from './args';
import { writeBaseline } from './baseline';
import { ConfigError } from './config';
import { applyFixes, selectFixable } from './fix';
import {
  createStyle,
  detectColor,
  detectUnicode,
  wrapText,
} from './output/ansi';
import {
  exitCodeFor,
  toJsonReport,
  TOOL_NAME,
  type RunReport,
} from './output/report';
import { toSarif } from './output/sarif';
import { renderText } from './output/text';
import { bundledPolicy } from './policy/policy';
import {
  DEFAULT_POLICY_URL,
  generateKeyPair,
  signPolicyDocument,
  trustedKeys,
  updatePolicy,
} from './policy/update';
import { materializeAll, type RuleSetting } from './engine';
import { payloadRuleDefs, projectRuleDefs } from './rules/index';
import { toGithub } from './output/github';
import {
  prepare,
  runCheck,
  runPayloadLint,
  suggestRuleIds,
  type CommonOptions,
} from './run';
import {
  PROFILES,
  SEVERITIES,
  type Profile,
  type RuleMeta,
  type Severity,
} from './types';
import { VERSION } from './version';

export interface Io {
  stdout: { write(s: string): unknown; isTTY?: boolean; columns?: number };
  stderr: { write(s: string): unknown };
  stdin?: NodeJS.ReadableStream;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  now?: Date;
}

const COMMON: Record<string, OptionSpec> = {
  'help': { type: 'boolean', short: 'h' },
  'version': { type: 'boolean', short: 'v' },
  'profile': { type: 'string', multiple: true, short: 'p' },
  'strict': { type: 'boolean' },
  'fail-on': { type: 'string' },
  'json': { type: 'boolean' },
  'sarif': { type: 'boolean' },
  'format': { type: 'string', short: 'f' },
  'output': { type: 'string', short: 'o' },
  'baseline': { type: 'string' },
  'write-baseline': { type: 'string' },
  'config': { type: 'string', short: 'c' },
  'no-config': { type: 'boolean' },
  'rule': { type: 'string', multiple: true },
  'only': { type: 'string', multiple: true },
  'quiet': { type: 'boolean', short: 'q' },
  'verbose': { type: 'boolean', short: 'V' },
  'color': { type: 'boolean' },
  'ascii': { type: 'boolean' },
  'policy-file': { type: 'string' },
  'policy-public-key': { type: 'string', multiple: true },
  'policy-url': { type: 'string' },
  'update-policy': { type: 'boolean' },
  'offline': { type: 'boolean' },
  'cwd': { type: 'string' },
};

const CHECK: Record<string, OptionSpec> = {
  ...COMMON,
  'fix': { type: 'boolean' },
  'unsafe-fixes': { type: 'boolean' },
  'fix-rule': { type: 'string', multiple: true },
  'dry-run': { type: 'boolean' },
  'exec': { type: 'boolean' },
  'expo-config': { type: 'string' },
  'expo-mode': { type: 'string' },
  'variant': { type: 'string' },
  'manifest': { type: 'string' },
  'merged-manifest': { type: 'string' },
  'merger-report': { type: 'string' },
  'merged': { type: 'boolean' },
  'target-sdk': { type: 'string' },
};

const HELP = `${TOOL_NAME} ${VERSION}
Find why push notifications fail before your users do: Google Play policy
lint (USE_FULL_SCREEN_INTENT, SCHEDULE_EXACT_ALARM / USE_EXACT_ALARM,
REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, foreground service types), which library
added each permission, Android/iOS push setup, and FCM/APNs payload lint.

Usage
  npx ${TOOL_NAME} [check] [project-dir] [options]
  npx ${TOOL_NAME} lint-payload <file.json | -> [options]
  npx ${TOOL_NAME} explain <rule-id>
  npx ${TOOL_NAME} list-rules [--json]
  npx ${TOOL_NAME} init [--profile <p>] [--force]
  npx ${TOOL_NAME} policy show | update | keygen --out <dir> | sign --key <pem> --key-id <id> <in.json> [-o out.json]

Options
  -p, --profile <p>        App type: ${PROFILES.join(', ')} (repeat or comma-separate)
      --fail-on <sev>      Exit 1 at or above: ${SEVERITIES.join(', ')} (default high)
      --strict             --fail-on low, and "could not evaluate" also fails
      --json | --sarif     Machine output on stdout (or to --output <file>)
  -f, --format <f>         text | json | sarif | github (Actions annotations)
  -o, --output <file>      Write the report (text/JSON/SARIF) to a file
      --baseline <file>    Ignore findings listed in a baseline file
      --write-baseline <f> Accept all current findings into a baseline file
      --rule <id=sev|off>  Override a rule (repeatable)
      --only <id>          Run only these rules
      --fix                Apply safe fixes (add missing permissions)
      --unsafe-fixes       Also apply behaviour-changing fixes (remove permissions)
      --fix-rule <id>      Apply fixes of these rules only (safe or not)
      --dry-run            Show fixes without writing
      --no-exec            Never run the local Expo CLI to evaluate app.config.js
      --expo-config <f>    Use this \`expo config --json --type introspect\` output
      --variant <v>        Merged manifest variant (default: release, else newest)
      --manifest <f> | --merged-manifest <f> | --merger-report <f> | --no-merged
      --target-sdk <n>     Override the detected targetSdk
  -c, --config <f> | --no-config
  -q, --quiet | -V, --verbose | --color | --no-color | --ascii
      --update-policy      Fetch + verify signed policy data first (needs a trusted key)
      --policy-file <f>    Use this policy data file

Exit codes: 0 ok, 1 findings at/above --fail-on, 2 usage/config error, 3 internal error.
Works offline; the network is only used by --update-policy / policy update.
Docs: https://github.com/farisbasha/react-native-push-doctor/tree/main/packages/react-native-push-doctor/cli
`;

export async function main(
  argv: string[],
  io: Io = {
    stdout: process.stdout,
    stderr: process.stderr,
    stdin: process.stdin,
  }
): Promise<number> {
  const env = io.env ?? process.env;
  try {
    const cmds = [
      'check',
      'lint-payload',
      'explain',
      'list-rules',
      'init',
      'policy',
      'help',
      'version',
    ];
    let cmd = 'check';
    let rest = argv;
    if (argv[0] && cmds.includes(argv[0])) {
      cmd = argv[0];
      rest = argv.slice(1);
    }
    if (cmd === 'help') return out(io, HELP);
    if (cmd === 'version') return out(io, VERSION + '\n');
    const spec =
      cmd === 'check'
        ? CHECK
        : cmd === 'policy'
          ? {
              ...COMMON,
              'key': { type: 'string' as const },
              'key-id': { type: 'string' as const },
              'out': { type: 'string' as const },
            }
          : {
              ...COMMON,
              force: { type: 'boolean' as const },
              js: { type: 'boolean' as const },
            };
    const { positionals, values: v } = parseArgs(rest, spec);
    if (v.help) return out(io, HELP);
    if (v.version) return out(io, VERSION + '\n');
    const cwd = path.resolve(io.cwd ?? process.cwd(), (v.cwd as string) ?? '.');
    const style = createStyle(
      detectColor(v.color as boolean | undefined, io.stdout, env),
      !v.ascii && detectUnicode(env)
    );
    const width = Math.min(io.stdout.columns || 100, 120);

    const profiles = ((v.profile as string[]) ?? [])
      .flatMap((p) => p.split(','))
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        if (!PROFILES.includes(p as Profile))
          throw new UsageError(
            `Unknown profile "${p}". Use one of: ${PROFILES.join(', ')}`
          );
        return p as Profile;
      });
    const failOn = v['fail-on'] as string | undefined;
    if (failOn && !SEVERITIES.includes(failOn as Severity))
      throw new UsageError(`--fail-on must be one of ${SEVERITIES.join(', ')}`);
    const ruleSettings: Record<string, RuleSetting> = {};
    for (const r of (v.rule as string[]) ?? []) {
      const [id, sev] = r.split('=');
      if (
        !id ||
        !sev ||
        (sev !== 'off' && !SEVERITIES.includes(sev as Severity))
      )
        throw new UsageError(`--rule expects <id>=<severity|off>, got "${r}"`);
      ruleSettings[id] = sev as RuleSetting;
    }
    const publicKeys: Record<string, string> = {};
    for (const k of (v['policy-public-key'] as string[]) ?? []) {
      const i = k.indexOf('=');
      if (i < 1)
        throw new UsageError('--policy-public-key expects keyId=base64');
      publicKeys[k.slice(0, i)] = k.slice(i + 1);
    }
    const common = (root: string): CommonOptions => ({
      root,
      profiles,
      failOn: failOn as Severity | undefined,
      strict: v.strict as boolean | undefined,
      configFile:
        v['no-config'] || v.config === false
          ? false
          : (v.config as string | undefined),
      baselineFile: v.baseline
        ? path.resolve(cwd, v.baseline as string)
        : undefined,
      ruleSettings,
      only: v.only as string[] | undefined,
      policyFile: v['policy-file']
        ? path.resolve(cwd, v['policy-file'] as string)
        : undefined,
      publicKeys,
      now: io.now,
    });

    if (cmd === 'list-rules') return listRules(io, !!v.json, style);
    if (cmd === 'explain') {
      if (!positionals[0])
        throw new UsageError('explain needs a rule id (see list-rules)');
      return explain(io, positionals[0], width, style);
    }
    if (cmd === 'init')
      return init(io, cwd, positionals[0], profiles, !!v.force, !!v.js);
    if (cmd === 'policy')
      return policyCmd(
        io,
        cwd,
        positionals,
        v as Record<string, any>,
        publicKeys
      );

    if (v['update-policy']) {
      const root = path.resolve(cwd, positionals[0] ?? '.');
      const prep = prepare({
        ...common(root),
        configFile: common(root).configFile,
      });
      const res = await updatePolicy({
        url: (v['policy-url'] as string) ?? prep.config.policy?.updateUrl,
        publicKeys: {
          ...(prep.config.policy?.publicKeys ?? {}),
          ...publicKeys,
        },
        current: prep.policy.data,
        now: io.now,
        cacheDir: prep.config.policy?.cacheDir,
      });
      io.stderr.write(`${res.message}\n`);
      // Offline-first: a failed or rejected update warns and the check runs on the current data.
      if (res.outcome === 'disabled') return 2;
    }

    let report: RunReport;
    if (cmd === 'lint-payload') {
      const file = positionals[0];
      if (!file)
        throw new UsageError('lint-payload needs a JSON file or "-" for stdin');
      const text =
        file === '-' ? await readStdin(io.stdin ?? process.stdin) : undefined;
      try {
        report = await runPayloadLint({ ...common(cwd), file, text });
      } catch (e) {
        if (e instanceof SyntaxError)
          throw new UsageError(`${file}: invalid JSON (${e.message})`);
        throw e;
      }
    } else {
      const root = path.resolve(cwd, positionals[0] ?? '.');
      if (!fs.existsSync(root))
        throw new UsageError(`Project directory not found: ${root}`);
      const expoMode = v['expo-mode'] as string | undefined;
      if (expoMode && !['auto', 'cli', 'static'].includes(expoMode))
        throw new UsageError('--expo-mode must be auto, cli or static');
      const tsdk = v['target-sdk']
        ? parseInt(v['target-sdk'] as string, 10)
        : undefined;
      if (v['target-sdk'] && !Number.isFinite(tsdk))
        throw new UsageError('--target-sdk must be a number');
      const checkOpts = {
        ...common(root),
        allowExec: v.exec !== false,
        expoMode: expoMode as 'auto' | 'cli' | 'static' | undefined,
        expoConfigFile: v['expo-config'] as string | undefined,
        variant: v.variant as string | undefined,
        manifestPath: v.manifest as string | undefined,
        mergedManifestPath: v['merged-manifest'] as string | undefined,
        mergerReportPath: v['merger-report'] as string | undefined,
        useMerged: v.merged as boolean | undefined,
        targetSdk: tsdk,
      };
      let res = await runCheck(checkOpts);
      if (v.fix || (v['fix-rule'] as string[] | undefined)?.length) {
        const plan = applyFixes(res.report.findings, {
          root,
          unsafe: !!v['unsafe-fixes'],
          onlyRules: v['fix-rule'] as string[] | undefined,
          dryRun: !!v['dry-run'],
          manifestPath: checkOpts.manifestPath,
        });
        const skippedUnsafe =
          res.report.findings.length && !v['unsafe-fixes']
            ? res.report.findings.filter(
                (f) => f.fix && !f.fix.safe && !f.suppressed
              ).length -
              selectFixable(
                res.report.findings.filter((f) => f.fix && !f.fix.safe),
                {
                  unsafe: false,
                  onlyRules: v['fix-rule'] as string[] | undefined,
                }
              ).length
            : 0;
        const log = io.stderr;
        if (!plan.length) log.write('No automatic fixes available.\n');
        for (const p of plan) {
          const verb = p.manual
            ? style.yellow('manual')
            : v['dry-run']
              ? style.cyan('would fix')
              : style.green('fixed');
          log.write(
            `${verb}  ${p.ruleId}  ${p.file}: ${p.manual ?? p.description}\n`
          );
        }
        if (skippedUnsafe > 0)
          log.write(
            style.gray(
              `${skippedUnsafe} behaviour-changing fix(es) skipped; review them and use --unsafe-fixes or --fix-rule <id>.\n`
            )
          );
        if (!v['dry-run'] && plan.some((p) => p.applied))
          res = await runCheck(checkOpts);
      }
      report = res.report;
    }

    if (v['write-baseline']) {
      const file = path.resolve(cwd, v['write-baseline'] as string);
      const n = writeBaseline(file, report.findings);
      io.stderr.write(
        `Wrote ${n} finding(s) to ${path.relative(cwd, file) || file}\n`
      );
      for (const f of report.findings)
        f.suppressed = f.suppressed ?? 'baseline';
    }

    for (const w of report.warnings ?? [])
      io.stderr.write(style.yellow(`warning: ${w}`) + '\n');
    if (report.staleBaseline) {
      io.stderr.write(
        style.gray(
          `${report.staleBaseline} baseline entr${report.staleBaseline === 1 ? 'y no longer matches' : 'ies no longer match'} (fixed). Prune with --write-baseline ${displayPath(cwd, report.baselineFile ?? '')}.`
        ) + '\n'
      );
    }

    const format =
      (v.format as string | undefined) ??
      (v.sarif ? 'sarif' : v.json ? 'json' : 'text');
    if (!['text', 'json', 'sarif', 'github'].includes(format))
      throw new UsageError('--format must be text, json, sarif or github');
    const machine =
      format === 'text' ? undefined : (format as 'json' | 'sarif' | 'github');
    const rendered =
      machine === 'sarif'
        ? JSON.stringify(toSarif(report, gitPrefix(report.root)), null, 2) +
          '\n'
        : machine === 'json'
          ? JSON.stringify(toJsonReport(report), null, 2) + '\n'
          : machine === 'github'
            ? toGithub(report, gitPrefix(report.root))
            : renderText(report, {
                style,
                width,
                verbosity: v.quiet ? 'quiet' : v.verbose ? 'verbose' : 'normal',
              });
    if (v.output) {
      const file = path.resolve(cwd, v.output as string);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(
        file,
        machine
          ? rendered
          : renderText(report, {
              style: createStyle(false, true),
              width: 100,
              verbosity: 'normal',
            })
      );
      if (machine) {
        io.stdout.write(
          renderText(report, {
            style,
            width,
            verbosity: v.quiet ? 'quiet' : 'normal',
          })
        );
        io.stderr.write(
          `${machine.toUpperCase()} written to ${path.relative(cwd, file) || file}\n`
        );
      } else io.stdout.write(rendered);
    } else {
      io.stdout.write(rendered);
    }
    return exitCodeFor(report);
  } catch (e) {
    if (e instanceof UsageError || e instanceof ConfigError) {
      io.stderr.write(
        `${TOOL_NAME}: ${e.message}\nRun \`${TOOL_NAME} --help\` for usage.\n`
      );
      return 2;
    }
    io.stderr.write(
      `${TOOL_NAME}: internal error: ${(e as Error).stack ?? String(e)}\nPlease report it: https://github.com/farisbasha/react-native-push-doctor/issues\n`
    );
    return 3;
  }
}

function out(io: Io, s: string): number {
  io.stdout.write(s);
  return 0;
}

function readStdin(stream: NodeJS.ReadableStream): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data', (c: Buffer | string) =>
      chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c))
    );
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    stream.on('error', reject);
  });
}

/** Path from the git work tree root to the project root, for SARIF URIs in monorepos. */
/** Path relative to cwd when it is inside cwd, else absolute. */
function displayPath(cwd: string, file: string): string {
  const r = path.relative(cwd, file);
  return r && !r.startsWith('..') && !path.isAbsolute(r) ? r : file;
}

export function gitPrefix(root: string): string {
  let dir = root;
  for (;;) {
    if (fs.existsSync(path.join(dir, '.git'))) {
      const rel = path.relative(dir, root).split(path.sep).join('/');
      return rel ? rel + '/' : '';
    }
    const parent = path.dirname(dir);
    if (parent === dir) return '';
    dir = parent;
  }
}

export function allRuleMetas(): RuleMeta[] {
  const policy = bundledPolicy();
  return [
    ...materializeAll(projectRuleDefs, policy),
    ...materializeAll(payloadRuleDefs, policy),
  ].map((r) => r.meta);
}

function listRules(
  io: Io,
  json: boolean,
  st: ReturnType<typeof createStyle>
): number {
  const metas = allRuleMetas();
  if (json) return out(io, JSON.stringify(metas, null, 2) + '\n');
  let last = '';
  for (const m of metas) {
    if (m.category !== last) {
      io.stdout.write(`\n${st.bold(m.category)}\n`);
      last = m.category;
    }
    const prof = m.profileSeverity
      ? st.gray(
          ` (profiles: ${Object.entries(m.profileSeverity)
            .map(([p, s]) => `${p}=${s}`)
            .join(', ')})`
        )
      : '';
    io.stdout.write(
      `  ${m.id.padEnd(48)} ${m.defaultSeverity.padEnd(8)} ${m.title}${prof}\n`
    );
  }
  io.stdout.write(
    `\n${metas.length} rules. Details: ${TOOL_NAME} explain <rule-id>\n`
  );
  return 0;
}

function explain(
  io: Io,
  id: string,
  width: number,
  st: ReturnType<typeof createStyle>
): number {
  const m = allRuleMetas().find((x) => x.id === id);
  if (!m) {
    const close = suggestRuleIds(
      id,
      allRuleMetas().map((x) => x.id)
    );
    throw new UsageError(
      `Unknown rule "${id}".${close.length ? ` Did you mean: ${close.join(', ')}?` : ''}`
    );
  }
  const lines = [
    st.bold(m.id),
    m.title,
    '',
    `${st.gray('severity')}  ${m.defaultSeverity}${
      m.profileSeverity
        ? `  (by profile: ${Object.entries(m.profileSeverity)
            .map(([p, s]) => `${p}=${s}`)
            .join(', ')})`
        : ''
    }`,
    `${st.gray('platform')}  ${m.platform}    ${st.gray('category')}  ${m.category}    ${st.gray('scope')}  ${m.scope === 'payload' ? 'lint-payload' : 'check'}`,
    '',
    wrapText(m.description.replace(/`/g, ''), width, ''),
  ];
  if (m.fixHint)
    lines.push(
      '',
      `${st.green('Fix')}  ${wrapText(m.fixHint, width, '     ')}`
    );
  lines.push('', st.bold('Sources'));
  for (const s of m.sources) {
    lines.push(
      `  ${st.underline(s.url)}${s.retrieved ? st.gray(` (checked ${s.retrieved})`) : ''}`
    );
    if (s.quote)
      lines.push(
        `    ${st.gray(s.verbatim ? '"' : 'paraphrase: ')}${wrapText(s.quote, width, '    ')}${st.gray(s.verbatim ? '"' : '')}`
      );
  }
  lines.push(
    '',
    st.gray(
      `Disable: --rule ${m.id}=off, or "rules": { "${m.id}": "off" } in push-doctor.config.json`
    )
  );
  return out(io, lines.join('\n') + '\n');
}

function init(
  io: Io,
  cwd: string,
  dir: string | undefined,
  profiles: Profile[],
  force: boolean,
  js: boolean
): number {
  const root = path.resolve(cwd, dir ?? '.');
  const file = path.join(
    root,
    js ? 'push-doctor.config.js' : 'push-doctor.config.json'
  );
  if (fs.existsSync(file) && !force)
    throw new UsageError(
      `${path.relative(cwd, file)} already exists (use --force to overwrite)`
    );
  const config = {
    $schema:
      './node_modules/react-native-push-doctor/cli/schema/config.schema.json',
    profile: profiles.length ? profiles : ['chat'],
    failOn: 'high',
    rules: {},
  };
  const body = js
    ? `/** @type {import('react-native-push-doctor/cli/schema/config').PushDoctorConfig} */\nmodule.exports = ${JSON.stringify({ ...config, $schema: undefined }, null, 2)};\n`
    : JSON.stringify(config, null, 2) + '\n';
  fs.writeFileSync(file, body);
  io.stdout.write(
    `Created ${path.relative(cwd, file) || file}${profiles.length ? '' : ' (profile "chat": edit it to match your app)'}.\n` +
      `Next:\n  npx ${TOOL_NAME}                       # check the project\n  npx ${TOOL_NAME} --sarif -o push-doctor.sarif   # CI / GitHub code scanning\n`
  );
  return 0;
}

async function policyCmd(
  io: Io,
  cwd: string,
  pos: string[],
  v: Record<string, any>,
  publicKeys: Record<string, string>
): Promise<number> {
  const sub = pos[0] ?? 'show';
  if (sub === 'show') {
    const prep = prepare({
      root: cwd,
      publicKeys,
      configFile: v['no-config'] ? false : v.config,
      policyFile: v['policy-file']
        ? path.resolve(cwd, v['policy-file'])
        : undefined,
    });
    const d = prep.policy.data;
    const keys = Object.keys(
      trustedKeys({ ...(prep.config.policy?.publicKeys ?? {}), ...publicKeys })
    );
    return out(
      io,
      `policy ${d.version} (${d.date}) from ${prep.policy.origin}\n` +
        `Play target SDK: ${d.playTargetSdk
          .filter((r) => r.appliesTo === 'new-apps-and-updates')
          .map((r) => `API ${r.minTargetSdk} from ${r.effectiveDate}`)
          .join('; ')}\n` +
        `${Object.keys(d.sources).length} sources, ${d.deprecatedLibraries.length} library statuses\n` +
        `signed updates: ${keys.length ? `enabled (keys: ${keys.join(', ')})` : 'disabled (no trusted public key)'}\nupdate URL: ${prep.config.policy?.updateUrl ?? DEFAULT_POLICY_URL}\n`
    );
  }
  if (sub === 'update') {
    const prep = prepare({
      root: cwd,
      publicKeys,
      configFile: v['no-config'] ? false : v.config,
    });
    const res = await updatePolicy({
      url: v['policy-url'] ?? prep.config.policy?.updateUrl,
      publicKeys: { ...(prep.config.policy?.publicKeys ?? {}), ...publicKeys },
      current: prep.policy.data,
      cacheDir: prep.config.policy?.cacheDir,
      now: io.now,
    });
    io.stdout.write(res.message + '\n');
    return res.outcome === 'disabled'
      ? 2
      : res.outcome === 'updated' || res.outcome === 'up-to-date'
        ? 0
        : 1;
  }
  if (sub === 'keygen') {
    if (!v.out)
      throw new UsageError(
        'policy keygen needs --out <dir> (keep it OUTSIDE the repository)'
      );
    const dir = path.resolve(cwd, v.out);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const kp = generateKeyPair();
    const keyFile = path.join(dir, 'push-doctor-policy-ed25519.pem');
    if (fs.existsSync(keyFile))
      throw new UsageError(
        `${keyFile} exists; refusing to overwrite a private key`
      );
    fs.writeFileSync(keyFile, kp.privateKeyPem, { mode: 0o600 });
    return out(
      io,
      `Private key: ${keyFile} (mode 600, never commit it)\nPublic key (base64, put in cli/src/policy/publicKeys.json as { "<keyId>": "..." }):\n${kp.publicKeyRaw}\n`
    );
  }
  if (sub === 'sign') {
    const input = pos[1];
    if (!input || !v.key || !v['key-id'])
      throw new UsageError(
        'policy sign --key <private.pem> --key-id <id> <policy.json> [-o out.json]'
      );
    const doc = JSON.parse(fs.readFileSync(path.resolve(cwd, input), 'utf8'));
    const signed = signPolicyDocument(
      doc,
      fs.readFileSync(path.resolve(cwd, v.key), 'utf8'),
      v['key-id']
    );
    const text = JSON.stringify(signed, null, 2) + '\n';
    if (v.output) fs.writeFileSync(path.resolve(cwd, v.output), text);
    else io.stdout.write(text);
    return 0;
  }
  throw new UsageError(
    `Unknown policy subcommand "${sub}" (show, update, keygen, sign)`
  );
}
