/**
 * Every rule has at least one positive and one negative case (enforced at the end).
 */
import { allRuleMetas } from '../src/main';
import type { Profile } from '../src/types';
import {
  bare,
  check,
  cleanupTmp,
  ios,
  lib,
  lint,
  makeProject,
  manifest,
  pkg,
} from './helpers';

afterAll(cleanupTmp);

interface ProjectCase {
  id: string;
  pos: Record<string, string>;
  neg: Record<string, string>;
  profiles?: Profile[];
}

const RNFB = {
  'react-native': '0.81.0',
  '@react-native-firebase/app': '22.0.0',
  '@react-native-firebase/messaging': '22.0.0',
};
const svc = (name: string, attrs = '', inner = '') =>
  `        <service android:name="${name}" android:exported="false"${attrs}>${inner}</service>`;
const fcmSvc = (name: string) =>
  svc(
    name,
    '',
    '<intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter>'
  );
const meta = (n: string, v: string) =>
  `        <meta-data android:name="${n}" android:resource="${v}" />`;
const FCM_META =
  meta(
    'com.google.firebase.messaging.default_notification_icon',
    '@drawable/ic_notif'
  ) +
  '\n' +
  meta(
    'com.google.firebase.messaging.default_notification_channel_id',
    '@string/ch'
  );

const projectCases: ProjectCase[] = [
  {
    id: 'policy.full-screen-intent',
    pos: bare(['USE_FULL_SCREEN_INTENT']),
    neg: bare(['POST_NOTIFICATIONS']),
    profiles: ['chat'],
  },
  {
    id: 'policy.schedule-exact-alarm',
    pos: {
      ...bare(['POST_NOTIFICATIONS']),
      ...lib('react-native-notify-kit', ['SCHEDULE_EXACT_ALARM']),
    },
    neg: {
      ...bare([]),
      'android/app/src/main/AndroidManifest.xml': manifest(
        [
          'POST_NOTIFICATIONS',
          '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />',
        ],
        '',
        { tools: true }
      ),
      ...lib('react-native-notify-kit', ['SCHEDULE_EXACT_ALARM']),
    },
  },
  {
    id: 'policy.use-exact-alarm',
    pos: bare(['USE_EXACT_ALARM']),
    neg: bare(['SCHEDULE_EXACT_ALARM']),
  },
  {
    id: 'policy.ignore-battery-optimizations',
    pos: bare(['REQUEST_IGNORE_BATTERY_OPTIMIZATIONS']),
    neg: bare([]),
  },
  {
    id: 'policy.query-all-packages',
    pos: bare(['QUERY_ALL_PACKAGES']),
    neg: bare([]),
  },
  {
    id: 'policy.target-sdk-minimum',
    pos: bare([], { target: 34 }),
    neg: bare([], { target: 36 }),
  },
  {
    id: 'config.target-sdk-unknown',
    pos: bare([], {
      gradle: false,
      deps: { 'react-native-push-doctor': '0.1.0' },
    }),
    neg: bare([]),
  },
  {
    id: 'manifest.post-notifications-missing',
    pos: bare([]),
    neg: bare(['POST_NOTIFICATIONS']),
  },
  {
    id: 'manifest.fgs-type-permission-missing',
    pos: bare(['FOREGROUND_SERVICE'], {
      app: svc('.Sync', ' android:foregroundServiceType="dataSync"'),
    }),
    neg: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC'], {
      app: svc('.Sync', ' android:foregroundServiceType="dataSync"'),
    }),
  },
  {
    id: 'manifest.fgs-type-missing',
    pos: {
      ...bare([]),
      ...lib(
        'react-native-notify-kit',
        ['FOREGROUND_SERVICE'],
        svc('app.notifee.core.ForegroundService')
      ),
    },
    neg: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_PHONE_CALL'], {
      app: svc('.Call', ' android:foregroundServiceType="phoneCall"'),
    }),
  },
  {
    id: 'manifest.fgs-special-use-subtype-missing',
    pos: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE'], {
      app: svc('.S', ' android:foregroundServiceType="specialUse"'),
    }),
    neg: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE'], {
      app: svc(
        '.S',
        ' android:foregroundServiceType="specialUse"',
        '<property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="sync" />'
      ),
    }),
  },
  {
    id: 'policy.fgs-declaration',
    pos: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_PHONE_CALL'], {
      app: svc('.Call', ' android:foregroundServiceType="phoneCall"'),
    }),
    neg: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_PHONE_CALL'], {
      app: svc('.Call', ' android:foregroundServiceType="phoneCall"'),
      target: 33,
    }),
  },
  {
    id: 'manifest.fgs-boot-completed-restricted',
    pos: {
      ...bare(['POST_NOTIFICATIONS'], { target: 35 }),
      ...lib(
        'some-sync-lib',
        [
          'RECEIVE_BOOT_COMPLETED',
          'FOREGROUND_SERVICE',
          'FOREGROUND_SERVICE_DATA_SYNC',
        ],
        svc(
          'com.sync.SyncService',
          ' android:foregroundServiceType="dataSync"'
        ) +
          '\n<receiver android:name="com.sync.Boot" android:exported="false"><intent-filter><action android:name="android.intent.action.BOOT_COMPLETED" /></intent-filter></receiver>'
      ),
    },
    neg: {
      ...bare(['POST_NOTIFICATIONS'], { target: 34 }),
      ...lib(
        'some-sync-lib',
        [
          'RECEIVE_BOOT_COMPLETED',
          'FOREGROUND_SERVICE',
          'FOREGROUND_SERVICE_DATA_SYNC',
        ],
        svc(
          'com.sync.SyncService',
          ' android:foregroundServiceType="dataSync"'
        ) +
          '\n<receiver android:name="com.sync.Boot" android:exported="false"><intent-filter><action android:name="android.intent.action.BOOT_COMPLETED" /></intent-filter></receiver>'
      ),
    },
  },
  {
    id: 'manifest.fgs-data-sync-timeout',
    pos: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC'], {
      target: 35,
      app: svc('.Sync', ' android:foregroundServiceType="dataSync"'),
    }),
    neg: bare(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC'], {
      target: 34,
      compile: 35,
      app: svc('.Sync', ' android:foregroundServiceType="dataSync"'),
    }),
  },
  {
    id: 'manifest.fcm-multiple-messaging-services',
    pos: {
      ...bare(['POST_NOTIFICATIONS'], { app: FCM_META }),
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
    },
    neg: {
      ...bare(['POST_NOTIFICATIONS'], { app: FCM_META }),
      ...lib(
        '@react-native-firebase/messaging',
        [],
        fcmSvc(
          'io.invertase.firebase.messaging.ReactNativeFirebaseMessagingService'
        )
      ),
    },
  },
  {
    id: 'manifest.fcm-default-channel-missing',
    pos: bare(['POST_NOTIFICATIONS'], { deps: RNFB }),
    neg: bare(['POST_NOTIFICATIONS'], { deps: RNFB, app: FCM_META }),
  },
  {
    id: 'manifest.fcm-default-icon-missing',
    pos: bare(['POST_NOTIFICATIONS'], { deps: RNFB }),
    neg: bare(['POST_NOTIFICATIONS'], { deps: RNFB, app: FCM_META }),
  },
  {
    id: 'config.google-services-json-missing',
    pos: bare(['POST_NOTIFICATIONS'], { deps: RNFB }),
    neg: bare(['POST_NOTIFICATIONS'], {
      deps: RNFB,
      files: { 'android/app/google-services.json': '{}' },
    }),
  },
  {
    id: 'config.compile-sdk-below-target',
    pos: bare([], { compile: 34, target: 35 }),
    neg: bare([], { compile: 35, target: 35 }),
  },
  {
    id: 'plist.aps-environment-missing',
    pos: { 'package.json': pkg(RNFB), ...ios({}) },
    neg: {
      'package.json': pkg(RNFB),
      ...ios({
        entitlements: '<key>aps-environment</key>\n<string>production</string>',
      }),
    },
  },
  {
    id: 'plist.remote-notification-mode-missing',
    pos: { 'package.json': pkg(RNFB), ...ios({}) },
    neg: {
      'package.json': pkg(RNFB),
      ...ios({
        infoPlist:
          '<key>UIBackgroundModes</key>\n<array>\n<string>remote-notification</string>\n</array>',
      }),
    },
  },
  {
    id: 'config.google-service-info-plist-missing',
    pos: { 'package.json': pkg(RNFB), ...ios({}) },
    neg: { 'package.json': pkg(RNFB), ...ios({ gsi: true }) },
  },
  {
    id: 'plist.time-sensitive-entitlement-missing',
    profiles: ['calling'],
    pos: {
      'package.json': pkg(RNFB),
      ...ios({
        entitlements: '<key>aps-environment</key>\n<string>production</string>',
      }),
    },
    neg: {
      'package.json': pkg(RNFB),
      ...ios({
        entitlements:
          '<key>aps-environment</key>\n<string>production</string>\n<key>com.apple.developer.usernotifications.time-sensitive</key>\n<true/>',
      }),
    },
  },
  {
    id: 'plist.critical-alerts-entitlement',
    pos: {
      'package.json': pkg(RNFB),
      ...ios({
        entitlements:
          '<key>com.apple.developer.usernotifications.critical-alerts</key>\n<true/>',
      }),
    },
    neg: {
      'package.json': pkg(RNFB),
      ...ios({
        entitlements: '<key>aps-environment</key>\n<string>production</string>',
      }),
    },
  },
  {
    id: 'config.ios-nse-missing',
    profiles: ['marketing'],
    pos: { 'package.json': pkg(RNFB), ...ios({}) },
    neg: { 'package.json': pkg(RNFB), ...ios({ nse: true }) },
  },
  {
    id: 'config.deprecated-library',
    pos: bare(['POST_NOTIFICATIONS'], {
      deps: {
        '@notifee/react-native': '9.1.8',
        'react-native-background-timer': '2.4.1',
      },
    }),
    neg: bare(['POST_NOTIFICATIONS'], {
      deps: { 'react-native-notify-kit': '1.0.0' },
    }),
  },
  {
    id: 'config.no-push-library',
    pos: bare([], { deps: { 'react-native': '0.81.0' } }),
    neg: bare(['POST_NOTIFICATIONS'], {
      deps: { 'expo-notifications': '1.0.0' },
    }),
  },
  {
    id: 'config.parse-error',
    pos: {
      ...bare([]),
      'android/app/src/main/AndroidManifest.xml':
        '<manifest><application></manifest>',
    },
    neg: bare(['POST_NOTIFICATIONS']),
  },
  {
    id: 'config.project-not-found',
    pos: { 'README.md': 'nothing' },
    neg: bare([]),
  },
  {
    id: 'config.expo-config-unevaluated',
    pos: {
      'package.json': pkg({ expo: '54.0.0' }),
      'app.config.js': 'module.exports = { name: "x" };\n',
    },
    neg: {
      'package.json': pkg({ expo: '54.0.0' }),
      'app.json': JSON.stringify({ expo: { name: 'x' } }),
    },
  },
];

interface PayloadCase {
  id: string;
  pos: unknown;
  neg: unknown;
  profiles?: Profile[];
}

const v1 = (m: Record<string, unknown>) => ({
  message: { token: 'tok', fcm_options: { analytics_label: 'x' }, ...m },
});
const apnsReq = (
  headers: Record<string, string>,
  aps: Record<string, unknown>,
  extra: Record<string, unknown> = {}
) => ({ headers, payload: { aps, ...extra } });

const payloadCases: PayloadCase[] = [
  {
    id: 'payload.format.unknown',
    pos: { hello: 1 },
    neg: v1({
      notification: { title: 't' },
      android: { notification: { channel_id: 'c' } },
    }),
  },
  {
    id: 'payload.fcm.legacy-api',
    pos: { to: 'abc', priority: 'high', data: { a: '1' } },
    neg: v1({ data: { a: '1' } }),
  },
  {
    id: 'payload.fcm.android-and-android-v2',
    pos: v1({ android: {}, android_v2: { remote_notification: {} } }),
    neg: v1({ android_v2: { remote_notification: {} } }),
  },
  {
    id: 'payload.fcm.android-v2-type',
    pos: v1({ android_v2: { remote_notification: {}, background_sync: {} } }),
    neg: v1({ android_v2: { background_sync: {} } }),
  },
  {
    id: 'payload.fcm.target-missing',
    pos: { message: { data: { a: '1' } } },
    neg: v1({ data: { a: '1' } }),
  },
  {
    id: 'payload.fcm.data-not-string',
    pos: v1({ data: { count: 3 } }),
    neg: v1({ data: { count: '3' } }),
  },
  {
    id: 'payload.fcm.reserved-data-key',
    pos: v1({ data: { 'from': 'x', 'google.sent': '1' } }),
    neg: v1({ data: { sender: 'x' } }),
  },
  {
    id: 'payload.fcm.size',
    pos: v1({ data: { blob: 'x'.repeat(5000) } }),
    neg: v1({ data: { blob: 'x'.repeat(100) } }),
  },
  {
    id: 'payload.fcm.high-priority-data-only',
    pos: v1({ data: { a: '1' }, android: { priority: 'HIGH' } }),
    neg: v1({ data: { a: '1' }, android: { priority: 'NORMAL' } }),
  },
  {
    id: 'payload.android.ttl-zero-normal-priority',
    pos: v1({ data: { a: '1' }, android: { ttl: '0s' } }),
    neg: v1({
      data: { a: '1' },
      android: { ttl: '0s', priority: 'HIGH' },
      notification: { title: 't' },
    }),
  },
  {
    id: 'payload.fcm.ttl-invalid',
    pos: v1({ android: { ttl: '3000000s' } }),
    neg: v1({ android: { ttl: '3600s' } }),
  },
  {
    id: 'payload.android.priority-invalid',
    pos: v1({ android: { priority: 'URGENT' } }),
    neg: v1({
      android: { priority: 'HIGH', notification: { channel_id: 'c' } },
      notification: { title: 't' },
    }),
  },
  {
    id: 'payload.android.channel-missing',
    pos: v1({ notification: { title: 't' } }),
    neg: v1({
      notification: { title: 't' },
      android: { notification: { channel_id: 'chat' } },
    }),
  },
  {
    id: 'payload.fcm.analytics-label-missing',
    pos: { message: { token: 't', data: { a: '1' } } },
    neg: v1({ data: { a: '1' } }),
  },
  {
    id: 'payload.fcm.collapse-key-limit',
    pos: [1, 2, 3, 4, 5].map((i) => ({
      token: 't',
      fcm_options: { analytics_label: 'x' },
      android: { collapse_key: `k${i}` },
    })),
    neg: [1, 2].map((i) => ({
      token: 't',
      fcm_options: { analytics_label: 'x' },
      android: { collapse_key: `k${i}` },
    })),
  },
  {
    id: 'payload.apns.push-type-missing',
    pos: apnsReq({ 'apns-priority': '10' }, { alert: { title: 'hi' } }),
    neg: apnsReq(
      { 'apns-push-type': 'alert', 'apns-priority': '10' },
      { alert: { title: 'hi' } }
    ),
  },
  {
    id: 'payload.apns.push-type-mismatch',
    pos: apnsReq(
      { 'apns-push-type': 'background', 'apns-priority': '5' },
      { 'alert': 'hi', 'content-available': 1 }
    ),
    neg: apnsReq(
      { 'apns-push-type': 'background', 'apns-priority': '5' },
      { 'content-available': 1 }
    ),
  },
  {
    id: 'payload.apns.background-priority-10',
    pos: apnsReq(
      { 'apns-push-type': 'background', 'apns-priority': '10' },
      { 'content-available': 1 }
    ),
    neg: apnsReq(
      { 'apns-push-type': 'background', 'apns-priority': '5' },
      { 'content-available': 1 }
    ),
  },
  {
    id: 'payload.apns.mutable-content-without-alert',
    pos: { aps: { 'mutable-content': 1, 'badge': 1 } },
    neg: { aps: { 'mutable-content': 1, 'alert': { body: 'b' } } },
  },
  {
    id: 'payload.apns.interruption-level',
    pos: {
      aps: {
        'alert': 'a',
        'interruption-level': 'critical',
        'sound': 'default',
      },
    },
    neg: {
      aps: {
        'alert': 'a',
        'interruption-level': 'critical',
        'sound': { critical: 1, name: 'default', volume: 1 },
      },
    },
  },
  {
    id: 'payload.apns.collapse-id-too-long',
    pos: apnsReq(
      { 'apns-push-type': 'alert', 'apns-collapse-id': 'c'.repeat(65) },
      { alert: 'a' }
    ),
    neg: apnsReq(
      { 'apns-push-type': 'alert', 'apns-collapse-id': 'c'.repeat(64) },
      { alert: 'a' }
    ),
  },
  {
    id: 'payload.apns.size',
    pos: { aps: { alert: 'a' }, big: 'x'.repeat(4200) },
    neg: apnsReq({ 'apns-push-type': 'voip' }, {}, { big: 'x'.repeat(4200) }),
  },
  {
    id: 'payload.apns.relevance-score-range',
    pos: { aps: { 'alert': 'a', 'relevance-score': 2 } },
    neg: { aps: { 'alert': 'a', 'relevance-score': 0.5 } },
  },
  {
    id: 'payload.apns.content-available-value',
    pos: { aps: { 'content-available': true } },
    neg: { aps: { 'content-available': 1 } },
  },
];

describe('project rules: positive + negative', () => {
  for (const c of projectCases) {
    test(`${c.id} fires on positive`, async () => {
      const { report } = await check(makeProject(c.pos), {
        profiles: c.profiles,
      });
      expect(report.findings.map((f) => f.ruleId)).toContain(c.id);
    });
    test(`${c.id} is silent on negative`, async () => {
      const { report } = await check(makeProject(c.neg), {
        profiles: c.profiles,
      });
      expect(report.findings.map((f) => f.ruleId)).not.toContain(c.id);
    });
  }
});

describe('payload rules: positive + negative', () => {
  for (const c of payloadCases) {
    test(`${c.id} fires on positive`, async () => {
      const r = await lint(c.pos, { profiles: c.profiles });
      expect(r.findings.map((f) => f.ruleId)).toContain(c.id);
    });
    test(`${c.id} is silent on negative`, async () => {
      const r = await lint(c.neg, { profiles: c.profiles });
      expect(r.findings.map((f) => f.ruleId)).not.toContain(c.id);
    });
  }
});

test('every built-in rule has a positive and a negative case', () => {
  const covered = new Set([
    ...projectCases.map((c) => c.id),
    ...payloadCases.map((c) => c.id),
  ]);
  const missing = allRuleMetas()
    .map((m) => m.id)
    .filter((id) => !covered.has(id));
  expect(missing).toEqual([]);
  expect(allRuleMetas().length).toBeGreaterThanOrEqual(25);
});

describe('profile-aware severity', () => {
  test('USE_FULL_SCREEN_INTENT: high for chat, low for calling, least severe of several profiles wins', async () => {
    const root = makeProject(
      bare(['USE_FULL_SCREEN_INTENT', 'POST_NOTIFICATIONS'])
    );
    const sev = async (profiles: Profile[]) =>
      (await check(root, { profiles })).report.findings.find(
        (f) => f.ruleId === 'policy.full-screen-intent'
      )!;
    expect((await sev(['chat'])).severity).toBe('high');
    expect((await sev(['calling'])).severity).toBe('low');
    expect((await sev(['chat', 'alarm'])).severity).toBe('low');
    expect((await sev(['chat'])).fix?.kind).toBe('manifest-remove-permission');
    expect((await sev(['calling'])).fix).toBeUndefined();
  });
  test('USE_EXACT_ALARM: critical by default, info for alarm apps', async () => {
    const root = makeProject(bare(['USE_EXACT_ALARM', 'POST_NOTIFICATIONS']));
    expect(
      (await check(root)).report.findings.find(
        (f) => f.ruleId === 'policy.use-exact-alarm'
      )!.severity
    ).toBe('critical');
    expect(
      (await check(root, { profiles: ['alarm'] })).report.findings.find(
        (f) => f.ruleId === 'policy.use-exact-alarm'
      )!.severity
    ).toBe('info');
  });
  test('high-priority data-only payload is low for calling apps', async () => {
    const r = await lint(
      v1({ data: { a: '1' }, android: { priority: 'HIGH' } }),
      { profiles: ['calling'] }
    );
    expect(
      r.findings.find(
        (f) => f.ruleId === 'payload.fcm.high-priority-data-only'
      )!.severity
    ).toBe('low');
  });
});

describe('payload dialects', () => {
  test('firebase-admin camelCase: ttl in ms, contentAvailable', async () => {
    const r = await lint({
      token: 't',
      fcmOptions: { analyticsLabel: 'a' },
      android: { ttl: 3_000_000_000, collapseKey: 'k' },
      apns: {
        headers: { 'apns-priority': '10' },
        payload: { aps: { contentAvailable: true } },
      },
    });
    const ids = r.findings.map((f) => f.ruleId);
    expect(r.inputs.formats).toEqual(['fcm-admin']);
    expect(ids).toContain('payload.fcm.ttl-invalid'); // 3,000,000 s > 28 days
    expect(ids).toContain('payload.apns.background-priority-10');
  });
  test('Expo push messages (array) with ttl 0 + default priority', async () => {
    const r = await lint([
      {
        to: 'ExponentPushToken[abc]',
        title: 'hi',
        ttl: 0,
        priority: 'default',
        channelId: 'c',
      },
      { to: 'ExponentPushToken[def]', body: 'ok', channelId: 'c' },
    ]);
    expect(r.inputs.formats).toEqual(['expo']);
    expect(r.findings.map((f) => f.ruleId)).toEqual([
      'payload.android.ttl-zero-normal-priority',
    ]);
    expect(r.findings[0]!.location).toEqual({
      file: 'payload.json',
      line: 5,
      column: 5,
    });
  });
});
