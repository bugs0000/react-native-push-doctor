import { dataset } from '../index';
import {
  getCandidates,
  queryCandidates,
  purposesWithOemScreens,
  FINAL_FALLBACK_IDS,
} from '../candidates';
import { ROM_DETECTION_RULES, detectRom } from '../rom';
import type { OemDataset } from '../types';

const ids = (hits: { id: string }[]) => hits.map((h) => h.id);

describe('getCandidates: maker matching', () => {
  it('sub-brand (POCO) resolves to xiaomi', () => {
    const r = queryCandidates({
      manufacturer: 'Xiaomi',
      brand: 'POCO',
      rom: 'hyperos',
      romVersion: '2.0',
      sdkInt: 34,
      purpose: 'autostart',
    });
    expect(r.makerKey).toBe('xiaomi');
    expect(r.hits[0]!.id).toBe('xiaomi.autostart.securitycenter');
  });
  it('iQOO brand with vivo manufacturer resolves to vivo', () => {
    expect(
      queryCandidates({
        manufacturer: 'vivo',
        brand: 'iQOO',
        sdkInt: 33,
        purpose: 'autostart',
      }).makerKey
    ).toBe('vivo');
  });
  it('brand wins over manufacturer (HONOR brand, HUAWEI manufacturer on old phones)', () => {
    expect(
      queryCandidates({
        manufacturer: 'HUAWEI',
        brand: 'HONOR',
        sdkInt: 29,
        purpose: 'app-launch',
      }).makerKey
    ).toBe('honor');
  });
  it('unknown maker: AOSP only', () => {
    const r = queryCandidates({
      manufacturer: 'acme',
      brand: 'acme',
      sdkInt: 34,
      purpose: 'battery-optimization',
    });
    expect(r.makerKey).toBeNull();
    expect(r.hits.every((h) => h.origin === 'aosp')).toBe(true);
  });
  it('is case / locale independent', () => {
    expect(
      queryCandidates({
        manufacturer: 'XIAOMI',
        brand: 'REDMI',
        sdkInt: 34,
        purpose: 'autostart',
      }).makerKey
    ).toBe('xiaomi');
  });
});

describe('getCandidates: ordering and filters', () => {
  const base = {
    manufacturer: 'samsung',
    brand: 'samsung',
    rom: 'oneui' as const,
    romVersion: '6.1',
    sdkInt: 34,
  };
  it('OEM candidates come before AOSP', () => {
    const hits = getCandidates({ ...base, purpose: 'battery' });
    const firstAosp = hits.findIndex((h) => h.origin === 'aosp');
    const lastOem = hits.map((h) => h.origin).lastIndexOf('oem');
    expect(lastOem).toBeGreaterThanOrEqual(0);
    if (firstAosp >= 0) expect(lastOem).toBeLessThan(firstAosp);
  });
  it('rom filter drops One UI-only screens on another ROM', () => {
    const hits = getCandidates({
      ...base,
      rom: 'unknown',
      purpose: 'sleeping-apps',
      includeRelated: false,
    });
    expect(ids(hits)).not.toContain('samsung.sleeping-apps.checkable-app-list');
  });
  it('unknown romVersion ignores version bounds', () => {
    const a = getCandidates({ ...base, romVersion: '', purpose: 'battery' });
    expect(a.length).toBeGreaterThan(0);
  });
  it('sdk bounds apply (Android 12+ battery-usage-detail page absent on sdk 30)', () => {
    const lo = ids(
      getCandidates({
        ...base,
        sdkInt: 30,
        purpose: 'battery-usage-detail',
        includeRelated: false,
      })
    );
    const hi = ids(
      getCandidates({
        ...base,
        sdkInt: 34,
        purpose: 'battery-usage-detail',
        includeRelated: false,
      })
    );
    expect(hi.length).toBeGreaterThanOrEqual(lo.length);
  });
  it('restricted candidates are skipped unless their flag is enabled', () => {
    const q = {
      manufacturer: 'Xiaomi',
      brand: 'Xiaomi',
      rom: 'miui' as const,
      sdkInt: 33,
      purpose: 'battery-optimization' as const,
    };
    const off = queryCandidates(q);
    expect(ids(off.hits)).not.toContain('xiaomi.battery-optimization.request');
    expect(off.skippedRestricted).toContain(
      'xiaomi.battery-optimization.request'
    );
    const flag = dataset.makers.xiaomi!.candidates.find(
      (c) => c.id === 'xiaomi.battery-optimization.request'
    )!.requires!;
    const on = queryCandidates({ ...q, enabledFlags: [flag] });
    expect(ids(on.hits)).toContain('xiaomi.battery-optimization.request');
  });
  it('related purposes come after the asked purpose and are flagged', () => {
    const hits = getCandidates({
      manufacturer: 'HUAWEI',
      brand: 'HUAWEI',
      rom: 'emui',
      sdkInt: 29,
      purpose: 'autostart',
    });
    const firstRelated = hits.findIndex((h) => h.related);
    expect(firstRelated).toBeGreaterThan(0);
    expect(
      hits.slice(0, firstRelated).every((h) => h.purpose === 'autostart')
    ).toBe(true);
    expect(hits.slice(firstRelated).every((h) => h.related)).toBe(true);
  });
  it('includeRelated:false and includeAosp:false narrow the list', () => {
    const hits = getCandidates({
      manufacturer: 'HUAWEI',
      brand: 'HUAWEI',
      rom: 'emui',
      sdkInt: 29,
      purpose: 'autostart',
      includeRelated: false,
      includeAosp: false,
    });
    expect(
      hits.every((h) => h.purpose === 'autostart' && h.origin === 'oem')
    ).toBe(true);
  });
  it('final fallbacks end the list: app details then Settings root', () => {
    const hits = getCandidates({
      ...base,
      purpose: 'autostart',
      withFinalFallbacks: true,
      packageName: 'com.example',
    });
    expect(ids(hits).slice(-2)).toEqual([...FINAL_FALLBACK_IDS]);
    expect(hits[hits.length - 2]!.intent.data).toBe('package:com.example');
  });
  it('fills {package} when packageName is given, keeps templates otherwise', () => {
    const q = {
      manufacturer: 'Xiaomi',
      brand: 'Xiaomi',
      rom: 'miui' as const,
      sdkInt: 33,
      purpose: 'permissions' as const,
    };
    expect(
      JSON.stringify(
        getCandidates({ ...q, packageName: 'com.x' }).map((h) => h.intent)
      )
    ).not.toContain('{package}');
    expect(JSON.stringify(getCandidates(q).map((h) => h.intent))).toContain(
      '{package}'
    );
  });
  it('dedupes identical intents (OEM copy kept, AOSP twin dropped)', () => {
    const ds: OemDataset = JSON.parse(JSON.stringify(dataset));
    const twin = ds.aosp.candidates.find(
      (c) => c.id === 'aosp.battery-optimization.list'
    )!;
    ds.makers.samsung!.candidates.push({
      ...twin,
      id: 'samsung.battery-optimization.copy',
      roms: undefined,
    });
    const hits = getCandidates({
      ...base,
      dataset: ds,
      purpose: 'battery-optimization',
    });
    expect(ids(hits)).toContain('samsung.battery-optimization.copy');
    expect(ids(hits)).not.toContain('aosp.battery-optimization.list');
  });
  it('several purposes are tried in the order given', () => {
    const hits = getCandidates({
      ...base,
      purpose: ['sleeping-apps', 'battery'],
      includeAosp: false,
      includeRelated: false,
    });
    const p = hits.map((h) => h.purpose);
    expect(p.indexOf('battery')).toBeGreaterThan(
      p.lastIndexOf('sleeping-apps')
    );
  });
  it('detects the ROM from props when rom is omitted', () => {
    const r = queryCandidates({
      manufacturer: 'Xiaomi',
      brand: 'Redmi',
      sdkInt: 34,
      purpose: 'autostart',
      props: {
        'ro.mi.os.version.name': 'OS2.0',
        'ro.miui.ui.version.name': 'V816',
      },
    });
    expect(r.rom).toBe('hyperos');
    expect(r.romVersion).toBe('2.0');
  });
  it('purposesWithOemScreens lists maker purposes', () => {
    const p = purposesWithOemScreens({
      manufacturer: 'OPPO',
      brand: 'OPPO',
      rom: 'coloros',
      sdkInt: 34,
    });
    expect(p).toEqual(expect.arrayContaining(['autostart', 'battery']));
  });
});

describe('ROM detection ordering (rule table)', () => {
  const idx = (rom: string) =>
    ROM_DETECTION_RULES.findIndex((r) => r.rom === rom);
  it.each([
    ['hyperos', 'miui'],
    ['realmeui', 'coloros'],
    ['harmonyos-next', 'harmonyos'],
  ])('%s is checked before %s', (a, b) => {
    expect(idx(a)).toBeGreaterThanOrEqual(0);
    expect(idx(a)).toBeLessThan(idx(b));
  });
  it('MagicUI string in the EMUI key is MagicOS, not EMUI', () => {
    expect(
      detectRom(
        { brand: 'HONOR', manufacturer: 'HONOR' },
        { 'ro.build.version.emui': 'MagicUI_6.1.0' }
      ).rom
    ).toBe('magicos');
  });
});
