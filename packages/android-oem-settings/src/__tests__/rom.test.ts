import {
  compareVersions,
  detectRom,
  lowerRoot,
  normaliseRomVersion,
  ROM_DETECTION_RULES,
  ROM_PROPERTY_KEYS,
} from '../rom';

const build = (brand: string, manufacturer = brand) => ({
  brand,
  manufacturer,
});

describe('detectRom order (contract)', () => {
  it('HyperOS wins over MIUI when both prop sets are present', () => {
    const r = detectRom(build('Xiaomi'), {
      'ro.mi.os.version.name': 'OS2.0',
      'ro.miui.ui.version.name': 'V816',
      'ro.miui.build.region': 'GLOBAL',
    });
    expect(r.rom).toBe('hyperos');
    expect(r.romVersion).toBe('2.0');
    expect(r.region).toBe('global');
  });
  it('MIUI when only MIUI props', () => {
    const r = detectRom(build('Redmi'), { 'ro.miui.ui.version.name': 'V14' });
    expect(r).toMatchObject({
      rom: 'miui',
      romVersion: '14',
      matchedBy: 'property',
    });
  });
  it('realmeUI before ColorOS', () => {
    const r = detectRom(build('realme'), {
      'ro.build.version.realmeui': 'V5.0',
      'ro.build.version.oplusrom': 'V14.0.0',
    });
    expect(r.rom).toBe('realmeui');
    expect(r.romVersion).toBe('5.0');
  });
  it('ColorOS new and old props', () => {
    expect(
      detectRom(build('OPPO'), { 'ro.build.version.oplusrom': 'V15.0.0' }).rom
    ).toBe('coloros');
    expect(
      detectRom(build('OPPO'), { 'ro.build.version.opporom': 'V3.2' })
        .romVersion
    ).toBe('3.2');
  });
  it('HarmonyOS NEXT before HarmonyOS', () => {
    const r = detectRom(build('HUAWEI'), {
      'ro.product.anco.devicetype': 'phone',
      'ro.build.ohos.devicetype': 'phone',
    });
    expect(r.rom).toBe('harmonyos-next');
    expect(
      detectRom(build('HUAWEI'), { 'ro.build.ohos.devicetype': 'phone' }).rom
    ).toBe('harmonyos');
  });
  it('EMUI only with "emotionui"; MagicUI maps to magicos', () => {
    expect(
      detectRom(build('HUAWEI'), {
        'ro.build.version.emui': 'EmotionUI_13.0.0',
      })
    ).toMatchObject({
      rom: 'emui',
      romVersion: '13.0.0',
    });
    expect(
      detectRom(build('HONOR'), { 'ro.build.version.emui': 'MagicUI_6.1.0' })
        .rom
    ).toBe('magicos');
    expect(
      detectRom(build('x'), { 'ro.build.version.emui': 'something' }).rom
    ).toBe('unknown');
  });
  it('vivo OriginOS vs Funtouch by contains()', () => {
    expect(
      detectRom(build('vivo'), { 'ro.vivo.os.build.display.id': 'OriginOS 4' })
        .rom
    ).toBe('originos');
    expect(
      detectRom(build('vivo'), {
        'ro.vivo.os.build.display.id': 'Funtouch OS_14',
      }).rom
    ).toBe('funtouchos');
  });
  it('One UI version decoding', () => {
    expect(
      detectRom(build('samsung'), { 'ro.build.version.oneui': '50101' })
        .romVersion
    ).toBe('5.1.1');
    expect(normaliseRomVersion('oneui', '60000')).toBe('6.0.0');
  });
  it('Samsung without oneui prop falls back to brand (heuristic)', () => {
    expect(detectRom(build('samsung'), {})).toMatchObject({
      rom: 'oneui',
      matchedBy: 'brand',
    });
  });
  it('Transsion brand fallbacks', () => {
    expect(detectRom(build('TECNO'), {}).rom).toBe('hios');
    expect(detectRom(build('Infinix'), {}).rom).toBe('xos');
  });
  it('unknown device', () => {
    expect(detectRom(build('acme'), {})).toMatchObject({
      rom: 'unknown',
      matchedBy: 'none',
    });
  });
  it('ZTE family via MiFavor_version', () => {
    expect(
      detectRom(build('nubia'), { 'ro.build.MiFavor_version': 'RedMagicOS9.0' })
        .rom
    ).toBe('redmagicos');
  });
  it('lists every key the native side must read', () => {
    for (const r of ROM_DETECTION_RULES) {
      for (const k of [...r.anyOf, ...r.versionKeys]) {
        expect(ROM_PROPERTY_KEYS).toContain(k);
      }
    }
    expect(new Set(ROM_PROPERTY_KEYS).size).toBe(ROM_PROPERTY_KEYS.length);
  });
});

describe('lowerRoot', () => {
  it('is locale independent (no Turkish dotless i)', () => {
    expect(lowerRoot('HUAWEI')).toBe('huawei');
    expect(lowerRoot(' Xiaomi ')).toBe('xiaomi');
    expect(lowerRoot(undefined)).toBe('');
  });
});

describe('compareVersions', () => {
  it.each([
    ['14', '14.0.0', 0],
    ['2.0.105', '2.0.99', 1],
    ['5.1', '6', -1],
    ['V14', '13', 1],
  ])('%s vs %s', (a, b, r) => {
    expect(compareVersions(a, b)).toBe(r);
  });
});

describe('v1.1 version fixes (version-matching fixes)', () => {
  it('maxRom is inclusive at the bound precision', () => {
    expect(compareVersions('15.0.2', '15', true)).toBe(0);
    expect(compareVersions('16.0', '15', true)).toBe(1);
    expect(compareVersions('15.0.2', '15')).toBe(1);
  });
  it('normalises MIUI V-codes so V125 sorts between V12 and V13', () => {
    expect(normaliseRomVersion('miui', 'V125')).toBe('12.5');
    expect(normaliseRomVersion('miui', 'V13')).toBe('13');
    expect(normaliseRomVersion('miui', 'V140')).toBe('14.0');
    expect(normaliseRomVersion('miui', 'V816')).toBe('8.16');
    expect(compareVersions('12.5', '13')).toBe(-1);
    expect(compareVersions('12.5', '12')).toBe(1);
  });
});

describe('OnePlus on the ColorOS base (OxygenOS 12+): display name only', () => {
  const oplus = { 'ro.build.version.oplusrom': 'V14.0.0' };
  it('keeps rom "coloros" (dataset key, contract order) but names both systems', () => {
    const r = detectRom(build('OnePlus'), oplus);
    expect(r.rom).toBe('coloros');
    expect(r.matchedKey).toBe('ro.build.version.oplusrom');
    expect(r.romName).toBe('OxygenOS / ColorOS');
    expect(r.romVersion).toBe('14.0.0');
  });
  it('OPPO with the same props is plain ColorOS', () => {
    expect(detectRom(build('OPPO'), oplus).romName).toBe('ColorOS');
  });
  it('old OxygenOS (ro.oxygen.version only) is unchanged', () => {
    const r = detectRom(build('OnePlus'), { 'ro.oxygen.version': '11.0.4' });
    expect(r.rom).toBe('oxygenos');
    expect(r.romName).toBe('OxygenOS');
  });
});
