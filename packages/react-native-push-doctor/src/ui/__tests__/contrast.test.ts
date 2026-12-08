import { ringColors } from '../HealthSummary';
import {
  contrast,
  createHealthTheme,
  DARK_COLORS,
  LIGHT_COLORS,
} from '../theme';
import type { HealthColors } from '../theme';

const TEXT: (keyof HealthColors)[] = [
  'text',
  'textMuted',
  'accentText',
  'okText',
  'highText',
];
const BG: (keyof HealthColors)[] = ['bg', 'surface', 'surfaceMuted'];

describe.each([
  ['light', LIGHT_COLORS],
  ['dark', DARK_COLORS],
] as const)('%s tokens (WCAG AA)', (_name, c) => {
  it.each(TEXT.flatMap((t) => BG.map((b) => [t, b] as const)))(
    '%s on %s >= 4.5',
    (t, b) => {
      expect(contrast(c[t], c[b])).toBeGreaterThanOrEqual(4.5);
    }
  );
  it('onAccent on accent, accentText on accentSoft, status text on soft', () => {
    expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.accentText, c.accentSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.okText, c.okSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.highText, c.highSoft)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('createHealthTheme({ accent }) keeps text readable', () => {
  const accents = [
    '#E5484D',
    '#FFD400',
    '#00C2A8',
    '#0000FF',
    '#7A7A7A',
    '#FF6A00',
    '#111111',
    '#FFFFFF',
    '#8E44AD',
  ];
  it.each(
    accents.flatMap((a) =>
      (['light', 'dark'] as const).map((s) => [a, s] as const)
    )
  )('%s (%s)', (accent, scheme) => {
    const { colors: c } = createHealthTheme({ accent, scheme });
    expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.accentText, c.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.accentText, c.accentSoft)).toBeGreaterThanOrEqual(4.5);
  });
});

// Severity tiles + glyphs are non-text UI: WCAG 1.4.11 asks 3:1 against what is next to them.
describe.each([
  ['light', LIGHT_COLORS],
  ['dark', DARK_COLORS],
] as const)('%s severity tiles (WCAG 1.4.11 non-text >= 3:1)', (_name, c) => {
  const tones = [
    ['critical', c.critical, c.criticalSoft],
    ['high', c.high, c.highSoft],
    ['medium', c.medium, c.mediumSoft],
    ['low', c.low, c.lowSoft],
    ['unknown', c.unknown, c.unknownSoft],
    ['ok', c.ok, c.okSoft],
    ['info', c.info, c.surfaceMuted],
  ] as const;
  it.each(tones)('%s icon on its tile and on the card/page', (_k, fg, soft) => {
    for (const bg of [soft, c.surface, c.bg, c.surfaceMuted])
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});

// Ring segments are status marks: 3:1 on the page, and a warm brand accent
// must never make passed checks look like problems.
describe('ring colours', () => {
  const all = ['ok', 'critical', 'high', 'medium', 'low', 'unknown'] as const;
  it.each(['light', 'dark'] as const)(
    '%s: every segment >= 3:1 on bg',
    (scheme) => {
      const t = createHealthTheme({ scheme });
      for (const col of ringColors(all, t)) {
        expect(contrast(col, t.colors.bg)).toBeGreaterThanOrEqual(3);
      }
    }
  );
  it.each(['#E5484D', '#FF6A00', '#FFD400', '#FF5A36', '#3049D1', '#00C2A8'])(
    'accent %s: passed segment is not a severity colour',
    (accent) => {
      for (const scheme of ['light', 'dark'] as const) {
        const t = createHealthTheme({ scheme, accent });
        const [passed] = ringColors(['ok'], t);
        const c = t.colors;
        expect([c.critical, c.high, c.medium]).not.toContain(passed);
        if (['#E5484D', '#FF6A00', '#FFD400', '#FF5A36'].includes(accent)) {
          expect(passed).toBe(c.ok);
        } else {
          expect(passed).toBe(c.accent);
        }
      }
    }
  );
});
