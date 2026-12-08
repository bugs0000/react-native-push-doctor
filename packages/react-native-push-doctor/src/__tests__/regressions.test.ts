/**
 * Regression tests for review findings. Each test failed before its fix.
 */
import { __setNativeModuleForTests } from '../native';
import { diagnose } from '../diagnose';
import { fix } from '../fix';
import { registerProbe } from '../probes';
import type { DiagnosisItem, DiagnosisProbe, FixResult } from '../contract';
import { fakeNative } from './fixtures/nativeMock';
import {
  healthyAndroid,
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

beforeEach(() => setPlatform('android'));

describe('openIntents with nothing opened', () => {
  it('a null openedIndex (Kotlin wrote null) is not "opened"', async () => {
    const n = fakeNative({
      android: () => troubledXiaomi(),
      props: HYPEROS_PROPS,
    });
    (n.openIntents as jest.Mock).mockImplementation(
      async (intents: object[]) => ({
        openedIndex: null,
        attempts: intents.map((_, i) => ({
          index: i,
          outcome: 'not-found',
          error: 'ActivityNotFoundException',
        })),
      })
    );
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('oem.autostart', { recheck: false });
    expect(r.opened).toBeNull();
    expect(r.attempts.every((a) => a.outcome !== 'opened')).toBe(true);
  });

  it('-1 (the spec value) is not "opened" either', async () => {
    const n = fakeNative({
      android: () => troubledXiaomi(),
      props: HYPEROS_PROPS,
      openedIndex: () => -1,
    });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('oem.autostart', { recheck: false });
    expect(r.opened).toBeNull();
  });
});

describe('diagnose never throws for device state', () => {
  it('a rejected native snapshot becomes an honest unknown report', async () => {
    const n = fakeNative({});
    (n.getAndroidSnapshot as jest.Mock).mockRejectedValue(
      Object.assign(new Error('boom'), { code: 'E_SNAPSHOT' })
    );
    __setNativeModuleForTests(n);
    const r = await diagnose({ dataset });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ id: 'device.info', status: 'unknown' });
    expect(r.items[0]!.detail).toContain('boom');
  });

  it('a probe whose run() throws synchronously is ignored', async () => {
    __setNativeModuleForTests(fakeNative({ android: () => healthyAndroid() }));
    const bad: DiagnosisProbe = {
      id: 'custom.sync-throw',
      platforms: ['android'],
      run: (() => {
        throw new Error('sync');
      }) as unknown as DiagnosisProbe['run'],
    };
    const r = await diagnose({ dataset, probes: [bad] });
    expect(r.items.length).toBeGreaterThan(5);
  });
});

describe('probe-owned fixers are routed by the probe that emitted the item', () => {
  it('a probe that replaces a core id (oem.autostart) gets its own fix()', async () => {
    __setNativeModuleForTests(
      fakeNative({ android: () => troubledXiaomi(), props: HYPEROS_PROPS })
    );
    const custom: FixResult = {
      itemId: 'oem.autostart',
      opened: null,
      attempts: [],
      stateChanged: true,
      before: undefined as unknown as DiagnosisItem,
      durationMs: 0,
    };
    const fixer = jest.fn(async () => custom);
    const probe: DiagnosisProbe = {
      id: 'probe.miui.autostart',
      platforms: ['android'],
      async run(ctx) {
        const core = ctx.items!.find((i) => i.id === 'oem.autostart')!;
        return [{ ...core, status: 'problem', confidence: 'certain' }];
      },
      fix: fixer,
    };
    await diagnose({ dataset, probes: [probe] });
    const r = await fix('oem.autostart', { recheck: false });
    expect(fixer).toHaveBeenCalled();
    expect(r).toBe(custom);
  });

  it('does not route an item to a probe whose id is only a string prefix', async () => {
    __setNativeModuleForTests(fakeNative({ android: () => healthyAndroid() }));
    const fixer = jest.fn(async () => null);
    const unregister = registerProbe({
      id: 'custom.a',
      platforms: ['android'],
      async run() {
        return [];
      },
      fix: fixer,
    });
    const other: DiagnosisProbe = {
      id: 'custom.ab-owner',
      platforms: ['android'],
      async run() {
        return [
          {
            id: 'custom.ab',
            title: 't',
            detail: 'd',
            severity: 'low',
            baseSeverity: 'low',
            status: 'problem',
            confidence: 'certain',
            source: { api: 'x', url: 'https://example.com' },
            evidence: {},
            platform: 'android',
          },
        ];
      },
    };
    try {
      await diagnose({ dataset, probes: [other] });
      await fix('custom.ab', { recheck: false });
      expect(fixer).not.toHaveBeenCalled();
    } finally {
      unregister();
    }
  });
});

describe('stateChanged is only claimed when both readings are known', () => {
  it('problem -> unknown is "unknown", not true', async () => {
    let call = 0;
    const n = fakeNative({
      android: () =>
        call++ === 0
          ? healthyAndroid({ backgroundRestricted: true })
          : healthyAndroid({
              backgroundRestricted: { __error: 'SecurityException' },
            }),
    });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    const r = await fix('android.battery.restricted', {
      recheckTimeoutMs: 1,
    });
    expect(r.before.status).toBe('problem');
    expect(r.after?.status).toBe('unknown');
    expect(r.stateChanged).toBe('unknown');
  });
});

describe('iOS authorization options (all options)', () => {
  it('requestNotificationPermission() passes the chosen iOS options', async () => {
    setPlatform('ios');
    const n = fakeNative({ permission: 'granted' });
    __setNativeModuleForTests(n);
    const { requestNotificationPermission } = await import('../index');
    await expect(
      requestNotificationPermission({ ios: ['alert', 'criticalAlert'] })
    ).resolves.toBe('granted');
    expect(n.requestNotificationPermission).toHaveBeenCalledWith([
      'alert',
      'criticalAlert',
    ]);
  });
  it('fix() uses FixOptions.iosPermissionOptions', async () => {
    setPlatform('ios');
    const { healthyIos } = await import('./fixtures/snapshots');
    const n = fakeNative({
      ios: () =>
        healthyIos({
          settings: {
            ...(healthyIos().settings as object),
            authorizationStatus: 0,
          } as never,
        }),
    });
    __setNativeModuleForTests(n);
    await diagnose({ dataset });
    await fix('ios.notifications.not-determined', {
      recheck: false,
      iosPermissionOptions: ['alert', 'sound', 'provisional'],
    });
    expect(n.requestNotificationPermission).toHaveBeenCalledWith([
      'alert',
      'sound',
      'provisional',
    ]);
  });
});
