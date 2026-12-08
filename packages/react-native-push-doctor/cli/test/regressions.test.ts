/**
 * Regression tests for review findings: each test failed before its fix.
 */
import { addPermission } from '../src/fix';
import { bundledPolicy } from '../src/policy/policy';
import { publicKeyFromRaw, trustedKeys } from '../src/policy/update';
import {
  bare,
  check,
  cleanupTmp,
  ios,
  lib,
  makeProject,
  manifest,
  plist,
} from './helpers';

afterAll(cleanupTmp);

const ids = async (files: Record<string, string>, target?: number) =>
  (
    await check(makeProject(files), target ? { targetSdk: target } : {})
  ).report.findings.map((f) => f.ruleId);

const svc = (name: string, attrs = '', inner = '') =>
  `        <service android:name="${name}" android:exported="false"${attrs}>${inner}</service>`;
const fcmSvc = (name: string) =>
  svc(
    name,
    '',
    '<intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter>'
  );
const appManifest = (perms: string[], app: string) => ({
  'android/app/src/main/AndroidManifest.xml': manifest(perms, app, {
    tools: true,
  }),
});

describe('simulated merge honours the app manifest (no merged manifest)', () => {
  test('a library component removed with tools:node="remove" is not reported', async () => {
    const files = {
      ...bare(['POST_NOTIFICATIONS']),
      ...appManifest(
        ['POST_NOTIFICATIONS'],
        '        <service android:name="expo.modules.notifications.service.ExpoFirebaseMessagingService" tools:node="remove" />'
      ),
      ...lib(
        'expo-notifications',
        [],
        fcmSvc(
          'expo.modules.notifications.service.ExpoFirebaseMessagingService'
        )
      ),
      ...lib(
        '@react-native-firebase/messaging',
        [],
        fcmSvc(
          'io.invertase.firebase.messaging.ReactNativeFirebaseMessagingService'
        )
      ),
    };
    expect(await ids(files)).not.toContain(
      'manifest.fcm-multiple-messaging-services'
    );
  });

  test('removing the untyped library foreground service silences fgs-type-missing', async () => {
    const files = {
      ...bare([
        'POST_NOTIFICATIONS',
        '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" tools:node="remove" />',
      ]),
      ...appManifest(
        ['POST_NOTIFICATIONS'],
        '        <service android:name="app.notifee.core.ForegroundService" tools:node="remove" />'
      ),
      ...lib(
        'react-native-notify-kit',
        ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC'],
        svc(
          'app.notifee.core.ForegroundService',
          ' android:foregroundServiceType="dataSync"'
        )
      ),
    };
    const found = await ids(files);
    expect(found).not.toContain('policy.fgs-declaration');
    expect(found).not.toContain('manifest.fgs-data-sync-timeout');
  });

  test('an app override without an intent-filter keeps the library MESSAGING_EVENT action', async () => {
    const files = {
      ...bare(['POST_NOTIFICATIONS']),
      ...appManifest(
        ['POST_NOTIFICATIONS'],
        '        <service android:name="io.invertase.firebase.messaging.ReactNativeFirebaseMessagingService" android:exported="false" tools:node="merge" />'
      ),
      ...lib(
        '@react-native-firebase/messaging',
        [],
        fcmSvc(
          'io.invertase.firebase.messaging.ReactNativeFirebaseMessagingService'
        )
      ),
      ...lib(
        'expo-notifications',
        [],
        fcmSvc(
          'expo.modules.notifications.service.ExpoFirebaseMessagingService'
        )
      ),
    };
    expect(await ids(files)).toContain(
      'manifest.fcm-multiple-messaging-services'
    );
  });

  test('tools:replace="android:foregroundServiceType" replaces the library types instead of adding to them', async () => {
    const files = {
      ...bare(['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE']),
      ...appManifest(
        ['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE'],
        '        <service android:name="com.lib.SyncService" android:foregroundServiceType="shortService" tools:replace="android:foregroundServiceType" />'
      ),
      ...lib(
        'some-sync-lib',
        [],
        svc('com.lib.SyncService', ' android:foregroundServiceType="dataSync"')
      ),
    };
    const found = await ids(files, 35);
    expect(found).not.toContain('manifest.fgs-type-permission-missing');
    expect(found).not.toContain('manifest.fgs-data-sync-timeout');
  });
});

describe('Android 15 FGS timeout', () => {
  test('mediaProcessing services get the same 6-hour timeout as dataSync', async () => {
    const files = bare(
      [
        'POST_NOTIFICATIONS',
        'FOREGROUND_SERVICE',
        'FOREGROUND_SERVICE_MEDIA_PROCESSING',
      ],
      {
        target: 35,
        app: svc(
          '.Transcode',
          ' android:foregroundServiceType="mediaProcessing"'
        ),
      }
    );
    expect(await ids(files)).toContain('manifest.fgs-data-sync-timeout');
  });
  test('the fgs-datasync-15 source quotes the timeout text, not the BOOT_COMPLETED text', () => {
    const q = bundledPolicy().sources['fgs-datasync-15']!.quote ?? '';
    expect(q).toContain('6 hours');
    expect(q).not.toContain('BOOT_COMPLETED');
  });
});

describe('POST_NOTIFICATIONS capped below API 33', () => {
  test('maxSdkVersion="32" does not count as declared for Android 13+', async () => {
    const files = bare([
      '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" android:maxSdkVersion="32" />',
    ]);
    expect(await ids(files)).toContain('manifest.post-notifications-missing');
  });
});

describe('iOS app targets whose name contains "Test"', () => {
  test('ios/SpeedTest/ is the app target, not a test bundle', async () => {
    const base = ios({
      entitlements: '<key>aps-environment</key>\n<string>development</string>',
    });
    const files: Record<string, string> = {
      ...bare(['POST_NOTIFICATIONS'], {
        deps: {
          'react-native': '0.81.0',
          '@react-native-firebase/app': '22.0.0',
          '@react-native-firebase/messaging': '22.0.0',
        },
      }),
      'ios/SpeedTest/AppDelegate.swift': base['ios/App/AppDelegate.swift']!,
      'ios/SpeedTest/Info.plist': plist(
        '<key>CFBundleExecutable</key>\n<string>SpeedTest</string>\n<key>UIBackgroundModes</key>\n<array><string>remote-notification</string></array>'
      ),
      'ios/SpeedTest/SpeedTest.entitlements': base['ios/App/App.entitlements']!,
      'ios/SpeedTest/GoogleService-Info.plist': plist(
        '<key>GCM_SENDER_ID</key>\n<string>1</string>'
      ),
      'ios/SpeedTestTests/Info.plist': plist(
        '<key>CFBundleExecutable</key>\n<string>SpeedTestTests</string>'
      ),
    };
    const found = await ids(files);
    expect(found).not.toContain('plist.aps-environment-missing');
    expect(found).not.toContain('plist.remote-notification-mode-missing');
    expect(found).not.toContain('config.google-service-info-plist-missing');
  });
});

describe('--fix: attribute order does not matter', () => {
  test('addPermission replaces a tools:node="remove" written before android:name', () => {
    const xml = manifest(
      [
        '<uses-permission tools:node="remove" android:name="android.permission.POST_NOTIFICATIONS" />',
      ],
      '',
      { tools: true }
    );
    const out = addPermission(xml, 'android.permission.POST_NOTIFICATIONS');
    expect(out).not.toContain('tools:node="remove"');
    expect(out).toContain(
      '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />'
    );
  });
});

describe('bundled policy signing key', () => {
  test('ships the release key pd-policy-2026-12 as a valid raw ed25519 key', () => {
    const keys = trustedKeys();
    expect(Object.keys(keys)).toContain('pd-policy-2026-12');
    expect(() => publicKeyFromRaw(keys['pd-policy-2026-12']!)).not.toThrow();
  });
  test('updatePolicy reports "disabled" only when no key at all is trusted', async () => {
    let mod: typeof import('../src/policy/update') | undefined;
    jest.isolateModules(() => {
      jest.doMock('../src/policy/publicKeys.json', () => ({}));
      mod = require('../src/policy/update');
    });
    const res = await mod!.updatePolicy({
      url: 'https://127.0.0.1:1/never-fetched.json',
      current: bundledPolicy(),
    });
    expect(res.outcome).toBe('disabled');
    jest.dontMock('../src/policy/publicKeys.json');
  });
});

describe('signed policy expiry (freeze/replay protection, same rule as the runtime dataset)', () => {
  const {
    generateKeyPair,
    signPolicyDocument,
    verifyPolicyDocument,
  } = require('../src/policy/update');
  const kp = generateKeyPair();
  const keys = { 'test-1': kp.publicKeyRaw };
  const doc = (expiresAt?: string) =>
    signPolicyDocument(
      {
        ...bundledPolicy(),
        version: '2099.01.01',
        ...(expiresAt ? { expiresAt } : {}),
      },
      kp.privateKeyPem,
      'test-1'
    );
  const now = new Date('2026-12-08T00:00:00Z');
  test('an expired document is rejected', () => {
    expect(() =>
      verifyPolicyDocument(doc('2026-12-01T00:00:00Z'), keys, now)
    ).toThrow(/expired/);
  });
  test('a document that has not expired (or has no expiresAt) is accepted', () => {
    expect(
      verifyPolicyDocument(doc('2027-01-01T00:00:00Z'), keys, now).version
    ).toBe('2099.01.01');
    expect(verifyPolicyDocument(doc(), keys, now).version).toBe('2099.01.01');
  });
  test('an unparseable expiresAt is rejected', () => {
    expect(() => verifyPolicyDocument(doc('next week'), keys, now)).toThrow(
      /expiresAt/
    );
  });
});

describe('SARIF artifact locations', () => {
  const { artifactLocation } = require('../src/output/sarif');
  test('relative paths are repo-relative under %SRCROOT%', () => {
    expect(
      artifactLocation(
        'android/app/src/main/AndroidManifest.xml',
        'apps/mobile/'
      )
    ).toEqual({
      uri: 'apps/mobile/android/app/src/main/AndroidManifest.xml',
      uriBaseId: '%SRCROOT%',
    });
  });
  test('POSIX and Windows absolute paths become file:// URIs', () => {
    expect(artifactLocation('/tmp/x y/AndroidManifest.xml')).toEqual({
      uri: 'file:///tmp/x%20y/AndroidManifest.xml',
    });
    expect(artifactLocation('C:/work/app/AndroidManifest.xml')).toEqual({
      uri: 'file:///C:/work/app/AndroidManifest.xml',
    });
  });
});
