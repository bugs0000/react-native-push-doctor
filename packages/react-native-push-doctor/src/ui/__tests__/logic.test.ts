import * as fs from 'fs';
import * as path from 'path';
import { RUNTIME_ITEM_IDS } from '../../contract';
import {
  buildView,
  copyFor,
  deviceName,
  deviceOs,
  groupOf,
  summaryText,
} from '../adapter';
import { formatReportText } from '../report';
import { segmentAngles, arcPath } from '../ScoreRing';
import {
  STEP_TEMPLATES,
  fromDatasetText,
  inferArt,
  parseBold,
  resolveSteps,
} from '../steps';
import { EN, EN_ITEMS, fmt, mergeStrings } from '../strings';
import {
  DARK_COLORS,
  LIGHT_COLORS,
  contrast,
  createHealthTheme,
} from '../theme';
import {
  IPHONE,
  SAMSUNG,
  androidProblems,
  androidUnknownOnly,
  iosAllGood,
  item,
} from '../__fixtures__/reports';

const opts = { strings: EN, appName: 'Chat' };

describe('adapter: grouping and honesty', () => {
  it('groups by status then severity; device facts go to info', () => {
    expect(groupOf(item('android.battery.restricted', 'problem', 'high'))).toBe(
      'high'
    );
    expect(groupOf(item('oem.autostart', 'unknown', 'medium'))).toBe('unknown');
    expect(groupOf(item('x', 'ok', 'critical'))).toBe('ok');
    expect(groupOf(item('x', 'not_applicable', 'info'))).toBe('notApplicable');
    expect(groupOf(item('device.info', 'ok', 'info'))).toBe('info');
    expect(groupOf(item('x', 'problem', 'info'))).toBe('low');
  });

  it('attested items: true counts as passed (labelled), false becomes a real problem', () => {
    const at = '2026-12-08T00:00:00Z';
    expect(
      groupOf(
        item('oem.autostart', 'unknown', 'medium', {
          attested: { value: true, at },
        })
      )
    ).toBe('ok');
    expect(
      groupOf(
        item('oem.autostart', 'unknown', 'medium', {
          attested: { value: false, at },
        })
      )
    ).toBe('medium');
  });

  it('builds sections in severity order and never says "all good" with unknowns', () => {
    const v = buildView(androidProblems(), opts);
    expect(v.sections.map((s) => s.key)).toEqual([
      'critical',
      'high',
      'medium',
      'unknown',
      'low',
      'ok',
      'info',
    ]);
    expect(v.counts).toEqual({ problems: 5, unknown: 1, ok: 5, total: 11 });
    expect(v.verdict).toBe('blocking');
    expect(v.segments.slice(0, 2)).toEqual(['critical', 'high']);
    expect(v.segments).toHaveLength(11);

    const u = buildView(androidUnknownOnly(), opts);
    expect(u.verdict).toBe('unknownOnly');
    expect(summaryText(u, EN, 'Chat').headline).toBe(
      'Notifications are set up well'
    );
    expect(summaryText(u, EN, 'Chat').sub).toContain(
      'One can only be checked by you.'
    );

    const g = buildView(iosAllGood(), opts);
    expect(g.verdict).toBe('allGood');
    expect(summaryText(g, EN, 'Chat').headline).toBe('Everything checks out');
  });

  it('shows not-applicable only when asked', () => {
    expect(
      buildView(androidProblems(), opts).sections.some(
        (s) => s.key === 'notApplicable'
      )
    ).toBe(false);
    expect(
      buildView(androidProblems(), {
        ...opts,
        showNotApplicable: true,
      }).sections.some((s) => s.key === 'notApplicable')
    ).toBe(true);
  });

  it('displayAsFixed keeps the card in place but counts it as passed', () => {
    const r = androidProblems();
    const v = buildView(r, {
      ...opts,
      displayAsFixed: new Set(['android.channel.blocked#messages']),
    });
    expect(v.sections[0]?.key).toBe('critical');
    expect(v.counts.problems).toBe(4);
    expect(v.segments[0]).toBe('ok');
    expect(v.verdict).toBe('blocking'); // battery restricted (high) still open
  });

  it('headline uses the profile noun', () => {
    const v = buildView(androidProblems(), opts);
    expect(summaryText(v, EN, 'Chat').headline).toBe('Messages may not arrive');
    const calls = { ...v, profile: 'calling' };
    expect(summaryText(calls, EN, 'Chat').headline).toBe(
      'Calls may not arrive'
    );
    expect(
      summaryText({ ...v, verdict: 'delaying' }, EN, 'Chat').headline
    ).toBe('Some messages may arrive late');
    expect(summaryText(v, EN, 'Chat', { fixed: 1, active: true }).sub).toBe(
      '1 fixed so far. 5 left to fix.'
    );
  });

  it('copy: strings.items override -> item text; {app} filled', () => {
    const it = item('android.battery.restricted', 'problem', 'high');
    expect(copyFor(it, EN, 'Chat').title).toBe(
      'Battery setting stops Chat in the background'
    );
    const custom = mergeStrings({
      items: { 'android.battery.restricted': { title: 'Custom {app}' } },
    });
    expect(copyFor(it, custom, 'Chat').title).toBe('Custom Chat');
    expect(
      copyFor(item('custom.mine', 'problem', 'low'), EN, 'Chat').title
    ).toBe('custom.mine title');
  });

  it('every runtime id has plain-language copy with a passed title', () => {
    for (const id of RUNTIME_ITEM_IDS) {
      expect(EN_ITEMS[id]?.okTitle).toBeTruthy();
    }
  });

  it('device line', () => {
    expect(deviceName(SAMSUNG)).toBe('Samsung Galaxy A22 5G');
    expect(deviceOs(SAMSUNG)).toBe('Android 13, One UI 5.1');
    expect(deviceName(IPHONE)).toBe('iPhone 16');
    expect(deviceOs(IPHONE)).toBe('iOS 26.1');
  });
});

describe('channel subjects', () => {
  it('two blocked channels read differently (channel name, else id)', () => {
    const a = item('android.channel.blocked', 'problem', 'critical', {
      subject: 'messages',
      evidence: { channelId: 'messages', name: 'Messages' },
    });
    const b = item('android.channel.blocked', 'problem', 'critical', {
      subject: 'calls',
      evidence: { channelId: 'calls', name: null },
    });
    const ta = copyFor(a, EN, 'Chat').title;
    const tb = copyFor(b, EN, 'Chat').title;
    expect(ta).toBe('“Messages” notifications are switched off');
    expect(tb).toBe('“calls” notifications are switched off');
    expect(copyFor({ ...a, status: 'ok' }, EN, 'Chat').okTitle).toBe(
      '“Messages” notifications on'
    );
    const noSubject = item('android.channel.blocked', 'problem', 'critical');
    expect(copyFor(noSubject, EN, 'Chat').title).toBe(
      'A notification category is switched off'
    );
  });
});

describe('steps', () => {
  const restricted = item('android.battery.restricted', 'problem', 'high', {
    fix: {
      kind: 'open-settings',
      purpose: 'battery-usage-detail',
      label: 'Open',
    },
  });

  it('uses the sourced dataset steps for the maker (topic chain), ends with come-back, carries links', () => {
    const r = resolveSteps(restricted, SAMSUNG);
    expect(r.origin).toBe('dataset-maker');
    // Samsung files "Unrestricted" under the "battery" topic in the dataset.
    expect(r.steps.map((s) => s.text).join(' ')).toContain('**Unrestricted**');
    expect(r.steps.some((s) => s.text.includes('{app}'))).toBe(true);
    expect(r.steps.some((s) => s.text.includes('{appName}'))).toBe(false);
    expect(r.steps.at(-1)?.art).toBe('come-back');
    expect(r.links?.[0]?.url).toContain('dontkillmyapp.com');
    expect(r.writtenFor).toBeUndefined();
  });

  it('runtime manualSteps beat everything; app maker templates beat the dataset; aliases map to the maker', () => {
    const manual = {
      ...restricted,
      fix: { ...restricted.fix!, manualSteps: ['Turn on "Allow"'] },
    };
    const rm = resolveSteps(manual, SAMSUNG);
    expect(rm.origin).toBe('runtime');
    expect(rm.steps[0]).toEqual({ text: 'Turn on **Allow**', art: 'toggle' });
    const own = resolveSteps(restricted, SAMSUNG, {
      templates: {
        ...STEP_TEMPLATES,
        'samsung:battery-usage-detail': {
          writtenFor: 'One UI 8',
          steps: [{ text: 'Tap **Akku**', art: 'tap-row' }],
        },
      },
    });
    expect(own.origin).toBe('template-maker');
    expect(own.writtenFor).toBe('One UI 8');
    const auto = item('oem.autostart', 'unknown', 'medium');
    const ra = resolveSteps(auto, { makerKey: 'redmi', platform: 'android' });
    expect(ra.origin).toBe('dataset-maker');
    expect(ra.steps.map((s) => s.text).join(' ')).toContain('**Autostart**');
  });

  it('falls back to stock-Android wording, then the dataset generic; guidance can be turned off', () => {
    const unknownMaker = { makerKey: 'acme', platform: 'android' as const };
    expect(resolveSteps(restricted, unknownMaker).origin).toBe('generic');
    expect(resolveSteps(restricted, SAMSUNG, { guidance: null }).origin).toBe(
      'generic'
    );
    const lockOnly = item('android.battery.restricted', 'problem', 'high', {
      fix: {
        kind: 'open-settings',
        purpose: 'battery-usage-detail',
        label: 'x',
      },
    });
    expect(resolveSteps(lockOnly, unknownMaker, { templates: {} }).origin).toBe(
      'dataset-generic'
    );
  });

  it('dataset text converts quotes to bold, paths to chevrons, and picks art', () => {
    expect(
      fromDatasetText(
        'Open Settings > Apps > {appName}. Choose "Unrestricted".'
      )
    ).toBe('Open Settings \u203A Apps \u203A {app}. Choose **Unrestricted**.');
    expect(inferArt('Turn off "Manage automatically"')).toBe('toggle');
    expect(inferArt('Choose "No restrictions".')).toBe('choose-option');
    expect(
      inferArt('Open "Never sleeping apps", tap +, and add {appName}.')
    ).toBe('find-app');
    expect(inferArt('Open Settings > Battery.')).toBe('tap-row');
  });

  it('iOS items use platform templates; unknown items with no purpose return none', () => {
    expect(
      resolveSteps(
        item('ios.scheduled-summary.enabled', 'problem', 'medium'),
        IPHONE
      ).origin
    ).toBe('platform');
    expect(
      resolveSteps(item('android.standby.bucket', 'problem', 'medium'), SAMSUNG)
        .origin
    ).toBe('none');
  });

  it('every template step parses and contains bold on-screen words or app text', () => {
    for (const t of Object.values(STEP_TEMPLATES)) {
      for (const s of t.steps) {
        expect(parseBold(s.text).length).toBeGreaterThan(0);
      }
    }
    expect(parseBold('Tap **Battery** now')).toEqual([
      { text: 'Tap ', bold: false },
      { text: 'Battery', bold: true },
      { text: ' now', bold: false },
    ]);
  });
});

describe('theme', () => {
  it('one accent re-skins with readable text', () => {
    for (const scheme of ['light', 'dark'] as const) {
      for (const accent of ['#E5484D', '#FFD400', '#0E7C66', '#111111']) {
        const t = createHealthTheme({ scheme, accent });
        expect(t.colors.accent).toBe(accent);
        expect(
          contrast(t.colors.accent, t.colors.onAccent)
        ).toBeGreaterThanOrEqual(3);
        expect(
          contrast(t.colors.accentText, t.colors.surface)
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('default text tokens pass WCAG AA on their surfaces', () => {
    for (const c of [LIGHT_COLORS, DARK_COLORS]) {
      expect(contrast(c.text, c.surface)).toBeGreaterThanOrEqual(7);
      expect(contrast(c.textMuted, c.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.accentText, c.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.okText, c.okSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.highText, c.highSoft)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('overrides deep-merge without dropping siblings', () => {
    const t = createHealthTheme({
      overrides: { colors: { bg: '#000000' }, radii: { card: 4 } },
    });
    expect(t.colors.bg).toBe('#000000');
    expect(t.colors.surface).toBe(LIGHT_COLORS.surface);
    expect(t.radii.card).toBe(4);
    expect(t.radii.group).toBeGreaterThan(0);
  });

  it('tokens match the design mock (design/health-screen.html)', () => {
    const html = fs.readFileSync(
      path.resolve(__dirname, '../../../../../design/health-screen.html'),
      'utf8'
    );
    const norm = (x: string) =>
      x.replace(/\s/g, '').replace(/([(,])0\./g, '$1.');
    const block = (name: string) => {
      const m = new RegExp(`${name}: \\{([\\s\\S]*?)shadow:`).exec(html);
      const out: Record<string, string> = {};
      for (const [, k, v] of (m?.[1] ?? '').matchAll(/(\w+): '([^']+)'/g)) {
        out[k as string] = v as string;
      }
      return out;
    };
    for (const [name, tokens] of [
      ['light', LIGHT_COLORS],
      ['dark', DARK_COLORS],
    ] as const) {
      const mock = block(name);
      expect(Object.keys(mock).length).toBeGreaterThan(20);
      for (const [k, v] of Object.entries(mock)) {
        const actual = (tokens as unknown as Record<string, string>)[k];
        if (actual !== undefined) {
          expect(`${k}=${norm(actual)}`).toBe(`${k}=${norm(v)}`);
        }
      }
    }
  });
});

describe('ring geometry', () => {
  it('splits into n arcs with gaps and handles 1 segment', () => {
    const a = segmentAngles(12, 52, 10, 5);
    expect(a).toHaveLength(12);
    expect(a[1]![0]).toBeGreaterThan(a[0]![1]);
    expect(segmentAngles(1, 52, 10, 5)).toHaveLength(2);
    expect(segmentAngles(0, 52, 10, 5)).toEqual([]);
    expect(arcPath(50, 50, 40, 0, Math.PI / 2)).toMatch(
      /^M90\.00 50\.00A40 40 0 0 1 50\.00 90\.00$/
    );
  });
});

describe('report text', () => {
  it('is readable and carries the JSON', () => {
    const txt = formatReportText(androidProblems(), { appName: 'Chat' });
    expect(txt).toContain('Samsung Galaxy A22 5G');
    expect(txt).toContain(
      '[!] critical android.channel.blocked#messages: “Messages” notifications are switched off'
    );
    expect(txt).toContain('[?]');
    expect(txt).toContain('--- JSON ---');
    expect(
      formatReportText(androidProblems(), { includeJson: false })
    ).not.toContain('--- JSON ---');
  });

  it('fmt leaves unknown placeholders', () => {
    expect(fmt('{a} {b}', { a: 1 })).toBe('1 {b}');
  });
});

describe('round 2 review: pinned items', () => {
  it('keeps a pinned (just-fixed) item on screen when a report with includeHealthy:false drops it', () => {
    const r = androidProblems();
    const battery = r.items.find((i) => i.id === 'android.battery.restricted')!;
    const after = {
      ...r,
      items: r.items.filter((i) => i.id !== 'android.battery.restricted'),
    };
    const v = buildView(after, {
      strings: EN,
      appName: 'Chat',
      overrides: { [battery.id]: battery },
      displayAsFixed: new Set([battery.id]),
    });
    expect(v.items.map((x) => x.key)).toContain(battery.id);
  });
});
