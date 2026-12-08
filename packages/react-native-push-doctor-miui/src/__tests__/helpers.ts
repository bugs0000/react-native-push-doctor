/* Loads the package with a mocked `react-native` (Platform + TurboModuleRegistry). */
export type NativeMock = {
  getRomInfo: jest.Mock;
  getAutostartState: jest.Mock;
  getBatterySaverState: jest.Mock;
  openSettings: jest.Mock;
};

export function makeNative(overrides: Partial<NativeMock> = {}): NativeMock {
  return {
    getRomInfo: jest.fn().mockResolvedValue({
      rom: 'hyperos',
      isXiaomiFamily: true,
      manufacturer: 'Xiaomi',
      brand: 'Redmi',
      versionName: 'OS2.0',
      versionCode: '2',
      incremental: 'OS2.0.6.0.VNACNXM',
      majorVersion: 2,
      region: 'global',
      miuiOptimization: true,
      sdkInt: 35,
      evidence: ['ro.mi.os.version.name=OS2.0'],
    }),
    getAutostartState: jest.fn().mockResolvedValue({
      status: 'enabled',
      method: 'appops',
      raw: 0,
      rom: 'hyperos',
      romVersion: 'OS2.0',
      attempts: [
        {
          method: 'appops',
          status: 'enabled',
          outcome: 'ok',
          raw: 0,
          detail: 'op=10008(default)',
        },
      ],
      evidence: ['appops: ok raw=0'],
    }),
    getBatterySaverState: jest.fn().mockResolvedValue({
      status: 'unknown',
      confidence: 'unknown',
      method: null,
      rom: 'hyperos',
      isIgnoringBatteryOptimizations: false,
      isBackgroundRestricted: false,
      standbyBucket: 10,
      evidence: ['not readable'],
    }),
    openSettings: jest.fn().mockResolvedValue({
      opened: true,
      openedId: 'miui.autostart.management',
      target: 'autostart',
      attempts: [
        { id: 'miui.autostart.management', outcome: 'opened', detail: '' },
      ],
      evidence: [],
    }),
    ...overrides,
  };
}

export function load(opts: { os?: string; native?: NativeMock | null } = {}) {
  const os = opts.os ?? 'android';
  const native = opts.native === undefined ? makeNative() : opts.native;
  let mod: typeof import('../index') | undefined;
  jest.isolateModules(() => {
    jest.doMock(
      'react-native',
      () => ({
        Platform: { OS: os },
        TurboModuleRegistry: {
          get: jest.fn((name: string) =>
            name === 'PushDoctorMiui' ? native : null
          ),
          getEnforcing: jest.fn(() => {
            throw new Error('getEnforcing must not be used');
          }),
        },
      }),
      { virtual: true }
    );
    mod = require('../index');
  });
  return { mod: mod!, native };
}
