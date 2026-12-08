import { AppState } from 'react-native';
import { __setNativeModuleForTests } from '../native';
import { attest, diagnose } from '../diagnose';
import { fix, openSettings, waitForReturn } from '../fix';
import { registerProbe } from '../probes';
import type { DiagnosisProbe } from '../contract';
import { fakeNative } from './fixtures/nativeMock';
import {
  healthyAndroid,
  healthyIos,
  HYPEROS_PROPS,
  troubledXiaomi,
} from './fixtures/snapshots';
import { setPlatform } from './helpers';
import seed from './fixtures/dataset.seed.json';
import type { OemDataset } from 'android-oem-settings';

const dataset = seed as unknown as OemDataset;

afterEach(() => {
  __setNativeModuleForTests(undefined);
});

describe('diagnose (android)', () => {
  beforeEach(() => setPlatform('android'));

  it('report shape, sorting, score, counts', async () => {
    __setNativeModuleForTests(
      fakeNative({ android: () => troubledXiaomi(), props: HYPEROS_PROPS })
    );
    const r = await diagnose({
      dataset,
      profile: 'chat',
      channels: ['messages', 'calls'],
    });
    expect(r.schemaVersion).toBe(1);
    expect(r.profile).toBe('chat');
    expect(r.device.rom).toBe('hyperos');
    expect(r.datasetSource).toBe('custom');
    expect(r.items[0]!.status).toBe('problem');
    expect(r.items[0]!.severity).toBe('critical'); // blocked "calls" channel
    expect(r.score).toBeLessThan(60);
    expect(r.counts.problem).toBe(
      r.items.filter((i) => i.status === 'problem').length
    );
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });

  it('profile shifts severity (chat: FCM downgrade medium -> high)', async () => {
    __setNativeModuleForTests(
      fakeNative({ android: () => troubledXiaomi(), props: HYPEROS_PROPS })
    );
    const chat = await diagnose({ dataset, profile: 'chat' });
    const mkt = await diagnose({ dataset, profile: 'marketing' });
    const f = (r: typeof chat) =>
      r.items.find((i) => i.id === 'fcm.priority.downgraded')!.severity;
    expect(f(chat)).toBe('high');
    expect(f(mkt)).toBe('low');
  });

  it('include / exclude / includeHealthy', async () => {
    __setNativeModuleForTests(
      fakeNative({ android: () => troubledXiaomi(), props: HYPEROS_PROPS })
    );
    const inc = await diagnose({ dataset, include: ['android.battery.*'] });
    expect(inc.items.map((i) => i.id).sort()).toEqual(
      [
        'android.battery.optimized',
        'android.battery.restricted',
        'android.battery.saver-on',
        'device.info',
      ].sort()
    );
    const exc = await diagnose({ dataset, exclude: ['oem.*'] });
    expect(exc.items.some((i) => i.id.startsWith('oem.'))).toBe(false);
    const bad = await diagnose({ dataset, includeHealthy: false });
    expect(
      bad.items.every((i) => i.status === 'problem' || i.status === 'unknown')
    ).toBe(true);
  });

  it('probes replace core items with the same key and time out safely', async () => {
    __setNativeModuleForTests(
      fakeNative({ android: () => troubledXiaomi(), props: HYPEROS_PROPS })
    );
    const probe: DiagnosisProbe = {
      id: 'probe.miui.autostart',
      platforms: ['android'],
      run: async (ctx) => {
        expect(ctx.device.makerKey).toBe('xiaomi');
        // additive v1.1: core items before the merge
        expect(
          ctx.items?.find((i) => i.id === 'oem.autostart')?.fix?.kind
        ).toBe('open-settings');
        return [
          {
            id: 'oem.autostart',
            title: 'Autostart is off',
            detail: 'read via probe',
            severity: 'high',
            baseSeverity: 'high',
            status: 'problem',
            confidence: 'likely',
            source: {
              api: 'AppOpsUtils',
              url: 'https://github.com/XomaDev/MIUI-autostart',
              kind: 'probe',
            },
            evidence: {},
            platform: 'android',
          },
        ];
      },
    };
    const slow: DiagnosisProbe = {
      id: 'probe.slow',
      platforms: ['android'],
      run: () => new Promise(() => undefined),
    };
    const r = await diagnose({ dataset, probes: [probe, slow], timeoutMs: 50 });
    const a = r.items.filter((i) => i.id === 'oem.autostart');
    expect(a).toHaveLength(1);
    expect(a[0]!.status).toBe('problem');
    // the same probe through the global registry (no options.probes)
    const off = registerProbe(probe);
    const r2 = await diagnose({ dataset });
    off();
    expect(r2.items.find((i) => i.id === 'oem.autostart')!.status).toBe(
      'problem'
    );
  });

  it('attestations mark unknown items, never flip status', async () => {
    const n = fakeNative({
      android: () => troubledXiaomi(),
      props: HYPEROS_PROPS,
    });
    __setNativeModuleForTests(n);
    const before = await diagnose({ dataset });
    await attest('oem.autostart', true);
    const after = await diagnose({ dataset });
    const a = after.items.find((i) => i.id === 'oem.autostart')!;
    expect(a.status).toBe('unknown');
    expect(a.attested?.value).toBe(true);
    expect(after.score).toBeGreaterThan(before.score);
  });

  it('native module missing -> honest unknown report', async () => {
    __setNativeModuleForTests(null);
    const r = await diagnose({ dataset });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({
      status: 'unknown',
      fix: { unavailableReason: 'native-unavailable' },
    });
  });
});

describe('fix (android)', () => {
  beforeEach(() => setPlatform('android'));

  it('opens OEM candidate first with placeholders filled, ends with generic fallbacks', async () => {
    const n = fakeNative({
      android: () => troubledXiaomi(),
      props: HYPEROS_PROPS,
      openedIndex: () => 1,
    });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('oem.autostart', { recheck: false });
    const intents = n.opened[0] as {
      component?: { package: string };
      action?: string;
      data?: string;
    }[];
    expect(intents[0]!.component!.package).toBe('com.miui.securitycenter');
    const last = intents[intents.length - 1]!;
    expect(last.action).toBe('android.settings.SETTINGS');
    expect(
      intents.some((i) => i.data === 'package:com.pushdoctor.example')
    ).toBe(true);
    expect(r.attempts[0]).toMatchObject({
      outcome: 'not-found',
      error: 'ActivityNotFoundException',
    });
    expect(r.opened).toMatchObject({
      kind: 'oem',
      candidateId: 'xiaomi.manager-home.securitycenter',
    });
    expect(r.stateChanged).toBe('unknown');
  });

  it('reports generic fallback honestly', async () => {
    const n = fakeNative({
      android: () => troubledXiaomi(),
      props: HYPEROS_PROPS,
      openedIndex: (i) => i.length - 1,
    });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('android.battery.optimized', { recheck: false });
    expect(r.opened?.kind).toBe('generic');
  });

  it('restricted candidates are skipped without the flag', async () => {
    const snap = healthyAndroid({
      requestedPermissions: ['android.permission.USE_FULL_SCREEN_INTENT'],
      canUseFullScreenIntent: false,
    });
    const n = fakeNative({ android: () => snap });
    __setNativeModuleForTests(n);
    await diagnose({ dataset, profile: 'calling' });
    const r = await fix('android.fsi.denied', { recheck: false });
    expect(
      r.attempts.find((a) => a.candidateId === 'aosp.full-screen-intent.manage')
    ).toMatchObject({ outcome: 'skipped' });
    expect(r.opened?.candidateId).toBe('aosp.notifications.app');
  });

  it('restricted request falls back to settings when disabled by config', async () => {
    const snap = healthyAndroid({
      ignoringBatteryOptimizations: false,
      restrictedFlags: {
        batteryExemptionRequest: true,
        fullScreenIntent: false,
        exactAlarm: false,
      },
    });
    const n = fakeNative({ android: () => snap });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('android.battery.optimized', { recheck: false });
    expect(n.requestIgnoreBatteryOptimizations).toHaveBeenCalled();
    expect(r.attempts[0]).toMatchObject({
      candidateId: 'aosp.battery-optimization.request',
      outcome: 'skipped',
    });
    expect(r.opened).not.toBeNull();
  });

  it('permission blocked -> opens notification settings', async () => {
    const n = fakeNative({
      android: () =>
        healthyAndroid({
          postNotificationsGranted: false,
          notificationsEnabled: false,
        }),
      permission: 'blocked',
    });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('android.notifications.permission-denied', {
      recheck: false,
    });
    expect(r.opened).toMatchObject({
      candidateId: 'aosp.notifications.app',
      kind: 'aosp',
    });
  });

  it('permission granted -> immediate re-check reports stateChanged', async () => {
    let granted = false;
    const n = fakeNative({
      android: () =>
        healthyAndroid({
          postNotificationsGranted: granted,
          notificationsEnabled: granted,
        }),
      permission: 'granted',
    });
    (n.requestNotificationPermission as jest.Mock).mockImplementation(
      async () => {
        granted = true;
        return 'granted';
      }
    );
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('android.notifications.permission-denied');
    expect(r.opened?.kind).toBe('permission-dialog');
    expect(r.stateChanged).toBe(true);
    expect(r.after?.status).toBe('ok');
  });

  it('re-checks after the user returns (AppState background -> active)', async () => {
    let restricted = true;
    const n = fakeNative({
      android: () =>
        healthyAndroid({
          backgroundRestricted: restricted,
          ignoringBatteryOptimizations: false,
        }),
    });
    __setNativeModuleForTests(n);
    const listeners: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _: string,
      cb: (s: string) => void
    ) => {
      listeners.push(cb);
      return { remove: () => undefined };
    }) as never);
    await diagnose({ dataset });
    const p = fix('android.battery.restricted', { recheckTimeoutMs: 5000 });
    await new Promise((r) => setTimeout(r, 10));
    restricted = false;
    listeners.forEach((l) => l('background'));
    listeners.forEach((l) => l('active'));
    const r = await p;
    expect(r.stateChanged).toBe(true);
    expect(r.before.status).toBe('problem');
    expect(r.after?.status).toBe('ok');
    spy.mockRestore();
  });

  it('manual fixes do not open anything', async () => {
    __setNativeModuleForTests(
      fakeNative({ android: () => healthyAndroid({ standbyBucket: 45 }) })
    );
    await diagnose({ dataset });
    const r = await fix('android.standby.bucket');
    expect(r.opened).toBeNull();
  });

  it('unknown id throws', async () => {
    __setNativeModuleForTests(fakeNative({ android: () => healthyAndroid() }));
    await diagnose({ dataset });
    await expect(fix('nope.nope')).rejects.toMatchObject({
      code: 'E_UNKNOWN_ITEM',
    });
  });

  it('openSettings(purpose)', async () => {
    const n = fakeNative({
      android: () => troubledXiaomi(),
      props: HYPEROS_PROPS,
    });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await openSettings('autostart');
    expect(r.opened?.candidateId).toBe('xiaomi.autostart.securitycenter');
  });

  it('waitForReturn times out', async () => {
    await expect(waitForReturn(10)).resolves.toBe(false);
  });
});

describe('diagnose + fix (ios)', () => {
  beforeEach(() => setPlatform('ios'));
  it('ios report + open notification settings', async () => {
    const n = fakeNative({
      ios: () =>
        healthyIos({
          settings: {
            ...(healthyIos().settings as object),
            authorizationStatus: 1,
          } as never,
        }),
    });
    __setNativeModuleForTests(n);
    const r = await diagnose({ dataset });
    expect(r.device).toMatchObject({
      platform: 'ios',
      rom: 'ios',
      sdkInt: null,
    });
    expect(r.items[0]!.id).toBe('ios.notifications.denied');
    const f = await fix(r.items[0]!, { recheck: false });
    expect(n.openIosSettings).toHaveBeenCalledWith('notifications');
    expect(f.opened?.kind).toBe('ios-settings');
  });
});
