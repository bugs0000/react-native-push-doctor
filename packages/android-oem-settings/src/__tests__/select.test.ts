import { dataset } from '../index';
import {
  candidateMatches,
  fillIntent,
  findMaker,
  isAggressive,
  oemPurposesFor,
  referencedPackages,
  selectCandidates,
} from '../select';
import type { Candidate, IntentSpec } from '../types';

const xiaomi = {
  brand: 'Redmi',
  manufacturer: 'Xiaomi',
  rom: 'hyperos' as const,
  romVersion: '2.0',
  sdkInt: 34,
};

describe('findMaker', () => {
  it('matches sub-brand first', () => {
    expect(findMaker(dataset, xiaomi)?.key).toBe('xiaomi');
  });
  it('matches by manufacturer', () => {
    expect(
      findMaker(dataset, { brand: 'galaxy', manufacturer: 'samsung' })?.key
    ).toBe('samsung');
  });
  it('null for unknown', () => {
    expect(
      findMaker(dataset, { brand: 'acme', manufacturer: 'acme' })
    ).toBeNull();
  });
  it('aggressiveness from DKMA', () => {
    expect(isAggressive(findMaker(dataset, xiaomi)?.maker)).toBe(true);
    expect(isAggressive(null)).toBe(false);
  });
});

describe('selectCandidates', () => {
  it('OEM first then AOSP, filtered by rom', () => {
    const ids = selectCandidates(dataset, xiaomi, 'autostart').map(
      (s) => s.candidate.id
    );
    expect(ids).toContain('xiaomi.autostart.securitycenter');
    // OP_AUTO_START is MIUI-only
    expect(ids).not.toContain('xiaomi.autostart.op-auto-start');
  });
  it('sdk filtering of AOSP entries', () => {
    const old = { ...xiaomi, sdkInt: 30 };
    const ids = selectCandidates(dataset, old, 'battery-usage-detail').map(
      (s) => s.candidate.id
    );
    expect(ids).toEqual([]);
    expect(
      selectCandidates(dataset, xiaomi, 'battery-usage-detail').map(
        (s) => s.candidate.id
      )
    ).toEqual(['aosp.battery-usage-detail.view-advanced']);
  });
  it('can exclude AOSP', () => {
    const sel = selectCandidates(dataset, xiaomi, ['settings'], {
      includeAosp: false,
    });
    expect(sel).toEqual([]);
  });
  it('oemPurposesFor lists purposes with maker candidates', () => {
    expect(oemPurposesFor(dataset, xiaomi)).toEqual(
      expect.arrayContaining(['autostart', 'permissions', 'manager-home'])
    );
  });
});

describe('candidateMatches', () => {
  const base: Candidate = {
    id: 't.autostart.x',
    purpose: 'autostart',
    intent: { action: 'a.b' },
    sources: [{ name: 'x', url: 'y' }],
    verified: [],
  };
  it('rom version bounds ignored when version unknown', () => {
    expect(
      candidateMatches({ ...base, minRom: '14' }, { ...xiaomi, romVersion: '' })
    ).toBe(true);
    expect(
      candidateMatches(
        { ...base, minRom: '14' },
        { ...xiaomi, romVersion: '13.5' }
      )
    ).toBe(false);
    expect(candidateMatches({ ...base, maxRom: '1.9' }, xiaomi)).toBe(false);
  });
  it('region filter', () => {
    expect(
      candidateMatches(
        { ...base, region: 'global' },
        { ...xiaomi, region: 'global' }
      )
    ).toBe(true);
    expect(
      candidateMatches(
        { ...base, region: 'cn' },
        { ...xiaomi, region: 'global' }
      )
    ).toBe(false);
  });
});

describe('fillIntent', () => {
  it('fills data, nested bundle and arrays', () => {
    const c = dataset.makers.samsung!.candidates.find(
      (x) => x.id === 'samsung.permissions.appops-details'
    )!;
    const filled = fillIntent(c.intent, { package: 'com.app' });
    expect(filled.data).toBe('package:com.app');
    expect(JSON.stringify(filled.extras)).toContain('"value":"com.app"');
    expect(JSON.stringify(c.intent)).toContain('{package}'); // original untouched
  });
  it('fills channelId', () => {
    const c = dataset.aosp.candidates.find(
      (x) => x.id === 'aosp.channel-notifications.channel'
    )!;
    expect(
      JSON.stringify(
        fillIntent(c.intent, { package: 'p', channelId: 'chat' }).extras
      )
    ).toContain('"chat"');
  });
});

describe('referencedPackages', () => {
  it('lists real package names only', () => {
    const pk = referencedPackages(dataset);
    expect(pk).toContain('com.miui.securitycenter');
    expect(pk).not.toContain('com.android.settings');
    for (const p of pk) {
      expect(p).toMatch(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i);
    }
  });
});

describe('{appLabel} placeholder (v1.1)', () => {
  it('fills appLabel and falls back to the package name', () => {
    const spec: IntentSpec = {
      action: 'x',
      extras: [{ key: 'package_label', type: 'string', value: '{appLabel}' }],
    };
    expect(
      fillIntent(spec, { package: 'com.a', appLabel: 'My App' }).extras?.[0]
        ?.value
    ).toBe('My App');
    expect(fillIntent(spec, { package: 'com.a' }).extras?.[0]?.value).toBe(
      'com.a'
    );
  });
});
