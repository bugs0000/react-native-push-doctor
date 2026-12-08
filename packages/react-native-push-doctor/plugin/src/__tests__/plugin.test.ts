import { AndroidConfig } from '@expo/config-plugins';
import {
  applyAndroidManifest,
  BOOT_RECEIVER,
  FCM_RECEIVER,
  META,
} from '../android';

type Manifest = AndroidConfig.Manifest.AndroidManifest;

function fixture(): Manifest {
  return {
    manifest: {
      '$': {
        'xmlns:android': 'http://schemas.android.com/apk/res/android',
        'package': 'com.example',
      },
      'uses-permission': [
        { $: { 'android:name': 'android.permission.INTERNET' } },
      ],
      'application': [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [],
        },
      ],
    },
  } as unknown as Manifest;
}

const RESTRICTED = [
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
];

const perms = (m: Manifest) => AndroidConfig.Permissions.getPermissions(m);
const app = (m: Manifest) =>
  AndroidConfig.Manifest.getMainApplicationOrThrow(m) as unknown as {
    'receiver'?: { $: Record<string, string> }[];
    'meta-data'?: { $: Record<string, string> }[];
  };

describe('config plugin (android manifest)', () => {
  it('with no props adds no restricted permission, no receiver, no warning', () => {
    const m = fixture();
    const w = applyAndroidManifest(m, {});
    expect(w).toEqual([]);
    for (const p of RESTRICTED) {
      expect(perms(m)).not.toContain(p);
    }
    expect(app(m).receiver ?? []).toHaveLength(0);
    expect(app(m)['meta-data'] ?? []).toHaveLength(0);
  });

  it('each restricted flag adds its permission, meta-data and a Play-policy warning', () => {
    const m = fixture();
    const w = applyAndroidManifest(m, {
      batteryExemptionRequest: true,
      fullScreenIntent: true,
      exactAlarm: 'use',
    });
    expect(perms(m)).toEqual(
      expect.arrayContaining([
        'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
        'android.permission.USE_FULL_SCREEN_INTENT',
        'android.permission.USE_EXACT_ALARM',
      ])
    );
    expect(perms(m)).not.toContain('android.permission.SCHEDULE_EXACT_ALARM');
    const names = (app(m)['meta-data'] ?? []).map((x) => x.$['android:name']);
    expect(names).toEqual(
      expect.arrayContaining([META.battery, META.fsi, META.exact])
    );
    expect(w.map((x) => x.flag)).toEqual([
      'batteryExemptionRequest',
      'fullScreenIntent',
      'exactAlarm',
    ]);
    expect(w.every((x) => x.link.startsWith('https://'))).toBe(true);
  });

  it('exactAlarm "schedule" adds SCHEDULE_EXACT_ALARM only', () => {
    const m = fixture();
    applyAndroidManifest(m, { exactAlarm: 'schedule' });
    expect(perms(m)).toContain('android.permission.SCHEDULE_EXACT_ALARM');
    expect(perms(m)).not.toContain('android.permission.USE_EXACT_ALARM');
  });

  it('adds the receivers with the right filters and is idempotent', () => {
    const m = fixture();
    applyAndroidManifest(m, { fcmPriorityReceiver: true, bootReceiver: true });
    applyAndroidManifest(m, { fcmPriorityReceiver: true, bootReceiver: true });
    const rs = app(m).receiver ?? [];
    expect(rs.map((r) => r.$['android:name']).sort()).toEqual(
      [BOOT_RECEIVER, FCM_RECEIVER].sort()
    );
    const fcm = rs.find((r) => r.$['android:name'] === FCM_RECEIVER)!;
    expect(fcm.$['android:permission']).toBe(
      'com.google.android.c2dm.permission.SEND'
    );
    expect(perms(m)).toContain('android.permission.RECEIVE_BOOT_COMPLETED');
  });

  it('turning flags off removes meta-data and receivers from a previous prebuild', () => {
    const m = fixture();
    applyAndroidManifest(m, {
      batteryExemptionRequest: true,
      fcmPriorityReceiver: true,
    });
    applyAndroidManifest(m, {});
    expect(app(m)['meta-data'] ?? []).toHaveLength(0);
    expect(app(m).receiver ?? []).toHaveLength(0);
  });
});
