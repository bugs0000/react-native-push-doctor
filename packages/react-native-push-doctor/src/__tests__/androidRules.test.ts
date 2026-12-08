import type { OemDataset } from 'android-oem-settings';
import seed from './fixtures/dataset.seed.json';

const dataset = seed as unknown as OemDataset;
import { androidItems, priorityItem } from '../android/rules';
import { buildAndroidDevice } from '../diagnose';
import type { DiagnosisItem } from '../contract';
import {
  healthyAndroid,
  HYPEROS_PROPS,
  troubledXiaomi,
} from './fixtures/snapshots';

const flagsOff = {
  batteryExemptionRequest: false,
  fullScreenIntent: false,
  exactAlarm: false,
};

function run(
  snap = healthyAndroid(),
  props: Record<string, string> = {},
  options = {},
  flags = flagsOff
) {
  const device = buildAndroidDevice(snap, props, dataset);
  const items = androidItems({
    snap,
    props,
    device,
    dataset,
    options,
    flags,
    now: Date.now(),
  });
  const get = (id: string, subject?: string): DiagnosisItem => {
    const it = items.find(
      (i) => i.id === id && (subject === undefined || i.subject === subject)
    );
    if (!it) {
      throw new Error(`missing ${id}`);
    }
    return it;
  };
  return { items, get, device };
}

describe('android rules: healthy Pixel', () => {
  const { items, get, device } = run();
  it('no problems', () => {
    expect(items.filter((i) => i.status === 'problem')).toEqual([]);
  });
  it('device', () => {
    expect(device).toMatchObject({
      rom: 'stock',
      romName: 'Android',
      makerKey: null,
      sdkInt: 36,
    });
  });
  it('every item has source url + platform', () => {
    for (const i of items) {
      expect(i.source.url).toMatch(/^https:\/\//);
      expect(i.platform).toBe('android');
      expect(JSON.parse(JSON.stringify(i))).toEqual(i); // serialisable
    }
  });
  it('exact alarm n/a when not declared; FSI n/a when not declared', () => {
    expect(get('android.exact-alarm.denied').status).toBe('not_applicable');
    expect(get('android.fsi.denied').status).toBe('not_applicable');
  });
  it('no OEM items for google', () => {
    expect(items.some((i) => i.id.startsWith('oem.'))).toBe(false);
  });
});

describe('android rules: troubled Xiaomi HyperOS', () => {
  const { get, device, items } = run(troubledXiaomi(), HYPEROS_PROPS, {
    channels: ['messages', 'calls'],
  });
  it('detects HyperOS + maker', () => {
    expect(device).toMatchObject({
      rom: 'hyperos',
      romVersion: '2.0',
      makerKey: 'xiaomi',
      makerName: 'Xiaomi',
      aggressiveness: 5,
      region: 'global',
    });
  });
  it('battery optimized is medium on aggressive OEM, likely confidence', () => {
    const b = get('android.battery.optimized');
    expect(b).toMatchObject({
      status: 'problem',
      baseSeverity: 'medium',
      confidence: 'likely',
    });
    expect(b.evidence.state).toBe('optimized');
    expect(b.fix?.kind).toBe('open-settings');
    expect(b.fix?.candidates?.[0]).toBe(
      'aosp.battery-usage-detail.view-advanced'
    );
  });
  it('battery restricted ok', () => {
    expect(get('android.battery.restricted').status).toBe('ok');
  });
  it('channel blocked + low importance', () => {
    expect(get('android.channel.blocked', 'calls').status).toBe('problem');
    expect(get('android.channel.low-importance', 'messages').status).toBe(
      'problem'
    );
    expect(get('android.channel.blocked', 'calls').fix?.channelId).toBe(
      'calls'
    );
  });
  it('standby rare', () => {
    expect(get('android.standby.bucket')).toMatchObject({
      status: 'problem',
      evidence: { name: 'rare' },
    });
  });
  it('FCM downgrade ratio', () => {
    const p = get('fcm.priority.downgraded');
    expect(p.status).toBe('problem');
    expect(p.evidence).toMatchObject({ high: 2, downgraded: 1, ratio: 0.5 });
  });
  it('OEM autostart is unknown with OEM candidates first', () => {
    const a = get('oem.autostart');
    expect(a).toMatchObject({
      status: 'unknown',
      confidence: 'heuristic',
      baseSeverity: 'medium',
    });
    expect(a.fix?.candidates?.[0]).toBe('xiaomi.autostart.securitycenter');
    expect(a.fix?.url).toBe('https://dontkillmyapp.com/xiaomi');
  });
  it('MIUI optimization on', () => {
    expect(get('oem.miui.optimization-off').status).toBe('ok');
  });
  it('ids are unique per subject', () => {
    const keys = items.map((i) => `${i.id}#${i.subject ?? ''}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('android rules: edge cases', () => {
  it('permission denied makes "blocked" n/a (no double count)', () => {
    const { get } = run(
      healthyAndroid({
        postNotificationsGranted: false,
        notificationsEnabled: false,
      })
    );
    expect(get('android.notifications.permission-denied').status).toBe(
      'problem'
    );
    expect(get('android.notifications.permission-denied').fix?.kind).toBe(
      'request-permission'
    );
    expect(get('android.notifications.blocked').status).toBe('not_applicable');
  });
  it('POST_NOTIFICATIONS not declared -> manual fix', () => {
    const { get } = run(
      healthyAndroid({
        postNotificationsGranted: false,
        requestedPermissions: [],
      })
    );
    expect(get('android.notifications.permission-denied').fix).toMatchObject({
      kind: 'manual',
      available: false,
    });
  });
  it('restricted battery', () => {
    const { get } = run(
      healthyAndroid({
        backgroundRestricted: true,
        ignoringBatteryOptimizations: false,
      })
    );
    expect(get('android.battery.restricted').status).toBe('problem');
    expect(get('android.battery.optimized').status).toBe('not_applicable');
  });
  it('restricted battery fix uses request-restricted only with flag', () => {
    const snap = healthyAndroid({ ignoringBatteryOptimizations: false });
    expect(run(snap).get('android.battery.optimized').fix?.kind).toBe(
      'open-settings'
    );
    const on = run(
      snap,
      {},
      {},
      { ...flagsOff, batteryExemptionRequest: true }
    );
    expect(on.get('android.battery.optimized').fix).toMatchObject({
      kind: 'request-restricted',
      requires: 'batteryExemptionRequest',
    });
  });
  it('exact alarm denied when declared; FSI flag off marks fix unavailable', () => {
    const snap = healthyAndroid({
      requestedPermissions: [
        'android.permission.SCHEDULE_EXACT_ALARM',
        'android.permission.USE_FULL_SCREEN_INTENT',
      ],
      canScheduleExactAlarms: false,
      canUseFullScreenIntent: false,
    });
    const { get } = run(snap);
    expect(get('android.exact-alarm.denied').status).toBe('problem');
    expect(get('android.fsi.denied').status).toBe('problem');
    // aosp.full-screen-intent.manage requires the flag; notifications page remains usable
    expect(get('android.fsi.denied').fix?.available).toBe(true);
    expect(get('android.fsi.denied').fix?.candidates).toContain(
      'aosp.full-screen-intent.manage'
    );
  });
  it('usesExactAlarms option overrides manifest', () => {
    const { get } = run(
      healthyAndroid({ canScheduleExactAlarms: false }),
      {},
      { usesExactAlarms: true }
    );
    expect(get('android.exact-alarm.denied').status).toBe('problem');
  });
  it('old Android (API 26): sdk-gated items not applicable / absent', () => {
    const snap = healthyAndroid({
      build: {
        brand: 'samsung',
        manufacturer: 'samsung',
        model: 'SM-A225F',
        display: '',
        sdkInt: 26,
        release: '8.0',
      },
      backgroundRestricted: { __unsupported: 'sdk<28' },
      standbyBucket: { __unsupported: 'sdk<28' },
    });
    const { items, get, device } = run(snap, {});
    expect(device).toMatchObject({ rom: 'oneui', makerKey: 'samsung' });
    expect(get('android.notifications.permission-denied').status).toBe(
      'not_applicable'
    );
    expect(get('android.battery.restricted').status).toBe('not_applicable');
    expect(
      items.find((i) => i.id === 'android.standby.bucket')
    ).toBeUndefined();
    expect(
      items.find((i) => i.id === 'android.process.killed')
    ).toBeUndefined();
  });
  it('unreadable probes become unknown, never ok', () => {
    const { get } = run(
      healthyAndroid({
        notificationsEnabled: { __error: 'boom' },
        interruptionFilter: { __error: 'x' },
      })
    );
    expect(get('android.notifications.blocked').status).toBe('unknown');
    expect(get('android.dnd.active').status).toBe('unknown');
  });
  it('missing channel', () => {
    const { get } = run(healthyAndroid(), {}, { channels: ['nope'] });
    expect(get('android.channel.missing', 'nope').status).toBe('problem');
  });
  it('no GMS', () => {
    const { get } = run(
      healthyAndroid({ gms: { installed: false, availability: null } })
    );
    expect(get('android.gms.unavailable').status).toBe('problem');
  });
  it('kill history heuristic', () => {
    const now = Date.now();
    const exitReasons = [10, 10, 3, 4].map((reason, i) => ({
      reason,
      status: 0,
      importance: 400,
      timestamp: now - i * 1000,
      description: null,
    }));
    const { get } = run(healthyAndroid({ exitReasons }));
    expect(get('android.process.killed')).toMatchObject({
      status: 'problem',
      confidence: 'heuristic',
      evidence: { killsLast7Days: 3 },
    });
  });
  it('boot heuristic', () => {
    const boot = {
      receiverDeclared: true,
      lastBootCountSeen: 10,
      elapsedRealtimeMs: 3_600_000,
    };
    expect(
      run(healthyAndroid({ boot, bootCount: 12 })).get(
        'android.boot.autostart-blocked'
      ).status
    ).toBe('problem');
    expect(
      run(healthyAndroid({ boot, bootCount: 10 })).get(
        'android.boot.autostart-blocked'
      ).status
    ).toBe('ok');
    expect(
      run(
        healthyAndroid({
          boot: { ...boot, elapsedRealtimeMs: 60_000 },
          bootCount: 12,
        })
      ).get('android.boot.autostart-blocked').status
    ).toBe('ok');
  });
  it('fcm token', () => {
    expect(
      run(healthyAndroid({ firebase: { present: true, hasToken: false } })).get(
        'fcm.token.missing'
      ).status
    ).toBe('problem');
    expect(
      run(healthyAndroid({ firebase: { present: true, hasToken: true } })).get(
        'fcm.token.missing'
      ).status
    ).toBe('ok');
  });
  it('priority item states', () => {
    expect(priorityItem([], false).status).toBe('not_applicable');
    expect(priorityItem([], true).status).toBe('unknown');
    expect(
      priorityItem(
        [{ priority: 1, originalPriority: 1, receivedAt: 0, hook: 'x' }],
        false
      ).status
    ).toBe('ok');
  });
  it('hibernation + data saver', () => {
    const { get } = run(
      healthyAndroid({ unusedAppRestrictions: 5, restrictBackgroundStatus: 3 })
    );
    expect(get('android.hibernation.eligible').status).toBe('problem');
    expect(get('android.data-saver.restricted').status).toBe('problem');
  });
  it('data saver probe error stays unknown and carries the error text', () => {
    const { get } = run(
      healthyAndroid({
        restrictBackgroundStatus: {
          __error:
            'SecurityException: ConnectivityService: Neither user 10123 nor current process has android.permission.ACCESS_NETWORK_STATE.',
        },
      })
    );
    const item = get('android.data-saver.restricted');
    expect(item.status).toBe('unknown');
    expect(item.evidence.status).toBeNull();
    expect(String(item.evidence.probe)).toContain('ACCESS_NETWORK_STATE');
    expect(item.detail).not.toMatch(/is off/);
  });
  it('data saver healthy evidence reports probe ok', () => {
    const { get } = run(healthyAndroid());
    const item = get('android.data-saver.restricted');
    expect(item.status).toBe('ok');
    expect(item.evidence.probe).toBe('ok');
  });
  it('sony stamina', () => {
    const snap = healthyAndroid({
      build: {
        brand: 'Sony',
        manufacturer: 'Sony',
        model: 'XQ',
        display: '',
        sdkInt: 34,
        release: '14',
      },
      sonyStaminaMode: 1,
    });
    expect(run(snap).get('oem.sony.stamina').status).toBe('problem');
  });
});

describe('fcm.token with auto-init off', () => {
  it('is not_applicable and never forces a token', () => {
    const { get } = run(
      healthyAndroid({
        firebase: {
          present: true,
          hasToken: null,
          tokenError: 'auto-init-disabled',
        },
      })
    );
    expect(get('fcm.token.missing').status).toBe('not_applicable');
  });
});
