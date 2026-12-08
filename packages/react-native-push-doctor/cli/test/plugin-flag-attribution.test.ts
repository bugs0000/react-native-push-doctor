/**
 * Regression tests for real-project runs: restricted permissions added by our
 * own config plugin flags. Each test failed before its fix.
 */
import { createStyle } from '../src/output/ansi';
import { renderText } from '../src/output/text';
import {
  bare,
  check,
  cleanupTmp,
  lib,
  makeProject,
  manifest,
  pkg,
} from './helpers';

afterAll(cleanupTmp);

const P = (s: string) => `android.permission.${s}`;
const find = async (
  root: string,
  ruleId: string,
  o: Parameters<typeof check>[1] = {}
) => (await check(root, o)).report.findings.filter((f) => f.ruleId === ruleId);

describe('restricted permissions added by our own config plugin flags', () => {
  const props = {
    batteryExemptionRequest: true,
    fullScreenIntent: true,
    exactAlarm: 'use',
  };
  const appJson = JSON.stringify(
    {
      expo: {
        name: 'x',
        android: { package: 'com.x' },
        plugins: [['react-native-push-doctor', props]],
      },
    },
    null,
    2
  );
  const deps = {
    'expo': '58.0.0',
    'react-native': '0.88.0',
    'react-native-push-doctor': '0.1.0',
  };
  const expoNm = {
    'node_modules/expo/package.json': JSON.stringify({
      name: 'expo',
      version: '58.0.0',
    }),
  };
  const RULES: [string, string, string][] = [
    [
      'policy.ignore-battery-optimizations',
      'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'batteryExemptionRequest',
    ],
    ['policy.full-screen-intent', 'USE_FULL_SCREEN_INTENT', 'fullScreenIntent'],
    ['policy.use-exact-alarm', 'USE_EXACT_ALARM', 'exactAlarm'],
  ];

  const prebuild = () =>
    makeProject({
      'package.json': pkg(deps),
      'app.json': appJson,
      ...expoNm,
      'android/app/src/main/AndroidManifest.xml': manifest(
        [
          'INTERNET',
          'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
          'USE_FULL_SCREEN_INTENT',
          'USE_EXACT_ALARM',
        ],
        [
          '        <meta-data android:name="com.pushdoctor.allow_battery_exemption_request" android:value="true" />',
          '        <meta-data android:name="com.pushdoctor.allow_full_screen_intent" android:value="true" />',
          '        <meta-data android:name="com.pushdoctor.allow_exact_alarm" android:value="true" />',
        ].join('\n')
      ),
    });

  test.each(RULES)(
    'prebuild: %s is attributed to the plugin flag in app.json, fix = turn the flag off',
    async (ruleId, permission, flag) => {
      const [f] = await find(prebuild(), ruleId, { profiles: ['chat'] });
      expect(f).toBeDefined();
      expect(f!.message).toContain(
        `react-native-push-doctor config plugin flag "${flag}" (app.json)`
      );
      expect(f!.attribution?.[0]).toMatchObject({
        library: `react-native-push-doctor config plugin flag "${flag}" (app.json)`,
        file: 'app.json',
        via: 'expo-plugin',
      });
      expect(f!.location?.file).toBe('app.json');
      expect(f!.location?.line).toBeGreaterThan(1);
      expect(f!.fix).toMatchObject({ kind: 'manual', safe: false });
      expect(f!.fix!.description).toContain(`"${flag}"`);
      expect(f!.fix!.description).toMatch(/prebuild --clean/);
      expect(f!.subject).toBe(P(permission));
    }
  );

  test('managed (no android/, static app.json): the plugin-flag permissions are still reported', async () => {
    const root = makeProject({
      'package.json': pkg(deps),
      'app.json': appJson,
      ...expoNm,
    });
    for (const [ruleId, , flag] of RULES) {
      const [f] = await find(root, ruleId, { profiles: ['chat'] });
      expect(f).toBeDefined();
      expect(f!.message).toContain(`flag "${flag}"`);
    }
  });

  test('exactAlarm "schedule" maps to SCHEDULE_EXACT_ALARM', async () => {
    const root = makeProject({
      'package.json': pkg(deps),
      'app.json': JSON.stringify({
        expo: {
          name: 'x',
          plugins: [['react-native-push-doctor', { exactAlarm: 'schedule' }]],
        },
      }),
      ...expoNm,
    });
    const [f] = await find(root, 'policy.schedule-exact-alarm');
    expect(f).toBeDefined();
    expect(f!.message).toContain('flag "exactAlarm"');
    expect(await find(root, 'policy.use-exact-alarm')).toHaveLength(0);
  });

  test('a library that also declares the permission stays in the attribution', async () => {
    const root = makeProject({
      'package.json': pkg({ ...deps, 'react-native-notify-kit': '9.0.0' }),
      'app.json': JSON.stringify({
        expo: {
          name: 'x',
          plugins: [['react-native-push-doctor', { exactAlarm: 'schedule' }]],
        },
      }),
      ...expoNm,
      ...lib('react-native-notify-kit', ['SCHEDULE_EXACT_ALARM']),
    });
    const [f] = await find(root, 'policy.schedule-exact-alarm');
    const libs = f!.attribution!.map((a) => a.library);
    expect(libs).toContain('react-native-notify-kit');
    expect(libs.some((l) => l.includes('flag "exactAlarm"'))).toBe(true);
  });

  test('bare app with the same permission + meta-data (no plugin props) keeps the manifest fix', async () => {
    const [f] = await find(
      makeProject(
        bare(['POST_NOTIFICATIONS', 'USE_FULL_SCREEN_INTENT'], {
          app: '        <meta-data android:name="com.pushdoctor.allow_full_screen_intent" android:value="true" />',
        })
      ),
      'policy.full-screen-intent',
      { profiles: ['chat'] }
    );
    expect(f!.fix?.kind).toBe('manifest-remove-permission');
    expect(f!.message).not.toContain('config plugin flag');
    expect(f!.hint ?? '').toContain('com.pushdoctor.allow_full_screen_intent');
  });

  test('text output: plugin-flag fix reads "edit by hand", bare meta-data hint prints as a note', async () => {
    const opts = {
      style: createStyle(false),
      width: 200,
      verbosity: 'normal' as const,
    };
    const flagged = renderText(
      (await check(prebuild(), { profiles: ['chat'] })).report,
      opts
    );
    expect(flagged).toContain('prebuild --clean. (edit by hand)');
    const bareText = renderText(
      (
        await check(
          makeProject(
            bare(['POST_NOTIFICATIONS', 'USE_FULL_SCREEN_INTENT'], {
              app: '        <meta-data android:name="com.pushdoctor.allow_full_screen_intent" android:value="true" />',
            })
          ),
          { profiles: ['chat'] }
        )
      ).report,
      opts
    );
    expect(bareText).toMatch(/note\s+If you remove USE_FULL_SCREEN_INTENT/);
  });
});
