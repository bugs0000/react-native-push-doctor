import type { DiagnosisItem } from '../contract';
import { CONTRACT_VERSION, itemKey, RUNTIME_ITEM_IDS } from '../contract';
import {
  BASE_SEVERITY,
  compareItems,
  PROFILE_WEIGHTS,
  rankItem,
  resolveWeights,
  scoreItems,
  shiftSeverity,
  weightFor,
} from '../severity';

const item = (over: Partial<DiagnosisItem>): DiagnosisItem => ({
  id: 'android.fsi.denied',
  title: 't',
  detail: 'd',
  severity: 'low',
  baseSeverity: 'low',
  status: 'problem',
  confidence: 'certain',
  source: { api: 'a', url: 'u' },
  evidence: {},
  platform: 'android',
  ...over,
});

describe('severity model (study A 6.7)', () => {
  it('every runtime item id has a base severity', () => {
    for (const id of RUNTIME_ITEM_IDS) {
      expect(BASE_SEVERITY[id]).toBeDefined();
    }
    expect(CONTRACT_VERSION).toBe(1);
  });
  it('critical / high / medium / low / info anchors', () => {
    expect(BASE_SEVERITY['android.notifications.blocked']).toBe('critical');
    expect(BASE_SEVERITY['android.channel.blocked']).toBe('critical');
    expect(BASE_SEVERITY['android.gms.unavailable']).toBe('critical');
    expect(BASE_SEVERITY['fcm.token.missing']).toBe('critical');
    expect(BASE_SEVERITY['android.battery.restricted']).toBe('high');
    expect(BASE_SEVERITY['android.boot.autostart-blocked']).toBe('high');
    expect(BASE_SEVERITY['android.exact-alarm.denied']).toBe('high');
    expect(BASE_SEVERITY['android.standby.bucket']).toBe('medium');
    expect(BASE_SEVERITY['android.hibernation.eligible']).toBe('medium');
    expect(BASE_SEVERITY['android.data-saver.restricted']).toBe('medium');
    expect(BASE_SEVERITY['android.dnd.active']).toBe('low');
    expect(BASE_SEVERITY['android.notifications.paused']).toBe('low');
    expect(BASE_SEVERITY['device.info']).toBe('info');
  });
  it('FSI denied is high only for calling/alarm', () => {
    const i = item({});
    expect(rankItem(i, resolveWeights('calling').weights).severity).toBe(
      'high'
    );
    expect(rankItem(i, resolveWeights('alarm').weights).severity).toBe('high');
    expect(rankItem(i, resolveWeights('chat').weights).severity).toBe('low');
    expect(rankItem(i, resolveWeights('marketing').weights).severity).toBe(
      'info'
    );
  });
  it('every profile is defined incl. delivery-orders', () => {
    expect(Object.keys(PROFILE_WEIGHTS).sort()).toEqual([
      'alarm',
      'calling',
      'chat',
      'delivery-orders',
      'marketing',
      'reminders',
    ]);
  });
});

describe('weights', () => {
  it('exact beats prefix, longer prefix beats shorter', () => {
    const w = {
      'android.*': 1,
      'android.battery.*': 2,
      'android.battery.restricted': -1,
    };
    expect(weightFor('android.battery.restricted', w)).toBe(-1);
    expect(weightFor('android.battery.optimized', w)).toBe(2);
    expect(weightFor('android.dnd.active', w)).toBe(1);
    expect(weightFor('ios.focus.active', w)).toBe(0);
  });
  it('custom profile overrides its base', () => {
    const r = resolveWeights({
      base: 'calling',
      weights: { 'android.fsi.denied': 0 },
      name: 'mine',
    });
    expect(r.name).toBe('mine');
    expect(r.weights['android.fsi.denied']).toBe(0);
    expect(r.weights['android.dnd.active']).toBe(1);
  });
  it('clamps', () => {
    expect(shiftSeverity('critical', 3)).toBe('critical');
    expect(shiftSeverity('low', -5)).toBe('info');
  });
});

describe('sorting + score', () => {
  it('problems first, then severity, then confidence', () => {
    const list = [
      item({ id: 'a', status: 'ok', severity: 'critical' }),
      item({ id: 'b', status: 'problem', severity: 'low' }),
      item({
        id: 'c',
        status: 'problem',
        severity: 'high',
        confidence: 'heuristic',
      }),
      item({ id: 'd', status: 'problem', severity: 'high' }),
      item({ id: 'e', status: 'unknown', severity: 'critical' }),
    ].sort(compareItems);
    expect(list.map((i) => i.id)).toEqual(['d', 'c', 'b', 'e', 'a']);
  });
  it('score penalties', () => {
    expect(scoreItems([])).toBe(100);
    expect(
      scoreItems([item({ status: 'problem', severity: 'critical' })])
    ).toBe(60);
    expect(
      scoreItems([
        item({ status: 'problem', severity: 'high', confidence: 'heuristic' }),
      ])
    ).toBe(90);
    expect(scoreItems([item({ status: 'unknown', severity: 'medium' })])).toBe(
      98
    );
    expect(
      scoreItems([
        item({
          status: 'unknown',
          severity: 'medium',
          attested: { value: true, at: 'x' },
        }),
      ])
    ).toBe(100);
    expect(scoreItems(Array(5).fill(item({ severity: 'critical' })))).toBe(0);
  });
  it('itemKey', () => {
    expect(itemKey({ id: 'a' })).toBe('a');
    expect(itemKey({ id: 'a', subject: 'x' })).toBe('a#x');
  });
});
