import type { Spec } from '../../specs/NativePushDoctor';

export interface FakeNative extends Spec {
  cache: Map<string, string>;
  opened: object[][];
  recorded: object[];
}

export function fakeNative(opts: {
  android?: () => object;
  ios?: () => object;
  props?: Record<string, string>;
  openedIndex?: (intents: object[]) => number;
  permission?: string;
  restricted?: () => Promise<object>;
}): FakeNative {
  const cache = new Map<string, string>();
  const opened: object[][] = [];
  const recorded: object[] = [];
  const m: FakeNative = {
    cache,
    opened,
    recorded,
    getConstants: undefined as never,
    getAndroidSnapshot: jest.fn(async () =>
      opts.android ? opts.android() : {}
    ),
    getIosSnapshot: jest.fn(async () => (opts.ios ? opts.ios() : {})),
    getSystemProperties: jest.fn(async () => opts.props ?? {}),
    openIntents: jest.fn(async (intents: object[]) => {
      opened.push(intents);
      const idx = opts.openedIndex ? opts.openedIndex(intents) : 0;
      return {
        openedIndex: idx,
        attempts: intents
          .slice(0, idx < 0 ? intents.length : idx + 1)
          .map((_, i) => ({
            index: i,
            outcome: i === idx ? 'opened' : 'not-found',
            ...(i === idx ? {} : { error: 'ActivityNotFoundException' }),
          })),
      };
    }),
    requestNotificationPermission: jest.fn(
      async () => opts.permission ?? 'granted'
    ),
    requestIgnoreBatteryOptimizations: jest.fn(
      opts.restricted ??
        (async () =>
          Promise.reject(
            Object.assign(new Error('disabled'), {
              code: 'E_DISABLED_BY_CONFIG',
            })
          ))
    ),
    openIosSettings: jest.fn(async (kind: string) => ({
      opened: true,
      url:
        kind === 'notifications'
          ? 'app-settings:notifications'
          : 'app-settings:',
    })),
    recordRemoteMessage: jest.fn((msg: object) => {
      recorded.push(msg);
    }),
    clearPriorityHistory: jest.fn(async () => undefined),
    readCache: jest.fn(async (k: string) => cache.get(k) ?? null),
    writeCache: jest.fn(async (k: string, v: string) => {
      cache.set(k, v);
    }),
  } as unknown as FakeNative;
  return m;
}
