/**
 * Regression tests for real-project runs: a permission declared in a non-main
 * app source set must point at that manifest. Each test failed before its fix.
 */
import * as fs from 'fs';
import * as path from 'path';
import { bare, check, cleanupTmp, makeProject, manifest } from './helpers';

afterAll(cleanupTmp);

const P = (s: string) => `android.permission.${s}`;
const find = async (
  root: string,
  ruleId: string,
  o: Parameters<typeof check>[1] = {}
) => (await check(root, o)).report.findings.filter((f) => f.ruleId === ruleId);

describe('permission from a non-main app source set points at that manifest', () => {
  const MERGED =
    'android/app/build/intermediates/merged_manifests/debug/processDebugManifest/AndroidManifest.xml';
  const REPORT =
    'android/app/build/outputs/logs/manifest-merger-debug-report.txt';

  function project(): string {
    const root = makeProject({
      ...bare(['INTERNET', 'POST_NOTIFICATIONS']),
      'android/app/src/allflags/AndroidManifest.xml': manifest(
        ['USE_FULL_SCREEN_INTENT'],
        ''
      ),
      [MERGED]: manifest(
        ['INTERNET', 'POST_NOTIFICATIONS', 'USE_FULL_SCREEN_INTENT'],
        '',
        { pkg: 'com.example' }
      ).replace(
        '<application',
        '<uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36" />\n    <application'
      ),
    });
    const main = path.join(root, 'android/app/src/main/AndroidManifest.xml');
    const overlay = path.join(
      root,
      'android/app/src/allflags/AndroidManifest.xml'
    );
    fs.mkdirSync(path.dirname(path.join(root, REPORT)), { recursive: true });
    fs.writeFileSync(
      path.join(root, REPORT),
      [
        '-- Merging decision tree log ---',
        'manifest',
        `ADDED from ${main}:2:1-9:12`,
        'uses-permission#android.permission.INTERNET',
        `ADDED from ${main}:3:5-67`,
        'uses-permission#android.permission.POST_NOTIFICATIONS',
        `ADDED from ${main}:4:5-77`,
        'uses-permission#android.permission.USE_FULL_SCREEN_INTENT',
        `ADDED from ${overlay}:3:5-81`,
        `\tandroid:name`,
        `\t\tADDED from ${overlay}:3:22-78`,
        '',
      ].join('\n')
    );
    return root;
  }

  test('location and attribution use the merger-report source set file + line', async () => {
    const [f] = await find(project(), 'policy.full-screen-intent', {
      variant: 'debug',
      profiles: ['chat'],
    });
    expect(f).toBeDefined();
    expect(f!.location).toEqual({
      file: 'android/app/src/allflags/AndroidManifest.xml',
      line: 3,
    });
    expect(f!.attribution?.[0]).toMatchObject({
      library: 'app',
      file: 'android/app/src/allflags/AndroidManifest.xml',
      line: 3,
      via: 'merger-report',
    });
  });

  test('a permission from the main manifest still points at main', async () => {
    const root = project();
    const r = await check(root, { variant: 'debug' });
    const p = r.project.android.effective.permissions.get(
      P('POST_NOTIFICATIONS')
    );
    expect(p?.location?.file).toBe('android/app/src/main/AndroidManifest.xml');
  });
});
