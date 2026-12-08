/**
 * Every entry of the generated dataset: schema (ajv 2020) + hand validator
 * agreement, unique ids, >= 1 source, verified[] empty, typo regressions.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { dataset } from '../index';
import {
  validateDataset,
  ROM_IDS,
  compareSemver,
  isAcceptableUpdate,
} from '../validate';
import type { Candidate } from '../types';

const root = join(__dirname, '..', '..');
const schema = JSON.parse(
  readFileSync(join(root, 'schema/dataset.schema.json'), 'utf8')
);
const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictRequired: false,
});
addFormats(ajv);
const validateSchema = ajv.compile(schema);

const all: Array<{ maker: string; c: Candidate }> = [
  ...Object.entries(dataset.makers).flatMap(([maker, m]) =>
    m.candidates.map((c) => ({ maker, c }))
  ),
  ...dataset.aosp.candidates.map((c) => ({ maker: 'aosp', c })),
];
const raw = readFileSync(join(root, 'data/dataset.json'), 'utf8');
const verifiedFile: { records: Record<string, unknown[]> } = JSON.parse(
  readFileSync(join(root, 'dataset-src/verified.json'), 'utf8')
);
const clone = () => JSON.parse(raw);

describe('dataset document', () => {
  it('passes the JSON Schema', () => {
    const ok = validateSchema(dataset);
    expect(validateSchema.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });
  it('passes the zero-dependency validator', () => {
    expect(validateDataset(dataset)).toEqual({ valid: true, errors: [] });
  });
  it('accepts the optional expiresAt (contract v1.1)', () => {
    const d = { ...clone(), expiresAt: '2027-06-01T00:00:00Z' };
    expect(validateDataset(d).errors).toEqual([]);
    // schema side follows once the lead's additive v1.1 schema change is committed
    if (schema.properties.expiresAt) expect(validateSchema(d)).toBe(true);
  });
  it('has semver datasetVersion and a date', () => {
    expect(dataset.datasetVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Number.isNaN(Date.parse(dataset.generatedAt))).toBe(false);
  });
  it('covers the major makers', () => {
    for (const k of [
      'xiaomi',
      'samsung',
      'oppo',
      'realme',
      'oneplus',
      'vivo',
      'huawei',
      'honor',
      'asus',
      'meizu',
      'lenovo',
      'nokia',
      'tecno',
      'infinix',
      'motorola',
      'sony',
      'google',
      'nothing',
    ]) {
      expect(dataset.makers[k]).toBeDefined();
    }
  });
});

describe.each(all.map(({ maker, c }) => [c.id, maker, c] as const))(
  '%s',
  (id, maker, c) => {
    it('id prefix = maker key, >= 1 source, verified = device records only', () => {
      expect(id.startsWith(`${maker}.`)).toBe(true);
      expect(c.sources.length).toBeGreaterThan(0);
      // only real-device records merged from dataset-src/verified.json (never hand-added)
      expect(c.verified).toEqual(verifiedFile.records[id] ?? []);
    });
    it('every source has a url and pinned permalinks for repo files', () => {
      for (const s of c.sources) {
        expect(s.url).toMatch(/^https:\/\//);
        if (
          s.url.startsWith('https://github.com/') &&
          s.url.includes('/blob/')
        ) {
          expect(s.url).toMatch(/\/blob\/[0-9a-f]{40}\/.+#L\d+$/);
        }
      }
    });
    it('schema-valid on its own', () => {
      const doc = clone();
      doc.makers = {};
      doc.aosp = { candidates: [] };
      if (maker === 'aosp') doc.aosp.candidates = [c];
      else doc.makers[maker] = { ...dataset.makers[maker], candidates: [c] };
      expect(validateSchema(doc)).toBe(true);
      expect(validateDataset(doc).errors).toEqual([]);
    });
  }
);

describe('uniqueness and integrity', () => {
  it('no duplicate candidate ids', () => {
    const ids = all.map(({ c }) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('no brand/manufacturer alias claimed by two makers', () => {
    const seen = new Map<string, string>();
    for (const [k, m] of Object.entries(dataset.makers)) {
      for (const b of m.aliases.brands) {
        expect(seen.get(`b:${b}`) ?? k).toBe(k);
        seen.set(`b:${b}`, k);
      }
    }
  });
  it('every rom referenced is a known RomId', () => {
    for (const { c } of all)
      for (const r of c.roms ?? []) expect(ROM_IDS).toContain(r);
  });
});

describe('copy-typo regressions', () => {
  it('no fuelga498 / oppoguardelfr / fuelgaurd in any intent', () => {
    const intents = JSON.stringify(all.map(({ c }) => c.intent));
    expect(intents).not.toMatch(/fuelga498|oppoguardelfr|fuelgaurd/);
  });
  it('Meizu permission action is an action, never a component class', () => {
    for (const c of dataset.makers.meizu!.candidates) {
      expect(c.intent.component?.class ?? '').not.toBe(
        'com.meizu.safe.security.SHOW_APPSEC'
      );
    }
    expect(
      dataset.makers.meizu!.candidates.some(
        (c) => c.intent.action === 'com.meizu.safe.security.SHOW_APPSEC'
      )
    ).toBe(true);
  });
  it('Honor tries com.hihonor before com.huawei for the same screen', () => {
    const ids = dataset.makers.honor!.candidates.map(
      (c) => c.intent.component?.package ?? c.intent.launchPackage ?? ''
    );
    const firstHihonor = ids.findIndex((p) => p.startsWith('com.hihonor'));
    const firstHuawei = ids.findIndex((p) => p.startsWith('com.huawei'));
    expect(firstHihonor).toBeGreaterThanOrEqual(0);
    expect(firstHihonor).toBeLessThan(firstHuawei);
  });
  it('includes the com.oplus.battery StartupAppListActivity for every OPLUS maker', () => {
    for (const k of ['oppo', 'realme', 'oneplus']) {
      expect(
        dataset.makers[k]!.candidates.some(
          (c) =>
            c.intent.component?.package === 'com.oplus.battery' &&
            /StartupAppListActivity$/.test(c.intent.component.class)
        )
      ).toBe(true);
    }
  });
});

describe('hand validator catches broken documents', () => {
  it.each([
    [
      'missing sources',
      (d: any) => (d.makers.xiaomi.candidates[0].sources = []),
    ],
    [
      'duplicate id',
      (d: any) =>
        d.makers.xiaomi.candidates.push(d.makers.xiaomi.candidates[0]),
    ],
    [
      'bad id prefix',
      (d: any) => (d.makers.xiaomi.candidates[0].id = 'samsung.autostart.x'),
    ],
    [
      'unknown placeholder',
      (d: any) =>
        (d.makers.xiaomi.candidates[0].intent = {
          action: 'a',
          data: 'package:{pkg}',
        }),
    ],
    ['extra property', (d: any) => (d.makers.xiaomi.candidates[0].foo = 1)],
    ['bad semver', (d: any) => (d.datasetVersion = '1.0')],
    ['bad expiresAt', (d: any) => (d.expiresAt = 'soon')],
  ])('%s', (_name, mutate) => {
    const d = clone();
    mutate(d);
    expect(validateDataset(d).valid).toBe(false);
    expect(validateSchema(d) && validateDataset(d).valid).toBe(false);
  });
});

describe('verification records from verify-core fit the frozen schema', () => {
  const core = require('../../scripts/verify-core.cjs');
  it.each(['opened', 'failed', 'wrong-page'])('%s', (result) => {
    const d = clone();
    const rec = core.toVerification({
      device: 'Redmi Note 13',
      model: '23090RA98G',
      rom: 'hyperos',
      romVersion: '1.0',
      sdk: 34,
      date: '2026-12-08',
      by: 'tester',
      result,
      page: 'com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity',
    });
    d.makers.xiaomi.candidates[0].verified = [rec];
    expect(validateSchema(d)).toBe(true);
    expect(validateDataset(d).errors).toEqual([]);
  });
});

describe('versioning', () => {
  it('compareSemver', () => {
    expect(compareSemver('0.2.0', '0.1.9')).toBe(1);
    expect(compareSemver('1.0.0-beta.1', '1.0.0')).toBe(-1);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
  });
  it('isAcceptableUpdate needs a strictly newer version', () => {
    const newer = { ...clone(), datasetVersion: '9.0.0' };
    expect(isAcceptableUpdate(dataset, newer).valid).toBe(true);
    expect(isAcceptableUpdate(dataset, clone()).valid).toBe(false);
    expect(
      isAcceptableUpdate(dataset, { ...newer, schemaVersion: 2 }).valid
    ).toBe(false);
  });
});
