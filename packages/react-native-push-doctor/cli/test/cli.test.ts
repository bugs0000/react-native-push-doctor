/** End-to-end tests through main(): fixtures, output formats, schemas, baseline, fix, plugins, exit codes. */
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';
import { main } from '../src/main';
import {
  bare,
  check,
  cleanupTmp,
  FIXTURES,
  makeProject,
  materialize,
  NOW,
} from './helpers';

afterAll(cleanupTmp);

async function run(
  argv: string[],
  opts: { cwd?: string; stdin?: string } = {}
) {
  let stdout = '';
  let stderr = '';
  const code = await main(argv, {
    stdout: { write: (s: string) => (stdout += s), isTTY: false, columns: 100 },
    stderr: { write: (s: string) => (stderr += s) },
    stdin: opts.stdin != null ? Readable.from([opts.stdin]) : undefined,
    cwd: opts.cwd,
    env: { NO_COLOR: '1' },
    now: NOW,
  });
  return { code, stdout, stderr };
}

// Load the ajv that ajv-formats was built against: monorepo roots often hoist ajv@6 (eslint).

const addFormats = require('ajv-formats').default;

const Ajv = require(
  require.resolve('ajv', {
    paths: [path.dirname(require.resolve('ajv-formats'))],
  })
).default;
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validateSarif = ajv.compile(
  JSON.parse(
    fs.readFileSync(
      path.join(__dirname, 'schema/sarif-schema-2.1.0.json'),
      'utf8'
    )
  )
);
const validateReport = ajv.compile(
  JSON.parse(
    fs.readFileSync(
      path.join(__dirname, '../schema/report.schema.json'),
      'utf8'
    )
  )
);
const validateConfig = ajv.compile(
  JSON.parse(
    fs.readFileSync(
      path.join(__dirname, '../schema/config.schema.json'),
      'utf8'
    )
  )
);

describe('bare RN + notify-kit, merged manifest + merger report', () => {
  let root: string;
  beforeAll(() => {
    root = materialize('bare-notifykit');
  });

  test('text output (snapshot) and exit code 1', async () => {
    const r = await run([
      root,
      '--profile',
      'chat',
      '--no-config',
      '--no-color',
      '--ascii',
    ]);
    expect(r.code).toBe(1);
    expect(r.stdout).toMatchSnapshot();
    expect(r.stdout).toContain('added by  react-native-notify-kit');
  });

  test('which library added each permission (merger report)', async () => {
    const { report, project } = await check(root, { profiles: ['chat'] });
    expect(project.android.effective.source).toBe('merged');
    expect(project.android.targetSdk).toMatchObject({
      value: 35,
      confidence: 'high',
    });
    const exact = project.android.effective.permissions.get(
      'android.permission.SCHEDULE_EXACT_ALARM'
    )!;
    expect(exact.attribution).toEqual([
      expect.objectContaining({
        library: 'react-native-notify-kit',
        via: 'merger-report',
        file: expect.stringMatching(/^node_modules\/react-native-notify-kit\//),
      }),
    ]);
    // Gradle-cache paths are dropped (no home dirs in reports).
    const c2dm = project.android.effective.permissions.get(
      'com.google.android.c2dm.permission.RECEIVE'
    )!;
    expect(c2dm.attribution).toEqual([
      {
        library: 'com.google.firebase:firebase-messaging',
        file: undefined,
        line: undefined,
        via: 'merger-report',
      },
    ]);
    const ids = report.findings.map((f) => f.ruleId);
    expect(ids).toEqual(
      expect.arrayContaining([
        'policy.target-sdk-minimum',
        'policy.full-screen-intent',
        'policy.schedule-exact-alarm',
        'manifest.fgs-type-missing',
        'config.deprecated-library',
        'plist.remote-notification-mode-missing',
      ])
    );
    // FirebaseMessagingService from the Firebase SDK itself is not a "second" receiver.
    expect(ids).not.toContain('manifest.fcm-multiple-messaging-services');
  });

  test('JSON output matches the frozen-contract item shape + report schema (snapshot)', async () => {
    const r = await run([root, '--profile', 'chat', '--no-config', '--json']);
    const json = JSON.parse(r.stdout);
    expect(validateReport(json)).toBe(true);
    expect(validateReport.errors ?? null).toBeNull();
    expect(
      json.items.every((i: any) =>
        /^(policy|manifest|plist|config|payload)\./.test(i.id)
      )
    ).toBe(true);
    expect(json.score).toBeLessThan(100);
    expect(json).toMatchSnapshot();
  });

  test('SARIF 2.1.0 validates against the official schema (snapshot)', async () => {
    const r = await run([root, '--profile', 'chat', '--no-config', '--sarif']);
    expect(r.code).toBe(1);
    const sarif = JSON.parse(r.stdout);
    const ok = validateSarif(sarif);
    if (!ok) throw new Error(JSON.stringify(validateSarif.errors, null, 2));
    const res = sarif.runs[0].results.find(
      (x: any) => x.ruleId === 'policy.schedule-exact-alarm'
    );
    expect(res.locations[0].physicalLocation.artifactLocation).toEqual({
      uri: 'android/app/src/main/AndroidManifest.xml',
      uriBaseId: '%SRCROOT%',
    });
    expect(res.relatedLocations[0].message.text).toBe(
      'added by react-native-notify-kit'
    );
    expect(sarif).toMatchSnapshot();
  });

  test('--output writes the machine report and still prints text', async () => {
    const out = path.join(root, 'out', 'r.sarif');
    const r = await run([root, '--sarif', '-o', out, '--no-config', '--quiet']);
    expect(validateSarif(JSON.parse(fs.readFileSync(out, 'utf8')))).toBe(true);
    expect(r.stderr).toContain('SARIF written to');
    expect(r.stdout).toContain('policy.target-sdk-minimum');
  });

  test('baseline: accept today, fail only on new findings', async () => {
    const bl = path.join(root, 'push-doctor-baseline.json');
    const w = await run([
      root,
      '--profile',
      'chat',
      '--no-config',
      '--write-baseline',
      bl,
    ]);
    expect(w.code).toBe(0);
    const again = await run([
      root,
      '--profile',
      'chat',
      '--no-config',
      '--baseline',
      bl,
      '--json',
    ]);
    expect(again.code).toBe(0);
    expect(JSON.parse(again.stdout).summary.suppressed).toBeGreaterThan(0);
    // A new problem appears: only it fails.
    const mf = path.join(root, 'android/app/src/main/AndroidManifest.xml');
    const orig = fs.readFileSync(mf, 'utf8');
    fs.writeFileSync(
      mf,
      orig.replace(
        '<application',
        '<uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" />\n    <application'
      )
    );
    const withNew = await run([
      root,
      '--profile',
      'chat',
      '--no-config',
      '--baseline',
      bl,
      '--json',
      '--no-merged',
    ]);
    const failing = JSON.parse(withNew.stdout).items.filter(
      (i: any) => !i.suppressed && ['critical', 'high'].includes(i.severity)
    );
    expect(failing.map((i: any) => i.id)).toEqual([
      'policy.query-all-packages',
    ]);
    fs.writeFileSync(mf, orig);
  });

  test('--fix --unsafe-fixes adds tools:node="remove" and the re-check honours it before a rebuild', async () => {
    const copy = materialize('bare-notifykit');
    const dry = await run([
      copy,
      '--profile',
      'chat',
      '--no-config',
      '--fix',
      '--unsafe-fixes',
      '--dry-run',
    ]);
    expect(dry.stderr).toContain('would fix');
    const mf = path.join(copy, 'android/app/src/main/AndroidManifest.xml');
    expect(fs.readFileSync(mf, 'utf8')).not.toContain('tools:node');
    const r = await run([
      copy,
      '--profile',
      'chat',
      '--no-config',
      '--fix',
      '--unsafe-fixes',
      '--json',
    ]);
    const xml = fs.readFileSync(mf, 'utf8');
    expect(xml).toContain('xmlns:tools="http://schemas.android.com/tools"');
    expect(xml).toContain(
      '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />'
    );
    expect(xml).toContain(
      '<uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" tools:node="remove" />'
    );
    expect(xml.match(/USE_FULL_SCREEN_INTENT/g)!.length).toBe(1); // replaced in place, not duplicated
    const ids = JSON.parse(r.stdout).items.map((i: any) => i.id);
    expect(ids).not.toContain('policy.schedule-exact-alarm');
    expect(ids).not.toContain('policy.full-screen-intent');
  });
});

describe('Expo managed (CNG)', () => {
  test('attribution from library manifests + app config, Expo blockedPermissions honoured', async () => {
    const root = materialize('expo-managed');
    const { report, project } = await check(root, { profiles: ['reminders'] });
    expect(project.kind).toBe('expo-managed');
    expect(project.android.targetSdk).toMatchObject({
      value: 35,
      source: 'app.json (expo-build-properties)',
    });
    const f = (id: string) => report.findings.find((x) => x.ruleId === id);
    expect(f('policy.use-exact-alarm')).toMatchObject({
      severity: 'high',
      attribution: [
        expect.objectContaining({
          library: 'app config (android.permissions)',
        }),
      ],
    });
    expect(f('policy.ignore-battery-optimizations')?.fix?.kind).toBe(
      'expo-block-permission'
    );
    expect(
      f('manifest.fcm-multiple-messaging-services')
        ?.attribution?.map((a) => a.library)
        .sort()
    ).toEqual(['@react-native-firebase/messaging', 'expo-notifications']);
    expect(f('policy.schedule-exact-alarm')).toBeUndefined();
    expect(f('manifest.fcm-default-icon-missing')).toBeUndefined(); // icon set through the expo-notifications plugin
    expect(f('config.google-services-json-missing')).toBeUndefined();
    expect(f('plist.remote-notification-mode-missing')).toBeUndefined();
  });

  test('--fix-rule edits app.json blockedPermissions', async () => {
    const root = materialize('expo-managed');
    await run([
      root,
      '--profile',
      'reminders',
      '--no-config',
      '--fix-rule',
      'policy.ignore-battery-optimizations',
    ]);
    const app = JSON.parse(
      fs.readFileSync(path.join(root, 'app.json'), 'utf8')
    );
    expect(app.expo.android.blockedPermissions).toEqual([
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    ]);
    const { report } = await check(root, { profiles: ['reminders'] });
    expect(report.findings.map((x) => x.ruleId)).not.toContain(
      'policy.ignore-battery-optimizations'
    );
  });
});

describe('Expo dynamic config', () => {
  test('evaluated through the local Expo CLI (introspect) including plugin-built manifest', async () => {
    const root = materialize('expo-introspect');
    const { report, project } = await check(root, {
      allowExec: true,
      profiles: ['chat'],
    });
    expect(project.expo?.source).toBe('cli-introspect');
    const fsi = report.findings.find(
      (x) => x.ruleId === 'policy.full-screen-intent'
    )!;
    expect(fsi.attribution?.[0]?.library).toBe(
      'app config (Expo config plugins)'
    );
    expect(report.findings.map((x) => x.ruleId)).not.toContain(
      'manifest.fcm-default-icon-missing'
    );
    expect(project.android.targetSdk).toMatchObject({
      value: 36,
      source: 'Expo SDK 54 default',
      confidence: 'medium',
    });
  });
  test('--no-exec falls back and says so', async () => {
    const root = materialize('expo-introspect');
    const { report } = await check(root, { allowExec: false });
    expect(
      report.findings.find((x) => x.ruleId === 'config.expo-config-unevaluated')
        ?.message
    ).toContain('--no-exec');
  });
});

test('clean calling app: exit 0, nothing above low', async () => {
  const root = materialize('clean-calling');
  const r = await run([root, '--profile', 'calling', '--no-config', '--json']);
  const json = JSON.parse(r.stdout);
  expect(r.code).toBe(0);
  expect(
    json.items.filter((i: any) =>
      ['critical', 'high', 'medium'].includes(i.severity)
    )
  ).toEqual([]);
  expect(json.items.map((i: any) => i.id).sort()).toEqual([
    'policy.fgs-declaration',
    'policy.full-screen-intent',
  ]);
});

describe('--fix (safe) on a minimal project', () => {
  test('adds POST_NOTIFICATIONS', async () => {
    const root = makeProject(bare([]));
    const r = await run([root, '--no-config', '--fix']);
    expect(r.stderr).toContain('fixed  manifest.post-notifications-missing');
    expect(
      fs.readFileSync(
        path.join(root, 'android/app/src/main/AndroidManifest.xml'),
        'utf8'
      )
    ).toContain(
      '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />'
    );
    expect(r.code).toBe(0);
  });
  test('unsafe fixes are skipped without --unsafe-fixes', async () => {
    const root = makeProject(
      bare(['POST_NOTIFICATIONS', 'QUERY_ALL_PACKAGES'])
    );
    const r = await run([root, '--no-config', '--fix']);
    expect(r.stderr).toContain('behaviour-changing fix(es) skipped');
    expect(
      fs.readFileSync(
        path.join(root, 'android/app/src/main/AndroidManifest.xml'),
        'utf8'
      )
    ).not.toContain('tools:node');
  });
});

describe('lint-payload', () => {
  test('bad FCM v1 payload (snapshot) exits 1', async () => {
    const r = await run(
      [
        'lint-payload',
        path.join(FIXTURES, 'payloads/fcm-v1-bad.json'),
        '--no-color',
      ],
      { cwd: FIXTURES }
    );
    expect(r.code).toBe(1);
    expect(r.stdout).toMatchSnapshot();
  });
  test('good FCM v1 payload exits 0', async () => {
    const r = await run(
      ['lint-payload', 'payloads/fcm-v1-good.json', '--json'],
      { cwd: FIXTURES }
    );
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).items).toEqual([]);
  });
  test('APNs and legacy payloads, SARIF valid', async () => {
    for (const f of ['apns-bad.json', 'legacy.json']) {
      const r = await run(['lint-payload', `payloads/${f}`, '--sarif'], {
        cwd: FIXTURES,
      });
      expect(r.code).toBe(1);
      expect(validateSarif(JSON.parse(r.stdout))).toBe(true);
    }
  });
  test('stdin', async () => {
    const r = await run(['lint-payload', '-', '--json'], {
      stdin: JSON.stringify({ aps: { 'content-available': true } }),
    });
    expect(JSON.parse(r.stdout).items.map((i: any) => i.id)).toEqual([
      'payload.apns.content-available-value',
    ]);
  });
  test('invalid JSON is a usage error (exit 2)', async () => {
    const r = await run(['lint-payload', '-'], { stdin: '{nope' });
    expect(r.code).toBe(2);
  });
});

describe('commands and exit codes', () => {
  test('explain prints sources with quotes', async () => {
    const r = await run(['explain', 'policy.full-screen-intent']);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain(
      'https://developer.android.com/about/versions/14/behavior-changes-14'
    );
    expect(r.stdout).toContain(
      'limited to those that provide calling and alarms only'
    );
  });
  test('explain unknown rule suggests close ids', async () => {
    const r = await run(['explain', 'full-screen-intent']);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('policy.full-screen-intent');
  });
  test('list-rules --json', async () => {
    const r = await run(['list-rules', '--json']);
    const rules = JSON.parse(r.stdout);
    expect(rules.length).toBeGreaterThanOrEqual(50);
    for (const m of rules) {
      expect(m.docsUrl).toMatch(
        /^https:\/\/(developer\.android\.com|support\.google\.com|developer\.apple\.com|firebase\.google\.com|docs\.expo\.dev|docs\.github\.com|web\.archive\.org)\//
      );
    }
  });
  test('usage errors exit 2', async () => {
    expect((await run(['--nope'])).code).toBe(2);
    expect((await run(['--profile', 'gaming'])).code).toBe(2);
    expect((await run(['--fail-on', 'huge'])).code).toBe(2);
    expect((await run(['/definitely/not/here'])).code).toBe(2);
  });
  test('--help and --version', async () => {
    expect((await run(['--help'])).stdout).toContain('lint-payload');
    expect((await run(['--version'])).stdout).toBe('0.0.0-test\n');
  });
  test('--fail-on and --strict', async () => {
    const root = makeProject(
      bare(['POST_NOTIFICATIONS', 'SCHEDULE_EXACT_ALARM'])
    ); // medium finding
    expect((await run([root, '--no-config'])).code).toBe(0);
    expect((await run([root, '--no-config', '--fail-on', 'medium'])).code).toBe(
      1
    );
    expect((await run([root, '--no-config', '--strict'])).code).toBe(1);
    expect(
      (
        await run([
          root,
          '--no-config',
          '--rule',
          'policy.schedule-exact-alarm=off',
          '--strict',
        ])
      ).code
    ).toBe(0);
  });
  test('init writes a schema-valid config once', async () => {
    const root = makeProject({ 'package.json': '{}' });
    expect(
      (await run(['init', '--profile', 'calling'], { cwd: root })).code
    ).toBe(0);
    const cfg = JSON.parse(
      fs.readFileSync(path.join(root, 'push-doctor.config.json'), 'utf8')
    );
    expect(cfg.profile).toEqual(['calling']);
    expect(validateConfig(cfg)).toBe(true);
    expect((await run(['init'], { cwd: root })).code).toBe(2);
  });
});

describe('config + plugins', () => {
  test('config file sets profile, rule overrides and loads a third-party rule plugin', async () => {
    const root = makeProject({
      ...bare(['POST_NOTIFICATIONS', 'USE_FULL_SCREEN_INTENT']),
      'push-doctor.config.json': JSON.stringify({
        profile: 'calling',
        rules: { 'policy.fgs-declaration': 'off' },
        plugins: ['./rules/no-wake-lock.js'],
      }),
      'rules/no-wake-lock.js': `module.exports = { name: 'acme', rules: [{ id: 'acme.no-app-name', title: 'App must be called Acme', defaultSeverity: 'high', docsUrl: 'https://example.com/acme', check: (ctx) => ctx.project.pkg.name === 'acme' ? [] : [{ ruleId: 'acme.no-app-name', severity: 'high', confidence: 'high', message: 'not acme' }] }] };`,
    });
    const r = await run([root, '--json']);
    const json = JSON.parse(r.stdout);
    expect(json.profiles).toEqual(['calling']);
    const ids = json.items.map((i: any) => i.id);
    expect(ids).toContain('acme.no-app-name');
    expect(
      json.items.find((i: any) => i.id === 'policy.full-screen-intent').severity
    ).toBe('low');
    expect(validateReport(json)).toBe(true);
  });
  test('profileWeights shift severities like the runtime custom profile', async () => {
    const root = makeProject({
      ...bare(['POST_NOTIFICATIONS', 'SCHEDULE_EXACT_ALARM']),
      'push-doctor.config.json': JSON.stringify({
        profileWeights: { 'policy.*': 2 },
      }),
    });
    const json = JSON.parse((await run([root, '--json'])).stdout);
    const item = json.items.find(
      (i: any) => i.id === 'policy.schedule-exact-alarm'
    );
    expect(item).toMatchObject({
      severity: 'critical',
      baseSeverity: 'medium',
    });
  });
  test('invalid config is exit 2 with a clear message', async () => {
    const root = makeProject({
      ...bare([]),
      'push-doctor.config.json': JSON.stringify({ profile: 'games' }),
    });
    const r = await run([root]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('unknown profile "games"');
  });
});

describe('react-native doctor healthChecks', () => {
  test('exposes categories and reports policy problems', async () => {
    const root = materialize('bare-notifykit');

    const { healthChecks } = require('../src/healthcheck');
    expect(healthChecks[0].label).toContain('Push notifications');
    const policy = healthChecks[0].healthchecks.find(
      (h: any) => h.label === 'Google Play policy'
    );
    expect(policy.isRequired).toBe(true);
    const d = await policy.getDiagnostics({}, { root });
    expect(typeof d.needsToBeFixed).toBe('string');
    expect(d.needsToBeFixed).toContain('policy.target-sdk-minimum');
    const ios = healthChecks[0].healthchecks.find(
      (h: any) => h.label === 'iOS push setup'
    );
    expect((await ios.getDiagnostics({}, { root })).needsToBeFixed).toContain(
      'plist.remote-notification-mode-missing'
    );
  });
});

describe('signed policy updates (local server, ephemeral key)', () => {
  const http = require('http') as typeof import('http');

  const {
    generateKeyPair,
    signPolicyDocument,
  } = require('../src/policy/update');

  const { bundledPolicy } = require('../src/policy/policy');
  let server: import('http').Server;
  let base = '';
  const bodies: Record<string, string> = {};
  const kp = generateKeyPair();
  beforeAll(async () => {
    const next = {
      ...bundledPolicy(),
      version: '2099.01.01',
      date: '2099-01-01',
    };
    const signed = signPolicyDocument(next, kp.privateKeyPem, 'test-1');
    bodies['/good.json'] = JSON.stringify(signed);
    bodies['/tampered.json'] = JSON.stringify({
      ...signed,
      version: '2099.02.02',
    });
    bodies['/unsigned.json'] = JSON.stringify(next);
    bodies['/old.json'] = JSON.stringify(
      signPolicyDocument(
        { ...bundledPolicy(), version: '2000.01.01' },
        kp.privateKeyPem,
        'test-1'
      )
    );
    server = http.createServer((req, res) => {
      const b = bodies[req.url ?? ''];
      res.writeHead(b ? 200 : 404, { 'content-type': 'application/json' });
      res.end(b ?? 'nope');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as import('net').AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const project = () => {
    const root = makeProject({ 'package.json': '{}' });
    fs.writeFileSync(
      path.join(root, 'push-doctor.config.json'),
      JSON.stringify({
        policy: {
          cacheDir: path.join(root, 'cache'),
          publicKeys: { 'test-1': kp.publicKeyRaw },
        },
      })
    );
    return root;
  };

  // The bundled release key (pd-policy-2026-12) is always trusted, so updates are never
  // "disabled"; a document signed by any other key is rejected (the "disabled" path is
  // covered in regressions.test.ts with an empty bundled key set).
  test('a document signed by an untrusted key is rejected (exit 1), data kept', async () => {
    const root = makeProject({ 'package.json': '{}' });
    const r = await run(
      ['policy', 'update', '--policy-url', `${base}/good.json`],
      { cwd: root }
    );
    expect(r.code).toBe(1);
    expect(r.stdout).toContain('Unknown signing key "test-1"');
    expect(r.stdout).toContain('kept policy');
  });
  test('verified update is cached and used, cache re-verified on load', async () => {
    const root = project();
    const r = await run(
      ['policy', 'update', '--policy-url', `${base}/good.json`],
      { cwd: root }
    );
    expect(r.stdout).toContain('Policy updated to 2099.01.01');
    expect(r.code).toBe(0);
    expect((await run(['policy', 'show'], { cwd: root })).stdout).toMatch(
      /^policy 2099\.01\.01 .* from .*cache/
    );
    // Someone edits the cached file: it is ignored, bundled data is used.
    const cached = path.join(root, 'cache', 'policy.json');
    fs.writeFileSync(
      cached,
      fs.readFileSync(cached, 'utf8').replace('"2099.01.01"', '"2099.09.09"')
    );
    expect((await run(['policy', 'show'], { cwd: root })).stdout).toMatch(
      /from bundled/
    );
    // Without the trusted key the cache is never used.
    expect(
      (await run(['policy', 'show', '--no-config'], { cwd: root })).stdout
    ).toMatch(/from bundled/);
  });
  test('tampered, unsigned, older and unreachable documents are rejected (exit 1), data kept', async () => {
    const root = project();
    const t = await run(
      ['policy', 'update', '--policy-url', `${base}/tampered.json`],
      { cwd: root }
    );
    expect([t.code, t.stdout]).toEqual([
      1,
      expect.stringContaining('signature is invalid'),
    ]);
    const u = await run(
      ['policy', 'update', '--policy-url', `${base}/unsigned.json`],
      { cwd: root }
    );
    expect([u.code, u.stdout]).toEqual([
      1,
      expect.stringContaining('not signed'),
    ]);
    const o = await run(
      ['policy', 'update', '--policy-url', `${base}/old.json`],
      { cwd: root }
    );
    expect([o.code, o.stdout]).toEqual([
      0,
      expect.stringContaining('is current'),
    ]);
    const n = await run(
      ['policy', 'update', '--policy-url', `${base}/missing.json`],
      { cwd: root }
    );
    expect(n.code).toBe(1);
    expect(n.stdout).toContain('kept policy');
    expect(fs.existsSync(path.join(root, 'cache', 'policy.json'))).toBe(false);
  });
  test('check --update-policy warns on failure and still runs offline', async () => {
    const root = project();
    fs.mkdirSync(path.join(root, 'android/app/src/main'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'android/app/src/main/AndroidManifest.xml'),
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application/></manifest>'
    );
    const r = await run([
      root,
      '--update-policy',
      '--policy-url',
      `${base}/tampered.json`,
      '--json',
    ]);
    expect(r.stderr).toContain('rejected');
    expect(JSON.parse(r.stdout).policy.version).toBe(bundledPolicy().version);
    const ok = await run([
      root,
      '--update-policy',
      '--policy-url',
      `${base}/good.json`,
      '--json',
    ]);
    expect(JSON.parse(ok.stdout).policy).toMatchObject({
      version: '2099.01.01',
      origin: 'cache',
    });
  });
});

describe('CI ergonomics (ideas from eslint / knip / semgrep / danger)', () => {
  test('--format github prints workflow-command annotations relative to the repo root', async () => {
    const root = makeProject(
      bare(['POST_NOTIFICATIONS', 'QUERY_ALL_PACKAGES', 'SCHEDULE_EXACT_ALARM'])
    );
    fs.mkdirSync(path.join(root, '.git'));
    const r = await run([root, '--no-config', '-f', 'github']);
    expect(r.code).toBe(1);
    const lines = r.stdout.trim().split('\n');
    expect(lines[0]).toMatch(
      /^::error file=android\/app\/src\/main\/AndroidManifest\.xml,line=\d+,title=policy\.query-all-packages \(high\)::/
    );
    expect(
      lines.some(
        (l) =>
          l.startsWith('::warning ') &&
          l.includes('policy.schedule-exact-alarm')
      )
    ).toBe(true);
    expect(lines.every((l) => !l.includes('\n'))).toBe(true);
    expect((await run([root, '--no-config', '-f', 'xml'])).code).toBe(2);
  });
  test('unknown rule ids in config / --only are reported with suggestions (JSON warnings + SARIF notifications)', async () => {
    const root = makeProject({
      ...bare(['POST_NOTIFICATIONS']),
      'push-doctor.config.json': JSON.stringify({
        rules: { 'full-screen-intent': 'off' },
      }),
    });
    const r = await run([root, '--json']);
    expect(r.stderr).toContain(
      'warning: rules: unknown rule id "full-screen-intent" (did you mean policy.full-screen-intent?)'
    );
    const json = JSON.parse(r.stdout);
    expect(json.warnings).toHaveLength(1);
    expect(validateReport(json)).toBe(true);
    const s = JSON.parse(
      (await run([root, '--sarif', '--only', 'policy.query-all-package']))
        .stdout
    );
    expect(validateSarif(s)).toBe(true);
    expect(
      s.runs[0].invocations[0].toolConfigurationNotifications
        .map((n: any) => n.message.text)
        .join('\n')
    ).toContain('policy.query-all-packages');
  });
  test('stale baseline entries are counted so the baseline can be pruned', async () => {
    const root = makeProject(
      bare(['POST_NOTIFICATIONS', 'QUERY_ALL_PACKAGES'])
    );
    const bl = path.join(root, 'bl.json');
    await run([root, '--no-config', '--write-baseline', bl]);
    const mf = path.join(root, 'android/app/src/main/AndroidManifest.xml');
    fs.writeFileSync(
      mf,
      fs.readFileSync(mf, 'utf8').replace(/.*QUERY_ALL_PACKAGES.*\n/, '')
    );
    const r = await run([root, '--no-config', '--baseline', bl, '--json']);
    expect(JSON.parse(r.stdout).summary.staleBaseline).toBe(1);
    expect(r.stderr).toContain('1 baseline entry no longer matches');
  });
  test('a broken baseline file is a config error (exit 2), not a crash', async () => {
    const root = makeProject({
      ...bare(['POST_NOTIFICATIONS']),
      'bl.json': '{"nope":1}',
    });
    const r = await run([
      root,
      '--no-config',
      '--baseline',
      path.join(root, 'bl.json'),
    ]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('is not a push-doctor baseline');
  });
});

test('plugin contract is enforced (reserved namespaces, ids, severities, load errors -> exit 2)', async () => {
  const cases: [string, string][] = [
    [
      "module.exports = { name: 'x', rules: [{ id: 'policy.mine', check: () => [] }] };",
      'reserved for built-in rules',
    ],
    [
      "module.exports = { name: 'x', rules: [{ id: 'NoDots', check: () => [] }] };",
      'must be dotted lowercase',
    ],
    [
      "module.exports = { name: 'x', rules: [{ id: 'x.a', docsUrl: 'https://x.dev', defaultSeverity: 'fatal', check: () => [] }] };",
      'invalid defaultSeverity',
    ],
    [
      "module.exports = { name: 'x', rules: [{ id: 'x.a', docsUrl: 'http://x', check: () => [] }] };",
      'https URL',
    ],
    [
      "module.exports = { name: 'x', rules: [{ id: 'x.a', check: () => [] }] };",
      'needs a docsUrl',
    ],
    ['throw new Error("boom")', 'could not be loaded: boom'],
  ];
  for (const [src, msg] of cases) {
    const root = makeProject({
      ...bare(['POST_NOTIFICATIONS']),
      'p.js': src,
      'push-doctor.config.json': JSON.stringify({ plugins: ['./p.js'] }),
    });
    const r = await run([root]);
    expect([r.code, r.stderr]).toEqual([2, expect.stringContaining(msg)]);
  }
});

describe('real-world Expo app without node_modules (found running against a production app)', () => {
  const app = () =>
    makeProject({
      'package.json': JSON.stringify({
        dependencies: {
          'expo': '~56.0.12',
          'expo-notifications': '~56.0.26',
          'react-native': '0.85.3',
        },
      }),
      'app.json': JSON.stringify({
        expo: {
          name: 'x',
          android: { package: 'com.x' },
          ios: { bundleIdentifier: 'com.x' },
        },
      }),
      'app.config.ts':
        'export default ({ config }) => ({ ...config, android: { ...config.android, googleServicesFile: process.env.GSF } });\n',
    });
  test('Expo SDK default targetSdk; a newer SDK than the policy table gets a lower bound', async () => {
    const { project } = await check(app());
    expect(project.android.targetSdk).toEqual({
      value: 36,
      confidence: 'medium',
      source: 'Expo SDK 56 default',
    });
    const newer = app();
    fs.writeFileSync(
      path.join(newer, 'package.json'),
      JSON.stringify({
        dependencies: { 'expo': '~61.0.0', 'expo-notifications': '~61.0.0' },
      })
    );
    expect((await check(newer)).project.android.targetSdk).toMatchObject({
      value: 36,
      confidence: 'low',
      lowerBound: true,
      source: 'Expo SDK 61: at least the SDK 58 default',
    });
    expect(project.missingDeps.sort()).toEqual([
      'expo',
      'expo-notifications',
      'react-native',
    ]);
  });
  test('absence in an unevaluated app.config.ts is low-confidence advice, not medium/high', async () => {
    const { report } = await check(app(), { profiles: ['delivery-orders'] });
    const gs = report.findings.find(
      (f) => f.ruleId === 'config.google-services-json-missing'
    )!;
    expect(gs).toMatchObject({ severity: 'low', confidence: 'low' });
    expect(gs.message).toContain(
      'app.config.ts was not evaluated and may set this'
    );
    expect(
      report.findings.filter((f) =>
        ['critical', 'high', 'medium'].includes(f.severity)
      )
    ).toEqual([]);
  });
  test('expo-notifications declares POST_NOTIFICATIONS itself: no finding when it is listed but not installed', async () => {
    const { report } = await check(app());
    expect(report.findings.map((f) => f.ruleId)).not.toContain(
      'manifest.post-notifications-missing'
    );
  });
  test('a lower-bound targetSdk below the Play minimum is only low severity', async () => {
    const root = makeProject(
      bare(['POST_NOTIFICATIONS'], {
        deps: {
          'react-native': '0.78.0',
          '@react-native-firebase/messaging': '22.0.0',
        },
        gradle: false,
      })
    );
    const { report, project } = await check(root);
    expect(project.android.targetSdk).toMatchObject({
      value: 34,
      lowerBound: true,
    });
    expect(
      report.findings.find((f) => f.ruleId === 'policy.target-sdk-minimum')
    ).toMatchObject({ severity: 'low', confidence: 'low' });
  });
});

test('--profile accepts comma-separated and repeated values; least severe wins', async () => {
  const root = makeProject(
    bare(['POST_NOTIFICATIONS', 'USE_FULL_SCREEN_INTENT'])
  );
  const a = JSON.parse(
    (await run([root, '--no-config', '--json', '-p', 'chat,calling'])).stdout
  );
  const b = JSON.parse(
    (await run([root, '--no-config', '--json', '-p', 'chat', '-p', 'calling']))
      .stdout
  );
  expect(a.profiles).toEqual(['chat', 'calling']);
  expect(
    a.items.find((i: any) => i.id === 'policy.full-screen-intent').severity
  ).toBe(
    b.items.find((i: any) => i.id === 'policy.full-screen-intent').severity
  );
  expect(
    a.items.find((i: any) => i.id === 'policy.full-screen-intent').severity
  ).toBe('low');
});

describe('review fixes', () => {
  test('stale baseline: only entries of rules that ran are judged; message names the configured file', async () => {
    const root = makeProject(
      bare(['POST_NOTIFICATIONS', 'QUERY_ALL_PACKAGES', 'SCHEDULE_EXACT_ALARM'])
    );
    await run([
      root,
      '--no-config',
      '--write-baseline',
      path.join(root, 'bl.json'),
    ]);
    fs.writeFileSync(
      path.join(root, 'push-doctor.config.json'),
      JSON.stringify({ baseline: 'bl.json' })
    );
    const only = await run([
      root,
      '--json',
      '--only',
      'policy.query-all-packages',
    ]);
    expect(JSON.parse(only.stdout).summary.staleBaseline).toBeUndefined();
    const off = await run([
      root,
      '--json',
      '--rule',
      'policy.schedule-exact-alarm=off',
    ]);
    expect(JSON.parse(off.stdout).summary.staleBaseline).toBeUndefined();
    const mf = path.join(root, 'android/app/src/main/AndroidManifest.xml');
    fs.writeFileSync(
      mf,
      fs.readFileSync(mf, 'utf8').replace(/.*QUERY_ALL_PACKAGES.*\n/, '')
    );
    const r = await run(['--json'], { cwd: root });
    expect(JSON.parse(r.stdout).summary.staleBaseline).toBe(1);
    expect(r.stderr).toContain('Prune with --write-baseline bl.json.');
    expect((await run([root, '--json'])).stderr).toContain(
      `Prune with --write-baseline ${path.join(root, 'bl.json')}.`
    );
    const p = await run(['lint-payload', '-', '--json'], {
      cwd: root,
      stdin: '{"message":{"token":"t","data":{"a":"b"}}}',
    });
    expect(JSON.parse(p.stdout).summary.staleBaseline).toBeUndefined();
  });
  test('uninstalled expo-notifications does not excuse a missing POST_NOTIFICATIONS when it was removed', async () => {
    const root = makeProject({
      'package.json': JSON.stringify({
        dependencies: { 'expo': '~56.0.0', 'expo-notifications': '~56.0.0' },
      }),
      'app.json': JSON.stringify({
        expo: {
          android: {
            blockedPermissions: ['android.permission.POST_NOTIFICATIONS'],
          },
        },
      }),
    });
    const { report } = await check(root);
    expect(report.findings.map((f) => f.ruleId)).toContain(
      'manifest.post-notifications-missing'
    );
  });
  test('fixes aimed at a dynamic Expo config say "edit by hand", not "auto with --fix"', async () => {
    const root = makeProject({
      'package.json': JSON.stringify({
        dependencies: {
          'expo': '~56.0.0',
          '@react-native-firebase/messaging': '22.0.0',
        },
      }),
      'app.json': JSON.stringify({
        expo: { android: { googleServicesFile: './g.json' } },
      }),
      'g.json': '{}',
      'app.config.js': 'module.exports = ({ config }) => config;\n',
    });
    const r = await run([root, '--no-config', '--no-exec', '--no-color']);
    expect(r.stdout).toContain('(edit by hand: dynamic config)');
    expect(r.stdout).not.toContain('auto with --fix');
  });
});
