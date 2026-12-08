/**
 * Regression tests for real-project runs: foreground services declared only by a
 * library. Each test failed before its fix.
 */
import { bare, check, cleanupTmp, lib, makeProject, pkg } from './helpers';

afterAll(cleanupTmp);

const find = async (
  root: string,
  ruleId: string,
  o: Parameters<typeof check>[1] = {}
) => (await check(root, o)).report.findings.filter((f) => f.ruleId === ruleId);

describe('foreground service declared only by a library', () => {
  const locationLib = lib(
    'expo-location',
    ['ACCESS_FINE_LOCATION'],
    '        <service android:name=".services.LocationTaskService" android:exported="false" android:foregroundServiceType="location" />'
  );
  const expoApp = (plugins: unknown[]) => ({
    'package.json': pkg({
      'expo': '56.0.0',
      'expo-location': '56.0.0',
      'expo-notifications': '56.0.0',
    }),
    'app.json': JSON.stringify(
      { expo: { name: 'x', android: { package: 'com.x' }, plugins } },
      null,
      2
    ),
    'node_modules/expo/package.json': JSON.stringify({
      name: 'expo',
      version: '56.0.0',
    }),
    ...lib('expo-notifications', ['POST_NOTIFICATIONS']),
    ...locationLib,
  });

  test('expo-location without its foreground-service plugin flag is LOW, worded as conditional, no auto-fix', async () => {
    const out = await find(
      makeProject(expoApp(['expo-notifications'])),
      'manifest.fgs-type-permission-missing'
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.severity).toBe('low');
    expect(out[0]!.message).toMatch(/if you start/i);
    expect(out[0]!.message).toContain('isAndroidForegroundServiceEnabled');
    expect(out[0]!.fix?.kind).toBe('manual');
  });

  test('expo-location with isAndroidBackgroundLocationEnabled but the permission missing stays CRITICAL', async () => {
    const out = await find(
      makeProject(
        expoApp([
          ['expo-location', { isAndroidBackgroundLocationEnabled: true }],
        ])
      ),
      'manifest.fgs-type-permission-missing'
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.severity).toBe('critical');
  });

  test('isAndroidForegroundServiceEnabled: false wins over background location', async () => {
    const out = await find(
      makeProject(
        expoApp([
          [
            'expo-location',
            {
              isAndroidBackgroundLocationEnabled: true,
              isAndroidForegroundServiceEnabled: false,
            },
          ],
        ])
      ),
      'manifest.fgs-type-permission-missing'
    );
    expect(out[0]!.severity).toBe('low');
  });

  test('an unknown library service in a bare app is LOW and conditional', async () => {
    const out = await find(
      makeProject({
        ...bare(['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE']),
        ...lib(
          'some-sync-lib',
          ['FOREGROUND_SERVICE'],
          '        <service android:name="com.sync.SyncService" android:foregroundServiceType="dataSync" />'
        ),
      }),
      'manifest.fgs-type-permission-missing'
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.severity).toBe('low');
    expect(out[0]!.message).toMatch(/if you start/i);
    expect(out[0]!.fix?.safe).not.toBe(true);
  });

  test("the app's own service is still CRITICAL with the safe add-permission fix", async () => {
    const out = await find(
      makeProject(
        bare(['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE'], {
          app: '        <service android:name=".Uploader" android:foregroundServiceType="dataSync" />',
        })
      ),
      'manifest.fgs-type-permission-missing'
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.severity).toBe('critical');
    expect(out[0]!.fix).toMatchObject({
      kind: 'manifest-add-permission',
      safe: true,
    });
  });
});
