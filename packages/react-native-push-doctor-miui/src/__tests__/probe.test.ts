import { dataset as realDataset, selectCandidates } from 'android-oem-settings';
import type {
  DeviceInfo,
  ProbeContext,
} from 'react-native-push-doctor/contract';
import {
  STATUSES,
  SEVERITIES,
  CONFIDENCES,
} from 'react-native-push-doctor/contract';
import { load, makeNative } from './helpers';

function ctx(
  device: Partial<DeviceInfo> = {},
  profile?: ProbeContext['profile']
): ProbeContext {
  return {
    device: {
      platform: 'android',
      manufacturer: 'Xiaomi',
      brand: 'Redmi',
      model: 'Note 13',
      rom: 'hyperos',
      romName: 'HyperOS',
      romVersion: '2.0',
      sdkInt: 35,
      osVersion: '15',
      region: 'global',
      makerKey: 'xiaomi',
      makerName: 'Xiaomi',
      aggressiveness: 5,
      ...device,
    },
    dataset: realDataset,
    profile,
    appId: 'com.example.app',
  };
}

const disabled = () =>
  makeNative({
    getAutostartState: jest.fn().mockResolvedValue({
      status: 'disabled',
      method: 'appops',
      raw: 1,
      rom: 'hyperos',
      romVersion: 'OS2.0',
      attempts: [
        {
          method: 'appops',
          status: 'disabled',
          outcome: 'ok',
          raw: 1,
          detail: '',
        },
      ],
      evidence: ['appops: ok raw=1'],
    }),
  });

describe('miuiProbe (frozen DiagnosisProbe contract)', () => {
  it('uses the id from CONTRACT.md §10 and declares android only', () => {
    const { mod } = load();
    const p = mod.miuiProbe();
    expect(p.id).toBe('probe.miui.autostart');
    expect(p.platforms).toEqual(['android']);
  });

  it('enabled -> replaces core oem.autostart with ok / heuristic / probe source', async () => {
    const { mod } = load();
    const items = await mod.miuiProbe().run(ctx());
    expect(items).toHaveLength(1);
    const it0 = items[0]!;
    expect(it0).toMatchObject({
      id: 'oem.autostart',
      status: 'ok',
      confidence: 'heuristic',
      platform: 'android',
      category: 'oem',
    });
    expect(it0.source.kind).toBe('probe');
    expect(it0.source.url).toMatch(/^https:\/\//);
    expect(it0.fix).toBeUndefined();
    expect(it0.evidence.attempts).toEqual(['appops:ok:0']);
  });

  it('disabled -> problem, base high, fix with the SAME dataset candidates core would pick', async () => {
    const { mod } = load({ native: disabled() });
    const c = ctx();
    const [item] = await mod.miuiProbe().run(c);
    expect(item).toMatchObject({
      id: 'oem.autostart',
      status: 'problem',
      baseSeverity: 'high',
      severity: 'high',
    });
    expect(item!.fix).toMatchObject({
      kind: 'open-settings',
      purpose: 'autostart',
      available: true,
    });
    const coreIds = selectCandidates(
      realDataset,
      {
        brand: 'Redmi',
        manufacturer: 'Xiaomi',
        rom: 'hyperos',
        romVersion: '2.0',
        sdkInt: 35,
        region: 'global',
      },
      ['autostart', 'manager-home', 'app-details']
    )
      .filter((s) => !s.candidate.requires)
      .map((s) => s.candidate.id);
    // same set; ours is ordered by purpose like core's settingsFix
    expect(new Set(item!.fix!.candidates)).toEqual(new Set(coreIds));
    expect(item!.fix!.candidates![0]).toBe('xiaomi.autostart.securitycenter');
  });

  it('unknown -> emits nothing by default (core item stays), failure item when asked', async () => {
    const native = makeNative({
      getAutostartState: jest.fn().mockResolvedValue({
        status: 'unknown',
        rom: 'hyperos',
        evidence: ['appOpsUtils: class_not_found'],
      }),
    });
    const { mod } = load({ native });
    expect(await mod.miuiProbe().run(ctx())).toEqual([]);
    const [f] = await mod.miuiProbe({ reportProbeFailures: true }).run(ctx());
    expect(f).toMatchObject({
      id: 'probe.miui.autostart',
      status: 'unknown',
      severity: 'low',
    });
    expect(f!.evidence.notes).toEqual(['appOpsUtils: class_not_found']);
    expect(f!.fix?.purpose).toBe('autostart');
  });

  it('non-MIUI devices -> [] and no native call', async () => {
    const { mod, native } = load();
    for (const rom of ['oneui', 'coloros', 'stock', 'unknown'] as const) {
      expect(
        await mod.miuiProbe().run(
          ctx({
            rom,
            makerKey: 'samsung',
            brand: 'samsung',
            manufacturer: 'samsung',
          })
        )
      ).toEqual([]);
    }
    expect(native!.getAutostartState).not.toHaveBeenCalled();
  });

  it('battery refinement is opt-in and only for readable signals', async () => {
    const native = makeNative({
      getBatterySaverState: jest.fn().mockResolvedValue({
        status: 'restricted',
        confidence: 'certain',
        method: 'isBackgroundRestricted',
        isBackgroundRestricted: true,
      }),
    });
    const { mod } = load({ native });
    expect((await mod.miuiProbe().run(ctx())).map((i) => i.id)).toEqual([
      'oem.autostart',
    ]);
    const items = await mod.miuiProbe({ batterySaver: true }).run(ctx());
    const b = items.find((i) => i.id === 'oem.battery')!;
    expect(b).toMatchObject({
      status: 'problem',
      confidence: 'certain',
      baseSeverity: 'high',
    });
    expect(b.fix?.candidates?.[0]).toBe('xiaomi.battery.hidden-apps-config');
  });

  it('battery unknown -> no oem.battery item (core keeps its own)', async () => {
    const { mod } = load();
    const items = await mod.miuiProbe({ batterySaver: true }).run(ctx());
    expect(items.find((i) => i.id === 'oem.battery')).toBeUndefined();
  });

  it('forwards autostart options to native', async () => {
    const { mod, native } = load();
    await mod
      .miuiProbe({ allowHiddenApiBypass: true, crossCheck: true })
      .run(ctx());
    expect(native!.getAutostartState).toHaveBeenCalledWith(true, true, [
      'appops',
      'appOpsUtils',
      'hiddenApiBypassScoped',
    ]);
  });

  it('every emitted item satisfies the frozen contract enums and Evidence shape', async () => {
    for (const native of [makeNative(), disabled()]) {
      const { mod } = load({ native });
      const items = await mod
        .miuiProbe({ batterySaver: true, reportProbeFailures: true })
        .run(ctx());
      for (const i of items) {
        expect(STATUSES).toContain(i.status);
        expect(SEVERITIES).toContain(i.severity);
        expect(SEVERITIES).toContain(i.baseSeverity);
        expect(CONFIDENCES).toContain(i.confidence);
        expect(typeof i.title).toBe('string');
        expect(typeof i.detail).toBe('string');
        expect(i.source.api.length).toBeGreaterThan(0);
        // Evidence: primitives, arrays of primitives, or flat records (JSON-serialisable)
        expect(JSON.parse(JSON.stringify(i))).toEqual(i);
        for (const v of Object.values(i.evidence)) {
          if (Array.isArray(v))
            v.forEach((x) =>
              expect(['string', 'number', 'boolean']).toContain(typeof x)
            );
          else if (v !== null && typeof v === 'object')
            Object.values(v).forEach((x) =>
              expect(typeof x === 'object' && x !== null).toBe(false)
            );
        }
      }
    }
  });

  it('never throws even if every native call rejects', async () => {
    const boom = jest.fn().mockRejectedValue(new Error('boom'));
    const { mod } = load({
      native: makeNative({
        getRomInfo: boom,
        getAutostartState: boom,
        getBatterySaverState: boom,
        openSettings: boom,
      }),
    });
    await expect(
      mod.miuiProbe({ batterySaver: true }).run(ctx())
    ).resolves.toEqual([]);
    const [f] = await mod.miuiProbe({ reportProbeFailures: true }).run(ctx());
    expect(f!.status).toBe('unknown');
  });

  it('survives a malformed context', async () => {
    const { mod } = load();
    await expect(mod.miuiProbe().run(undefined as never)).resolves.toEqual([]);
    await expect(
      mod.miuiProbe().run({ ...ctx(), dataset: undefined as never })
    ).resolves.toHaveLength(1);
  });

  it('registerMiuiProbe hands the probe to a callback without importing core', () => {
    const { mod } = load();
    const register = jest.fn();
    const p = mod.registerMiuiProbe(register, { crossCheck: true });
    expect(register).toHaveBeenCalledWith(p);
  });
});

describe('datasetFix', () => {
  it('compareVersions', () => {
    const { mod } = load();
    expect(mod.compareVersions('2.0', '1.10')).toBe(1);
    expect(mod.compareVersions('1.0', '1.0.0')).toBe(0);
    expect(mod.compareVersions('1.2', '1.10')).toBe(-1);
  });
  it('no maker match -> only AOSP candidates, never throws', () => {
    const { mod } = load();
    const ids = mod.candidateIds(
      ctx({ brand: 'acme', manufacturer: 'acme', makerKey: null }),
      ['autostart', 'app-details']
    );
    expect(ids).toEqual(['aosp.app-details.package']);
  });
  it('fromDatasetCandidate converts real Xiaomi dataset entries', () => {
    const { mod } = load();
    const xs = realDataset.makers.xiaomi!.candidates;
    const sec = mod.fromDatasetCandidate(
      xs.find((c) => c.id === 'xiaomi.autostart.securitycenter')!
    );
    expect(sec).toMatchObject({
      id: 'xiaomi.autostart.securitycenter',
      package: 'com.miui.securitycenter',
      className: 'com.miui.permcenter.autostart.AutoStartManagementActivity',
    });
    expect(sec!.source).toMatch(/^https:\/\//);
    for (const c of xs) {
      const out = mod.fromDatasetCandidate(c);
      const typed = (c.intent.extras ?? []).some((e) => e.type !== 'string');
      if (typed) expect(out).toBeNull();
      else expect(out && (out.action || out.package)).toBeTruthy();
    }
  });
  it('fromDatasetCandidate: launchPackage -> MAIN/LAUNCHER, typed extras -> null, junk -> null', () => {
    const { mod } = load();
    const base = {
      id: 'x',
      purpose: 'manager-home',
      sources: [],
      verified: [],
    } as never as Parameters<typeof mod.fromDatasetCandidate>[0];
    expect(
      mod.fromDatasetCandidate({
        ...base,
        intent: { launchPackage: 'com.miui.securitycenter' },
      })
    ).toMatchObject({
      action: 'android.intent.action.MAIN',
      package: 'com.miui.securitycenter',
      categories: ['android.intent.category.LAUNCHER'],
    });
    expect(
      mod.fromDatasetCandidate({
        ...base,
        intent: { action: 'a', extras: [{ key: 'k', type: 'int', value: 1 }] },
      })
    ).toBeNull();
    expect(mod.fromDatasetCandidate({ ...base, intent: {} })).toBeNull();
    expect(mod.fromDatasetCandidate(undefined as never)).toBeNull();
  });
});
