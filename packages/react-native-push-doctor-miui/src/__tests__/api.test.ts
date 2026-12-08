import { load, makeNative } from './helpers';

describe('getMiuiAutostartState', () => {
  it('passes through enabled with heuristic confidence and probe source', async () => {
    const { mod, native } = load();
    const s = await mod.getMiuiAutostartState();
    expect(s.status).toBe('enabled');
    expect(s.confidence).toBe('heuristic');
    expect(s.source).toBe('probe');
    expect(s.method).toBe('appops');
    expect(s.raw).toBe(0);
    expect(s.attempts[0]?.outcome).toBe('ok');
    // defaults: bypass OFF, no cross-check, all rungs in order
    expect(native!.getAutostartState).toHaveBeenCalledWith(false, false, [
      'appops',
      'appOpsUtils',
      'hiddenApiBypassScoped',
    ]);
  });

  it('maps disabled', async () => {
    const native = makeNative({
      getAutostartState: jest.fn().mockResolvedValue({
        status: 'disabled',
        method: 'appOpsUtils',
        raw: 1,
        rom: 'miui',
      }),
    });
    const { mod } = load({ native });
    const s = await mod.getMiuiAutostartState();
    expect(s).toMatchObject({
      status: 'disabled',
      method: 'appOpsUtils',
      raw: 1,
      rom: 'miui',
      confidence: 'heuristic',
    });
  });

  it('forwards opt-in flags and filters unknown method names', async () => {
    const { mod, native } = load();
    await mod.getMiuiAutostartState({
      allowHiddenApiBypass: true,
      crossCheck: true,
      methods: ['appOpsUtils', 'bogus' as never],
    });
    expect(native!.getAutostartState).toHaveBeenCalledWith(true, true, [
      'appOpsUtils',
    ]);
  });

  it('unknown status never carries a method or raw value', async () => {
    const native = makeNative({
      getAutostartState: jest.fn().mockResolvedValue({
        status: 'unknown',
        method: 'appops',
        raw: 3,
        evidence: ['appops: unexpected_value raw=3'],
      }),
    });
    const { mod } = load({ native });
    const s = await mod.getMiuiAutostartState();
    expect(s).toMatchObject({
      status: 'unknown',
      method: null,
      raw: null,
      confidence: null,
    });
    expect(s.evidence).toEqual(['appops: unexpected_value raw=3']);
  });

  it('garbage from native becomes unknown (never trusts the map)', async () => {
    for (const garbage of [
      null,
      undefined,
      42,
      'x',
      [],
      { status: 'ENABLED' },
      { status: true },
    ]) {
      const native = makeNative({
        getAutostartState: jest.fn().mockResolvedValue(garbage),
      });
      const { mod } = load({ native });
      const s = await mod.getMiuiAutostartState();
      expect(s.status).toBe('unknown');
      expect(s.confidence).toBeNull();
      expect(Array.isArray(s.evidence)).toBe(true);
    }
  });

  it('native rejection becomes unknown with evidence (never throws)', async () => {
    const native = makeNative({
      getAutostartState: jest.fn().mockRejectedValue(new Error('boom')),
    });
    const { mod } = load({ native });
    const s = await mod.getMiuiAutostartState();
    expect(s.status).toBe('unknown');
    expect(s.evidence.join(' ')).toContain('boom');
  });

  it('missing native module -> unknown, no throw', async () => {
    const { mod } = load({ native: null });
    const s = await mod.getMiuiAutostartState();
    expect(s.status).toBe('unknown');
    expect(s.evidence[0]).toContain('native module PushDoctorMiui not found');
  });

  it('iOS -> not_applicable without touching native', async () => {
    const { mod, native } = load({ os: 'ios' });
    const s = await mod.getMiuiAutostartState();
    expect(s.status).toBe('not_applicable');
    expect(native!.getAutostartState).not.toHaveBeenCalled();
  });
});

describe('getMiuiRomInfo', () => {
  it('normalises HyperOS info', async () => {
    const { mod } = load();
    const r = await mod.getMiuiRomInfo();
    expect(r).toMatchObject({
      rom: 'hyperos',
      versionName: 'OS2.0',
      majorVersion: 2,
      region: 'global',
      miuiOptimization: true,
    });
  });
  it('iOS -> not_xiaomi', async () => {
    const { mod } = load({ os: 'ios' });
    expect((await mod.getMiuiRomInfo()).rom).toBe('not_xiaomi');
  });
  it('rejection -> unknown rom', async () => {
    const native = makeNative({
      getRomInfo: jest.fn().mockRejectedValue(new Error('x')),
    });
    const { mod } = load({ native });
    expect((await mod.getMiuiRomInfo()).rom).toBe('unknown');
  });
});

describe('getMiuiBatterySaverState', () => {
  it('keeps api confidence for restricted', async () => {
    const native = makeNative({
      getBatterySaverState: jest.fn().mockResolvedValue({
        status: 'restricted',
        confidence: 'certain',
        method: 'isBackgroundRestricted',
        isBackgroundRestricted: true,
      }),
    });
    const { mod } = load({ native });
    expect(await mod.getMiuiBatterySaverState()).toMatchObject({
      status: 'restricted',
      confidence: 'certain',
      isBackgroundRestricted: true,
    });
  });
  it('unknown always has null confidence; foreign confidence strings are dropped', async () => {
    let native = makeNative({
      getBatterySaverState: jest
        .fn()
        .mockResolvedValue({ status: 'unknown', confidence: 'certain' }),
    });
    expect(
      (await load({ native }).mod.getMiuiBatterySaverState()).confidence
    ).toBeNull();
    native = makeNative({
      getBatterySaverState: jest
        .fn()
        .mockResolvedValue({ status: 'no_restrictions', confidence: 'api' }),
    });
    expect(
      (await load({ native }).mod.getMiuiBatterySaverState()).confidence
    ).toBeNull();
  });
  it('iOS -> not_applicable', async () => {
    const { mod } = load({ os: 'ios' });
    expect((await mod.getMiuiBatterySaverState()).status).toBe(
      'not_applicable'
    );
  });
});

describe('openMiuiSettings', () => {
  it('sends sanitised custom candidates first and includes defaults by default', async () => {
    const { mod, native } = load();
    const res = await mod.openMiuiAutostartSettings({
      candidates: [
        { id: 'dataset.1', package: 'com.miui.securitycenter', className: 'X' },
        { id: 'bad' } as never,
        null as never,
      ],
    });
    expect(res.opened).toBe(true);
    expect(res.openedId).toBe('miui.autostart.management');
    const [target, json, includeDefaults] = native!.openSettings.mock.calls[0];
    expect(target).toBe('autostart');
    expect(JSON.parse(json)).toEqual([
      { id: 'dataset.1', package: 'com.miui.securitycenter', className: 'X' },
    ]);
    expect(includeDefaults).toBe(true);
  });
  it('includeDefaults=false is forwarded', async () => {
    const { mod, native } = load();
    await mod.openMiuiBatterySaverSettings({ includeDefaults: false });
    expect(native!.openSettings).toHaveBeenCalledWith(
      'batterySaver',
      '[]',
      false
    );
  });
  it('rejection -> opened=false', async () => {
    const native = makeNative({
      openSettings: jest.fn().mockRejectedValue(new Error('nope')),
    });
    const { mod } = load({ native });
    const r = await mod.openMiuiSettings('autostart');
    expect(r.opened).toBe(false);
    expect(r.evidence[0]).toContain('nope');
  });
  it('iOS -> opened=false without native call', async () => {
    const { mod, native } = load({ os: 'ios' });
    expect((await mod.openMiuiSettings('autostart')).opened).toBe(false);
    expect(native!.openSettings).not.toHaveBeenCalled();
  });
});
