/**
 * useDiagnosis(): overlapping fixes and the post-fix refresh.
 */
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { __setNativeModuleForTests } from '../native';
import { useDiagnosis } from '../hooks/useDiagnosis';
import { fakeNative } from './fixtures/nativeMock';
import { healthyAndroid } from './fixtures/snapshots';
import { setPlatform } from './helpers';
import seed from './fixtures/dataset.seed.json';
import type { OemDataset } from 'android-oem-settings';

const dataset = seed as unknown as OemDataset;

let listeners: ((s: AppStateStatus) => void)[] = [];

beforeEach(() => {
  setPlatform('android');
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _t: string,
    cb: (s: AppStateStatus) => void
  ) => {
    listeners.push(cb);
    return {
      remove: () => {
        listeners = listeners.filter((l) => l !== cb);
      },
    };
  }) as never);
});

afterEach(() => {
  jest.restoreAllMocks();
  __setNativeModuleForTests(undefined);
});

const emit = (s: AppStateStatus) => listeners.slice().forEach((l) => l(s));

describe('useDiagnosis', () => {
  it('fix() with a re-check does not run a second full diagnose', async () => {
    const n = fakeNative({
      android: () => healthyAndroid({ backgroundRestricted: true }),
    });
    __setNativeModuleForTests(n);
    const { result } = await renderHook(() =>
      useDiagnosis({ dataset, refreshOnForeground: false })
    );
    await waitFor(() => expect(result.current.report).not.toBeNull());
    const before = (n.getAndroidSnapshot as jest.Mock).mock.calls.length;
    let p!: Promise<unknown>;
    await act(async () => {
      p = result.current.fix('android.battery.restricted', {
        recheckTimeoutMs: 1,
      });
      await p;
    });
    // fix() re-checks once; the hook reuses that report.
    expect((n.getAndroidSnapshot as jest.Mock).mock.calls.length).toBe(
      before + 1
    );
    expect(result.current.report).not.toBeNull();
    expect(result.current.fixing).toBeNull();
  });

  it('overlapping fixes: the foreground refresh stays suppressed until the last one ends', async () => {
    const n = fakeNative({
      android: () => healthyAndroid({ backgroundRestricted: true }),
    });
    __setNativeModuleForTests(n);
    const { result } = await renderHook(() => useDiagnosis({ dataset }));
    await waitFor(() => expect(result.current.report).not.toBeNull());

    // Fix A waits for the user to come back (long timeout); fix B has no re-check.
    let a!: Promise<unknown>;
    await act(async () => {
      a = result.current.fix('android.battery.restricted', {
        recheckTimeoutMs: 60000,
      });
      await result.current.fix('android.battery.optimized', {
        recheck: false,
      });
    });
    const calls = (n.getAndroidSnapshot as jest.Mock).mock.calls.length;
    // App returns to the foreground: fix A's own re-check runs; the hook's
    // foreground refresh must NOT also run while A is still pending.
    await act(async () => {
      emit('background');
      emit('active');
      await a;
    });
    // A's re-check = +1 snapshot; a leaked foreground refresh would be +2.
    expect((n.getAndroidSnapshot as jest.Mock).mock.calls.length).toBe(
      calls + 1
    );
  });
});
