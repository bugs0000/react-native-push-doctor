/**
 * The finding shapes (manual fix with automatic:false and params.flag,
 * app.json locations with a line, library-only FGS) through main() --json / --sarif,
 * validated against report.schema.json and the official SARIF 2.1.0 schema.
 */
import * as fs from 'fs';
import * as path from 'path';
import { main } from '../src/main';
import { cleanupTmp, lib, makeProject, manifest, NOW, pkg } from './helpers';

afterAll(cleanupTmp);

// Same ajv as cli.test.ts (the one ajv-formats was built against).
const addFormats = require('ajv-formats').default;
const Ajv = require(
  require.resolve('ajv', {
    paths: [path.dirname(require.resolve('ajv-formats'))],
  })
);
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const load = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const validateSarif = ajv.compile(
  load(path.join(__dirname, 'schema/sarif-schema-2.1.0.json'))
);
const validateReport = ajv.compile(
  load(path.join(__dirname, '../schema/report.schema.json'))
);

async function run(argv: string[]) {
  let stdout = '';
  const code = await main(argv, {
    stdout: { write: (s: string) => (stdout += s), isTTY: false, columns: 100 },
    stderr: { write: () => undefined },
    env: { NO_COLOR: '1' },
    now: NOW,
  });
  return { code, stdout };
}

const project = () =>
  makeProject({
    'package.json': pkg({
      'expo': '58.0.0',
      'expo-location': '58.0.0',
      'react-native': '0.88.0',
      'react-native-push-doctor': '0.1.0',
    }),
    'node_modules/expo/package.json': JSON.stringify({
      name: 'expo',
      version: '58.0.0',
    }),
    'app.json': JSON.stringify(
      {
        expo: {
          name: 'x',
          android: { package: 'com.x' },
          plugins: [
            [
              'react-native-push-doctor',
              { fullScreenIntent: true, exactAlarm: 'use' },
            ],
          ],
        },
      },
      null,
      2
    ),
    'android/app/src/main/AndroidManifest.xml': manifest(
      ['INTERNET', 'USE_FULL_SCREEN_INTENT', 'USE_EXACT_ALARM'],
      ''
    ),
    ...lib(
      'expo-location',
      ['ACCESS_FINE_LOCATION'],
      '        <service android:name=".services.LocationTaskService" android:foregroundServiceType="location" />'
    ),
  });

test('--json: plugin-flag and library-FGS findings match report.schema.json', async () => {
  const r = await run([project(), '-p', 'chat', '--no-config', '--json']);
  const json = JSON.parse(r.stdout);
  const ok = validateReport(json);
  if (!ok) throw new Error(JSON.stringify(validateReport.errors, null, 2));
  const fsi = json.items.find((i: any) => i.id === 'policy.full-screen-intent');
  expect(fsi.location).toMatchObject({ file: 'app.json' });
  expect(fsi.location.line).toBeGreaterThan(1);
  const fgs = json.items.find(
    (i: any) => i.id === 'manifest.fgs-type-permission-missing'
  );
  expect(fgs.severity).toBe('low');
});

test('--sarif: the same run validates against SARIF 2.1.0', async () => {
  const r = await run([project(), '-p', 'chat', '--no-config', '--sarif']);
  const sarif = JSON.parse(r.stdout);
  const ok = validateSarif(sarif);
  if (!ok) throw new Error(JSON.stringify(validateSarif.errors, null, 2));
  const res = sarif.runs[0].results.find(
    (x: any) => x.ruleId === 'policy.use-exact-alarm'
  );
  expect(res.locations[0].physicalLocation.artifactLocation.uri).toBe(
    'app.json'
  );
  expect(res.locations[0].physicalLocation.region.startLine).toBeGreaterThan(1);
});
