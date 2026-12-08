import {
  configureTelemetry,
  emitTelemetry,
  flushTelemetry,
} from '../telemetry';
import { recordExpoNotification, recordRemoteMessage } from '../adapters/fcm';
import { __setNativeModuleForTests } from '../native';
import { LIBRARY_VERSION } from '../version';
import { BUNDLED_PUBLIC_KEYS } from '../dataset/publicKeys';
import * as api from '../index';
import * as mock from '../mock';
import { fakeNative } from './fixtures/nativeMock';
import { setPlatform } from './helpers';

const ev = {
  type: 'fix-attempt' as const,
  intentId: 'xiaomi.autostart.securitycenter',
  makerKey: 'xiaomi',
  rom: 'hyperos',
  romVersion: '2.0',
  sdk: 34,
  outcome: 'opened' as const,
  datasetVersion: '0.1.0',
  libraryVersion: '0.1.0',
};

describe('telemetry (opt-in only)', () => {
  it('does nothing by default', async () => {
    const f = jest.fn();
    (global as unknown as { fetch: unknown }).fetch = f;
    configureTelemetry(null);
    emitTelemetry(ev);
    expect(await flushTelemetry()).toBe(0);
    expect(f).not.toHaveBeenCalled();
  });
  it('callback + endpoint', async () => {
    const onEvent = jest.fn();
    const f = jest.fn(async () => ({ ok: true }));
    (global as unknown as { fetch: unknown }).fetch = f;
    configureTelemetry({
      endpoint: 'https://t.example/ev',
      onEvent,
      headers: { Authorization: 'x' },
    });
    emitTelemetry(ev);
    expect(onEvent).toHaveBeenCalledWith(ev);
    expect(await flushTelemetry()).toBe(1);
    const body = JSON.parse(
      (f.mock.calls[0] as unknown as [string, { body: string }])[1].body
    );
    expect(body).toEqual([ev]);
    expect(Object.keys(body[0]).sort()).toEqual(Object.keys(ev).sort()); // no extra fields
    configureTelemetry(null);
  });
});

describe('FCM adapters', () => {
  afterEach(() => __setNativeModuleForTests(undefined));
  it('RNFB message', () => {
    setPlatform('android');
    const n = fakeNative({});
    __setNativeModuleForTests(n);
    expect(
      recordRemoteMessage({
        messageId: 'm1',
        priority: 2,
        originalPriority: 1,
        sentTime: 5,
      })
    ).toBe(true);
    expect(n.recorded[0]).toMatchObject({
      messageId: 'm1',
      priority: 2,
      originalPriority: 1,
      hook: 'rnfb',
    });
    expect(recordRemoteMessage({ messageId: 'm2' })).toBe(false);
  });
  it('Expo notification', () => {
    setPlatform('android');
    const n = fakeNative({});
    __setNativeModuleForTests(n);
    const ok = recordExpoNotification({
      request: {
        trigger: {
          type: 'push',
          remoteMessage: {
            messageId: 'x',
            priority: 1,
            originalPriority: 1,
            sentTime: 1,
          },
        },
      },
    });
    expect(ok).toBe(true);
    expect(n.recorded[0]).toMatchObject({ hook: 'expo' });
    expect(
      recordExpoNotification({ request: { trigger: { type: 'date' } } })
    ).toBe(false);
  });
  it('no-op on iOS', () => {
    setPlatform('ios');
    __setNativeModuleForTests(fakeNative({}));
    expect(recordRemoteMessage({ priority: 1, originalPriority: 1 })).toBe(
      false
    );
  });
});

describe('package', () => {
  it('version matches package.json', () => {
    expect(LIBRARY_VERSION).toBe(require('../../package.json').version);
  });
  it('no private key material, public key map is a placeholder or valid', () => {
    for (const v of Object.values(BUNDLED_PUBLIC_KEYS)) {
      expect(Buffer.from(v, 'base64')).toHaveLength(32);
    }
  });
  it('mock exports every runtime function of the real API', () => {
    const fns = Object.entries(api)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => k)
      .filter(
        (k) =>
          !/^[A-Z]/.test(k) &&
          ![
            'compareItems',
            'rankItem',
            'resolveWeights',
            'scoreItems',
            'shiftSeverity',
            'weightFor',
            'itemKey',
            'getDataset',
            'getBundledDataset',
          ].includes(k)
      );
    for (const k of fns) {
      expect(typeof (mock as Record<string, unknown>)[k]).toBe('function');
    }
  });
});

describe('probe registry', () => {
  it('merges registered probes with per-call probes, per-call wins, unregister works', () => {
    const {
      registerProbe,
      getRegisteredProbes,
      resolveProbes,
    } = require('../probes');
    const a = { id: 'probe.a', platforms: ['android'], run: async () => [] };
    const a2 = { id: 'probe.a', platforms: ['android'], run: async () => [] };
    const b = { id: 'probe.b', platforms: ['ios'], run: async () => [] };
    const off = registerProbe(a);
    registerProbe(b)();
    expect(getRegisteredProbes()).toEqual([a]);
    expect(resolveProbes([a2])).toEqual([a2]);
    off();
    expect(getRegisteredProbes()).toEqual([]);
  });
});
