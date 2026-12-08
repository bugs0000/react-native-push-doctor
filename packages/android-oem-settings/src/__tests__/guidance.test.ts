import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { dataset } from '../index';
import {
  getManualSteps,
  getRanking,
  getMakerGuidance,
  guidance,
} from '../guidance';

const schema = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'schema/guidance.schema.json'),
    'utf8'
  )
);

describe('guidance document', () => {
  it('passes its JSON Schema', () => {
    const ajv = new Ajv2020({
      allErrors: true,
      strict: true,
      strictRequired: false,
    });
    const v = ajv.compile(schema);
    expect(v(guidance)).toBe(true);
  });
  it('has guidance for every dataset maker, with sources and links', () => {
    for (const k of Object.keys(dataset.makers)) {
      const g = getMakerGuidance(k);
      expect(g).toBeDefined();
      expect(g!.sources.length).toBeGreaterThan(0);
      expect(g!.summary.length).toBeGreaterThan(10);
    }
  });
  it('version follows the dataset', () => {
    expect(guidance.datasetVersion).toBe(dataset.datasetVersion);
  });
  it('ranking is worst-first and covers every maker once', () => {
    const r = getRanking();
    expect(r.map((x) => x.maker).sort()).toEqual(
      Object.keys(dataset.makers).sort()
    );
    for (let i = 1; i < r.length; i++)
      expect(r[i]!.aggressiveness).toBeLessThanOrEqual(
        r[i - 1]!.aggressiveness
      );
    expect(r.map((x) => x.rank)).toEqual(r.map((_, i) => i + 1));
  });
  it('aggressiveness agrees with the dataset', () => {
    for (const e of getRanking())
      expect(e.aggressiveness).toBe(dataset.makers[e.maker]!.aggressiveness);
  });
  it('DKMA text is attributed (CC BY 4.0)', () => {
    expect(JSON.stringify(guidance.attribution)).toMatch(/dontkillmyapp/i);
    expect(guidance.license).toMatch(/CC-BY-4\.0/);
  });
  it('every conflict names real candidate ids', () => {
    const ids = new Set([
      ...Object.values(dataset.makers).flatMap((m) =>
        m.candidates.map((c) => c.id)
      ),
      ...dataset.aosp.candidates.map((c) => c.id),
    ]);
    for (const c of guidance.conflicts)
      for (const id of c.candidates) expect(ids.has(id)).toBe(true);
  });
});

describe('getManualSteps', () => {
  it('fills {appName} with maker text', () => {
    const r = getManualSteps('xiaomi', 'autostart', 'Acme');
    expect(r.from).toBe('maker');
    expect(r.steps.join(' ')).toContain('Acme');
    expect(r.steps.join(' ')).not.toContain('{appName}');
  });
  it('falls back to generic steps for unknown makers', () => {
    const r = getManualSteps('nope', 'battery-optimization', 'Acme');
    expect(r.from).toBe('generic');
    expect(r.steps.length).toBeGreaterThan(0);
  });
  it('has lock-in-recents steps for the aggressive makers', () => {
    for (const k of ['xiaomi', 'huawei', 'oppo', 'vivo'])
      expect(getManualSteps(k, 'lock-in-recents', 'A').from).toBe('maker');
  });
});
