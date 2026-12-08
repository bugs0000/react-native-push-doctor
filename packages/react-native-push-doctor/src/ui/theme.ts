/**
 * Theme for react-native-push-doctor/ui.
 *
 * Default values are IDENTICAL to design/health-screen.html (the design
 * mock). Change both together.
 *
 * Re-skin in one line: `createHealthTheme({ accent: '#E5484D' })` derives the
 * soft accent tints for light and dark from that one colour.
 */
import { Platform } from 'react-native';

export type ColorSchemeName = 'light' | 'dark';
export type PlatformLook = 'android' | 'ios';

export interface HealthColors {
  /** Screen background. */
  bg: string;
  /** Cards, grouped lists, sheets. */
  surface: string;
  /** Chips, skeletons, step tiles, code blocks. */
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  /** Primary action colour (Fix buttons, links). The one re-skin token. */
  accent: string;
  /** Text/icon colour on top of `accent`. */
  onAccent: string;
  /** Accent used as text on surface (passes 4.5:1). */
  accentText: string;
  /** Tinted accent background (tonal buttons, banners). */
  accentSoft: string;
  ok: string;
  okText: string;
  okSoft: string;
  critical: string;
  criticalSoft: string;
  /** Outline on critical cards. */
  criticalLine: string;
  high: string;
  highText: string;
  highSoft: string;
  medium: string;
  mediumSoft: string;
  low: string;
  lowSoft: string;
  /** "Only you can check this" (status unknown). */
  unknown: string;
  unknownSoft: string;
  info: string;
  /** Ring track (loading). */
  track: string;
  /** Modal scrim. */
  scrim: string;
}

export interface HealthRadii {
  card: number;
  group: number;
  button: number;
  chip: number;
  sheet: number;
  icon: number;
}

export interface HealthSpacing {
  xxs: number;
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
  /** Horizontal screen padding. */
  screen: number;
}

export interface TextStyleToken {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700' | 'normal' | 'bold';
  letterSpacing?: number;
}

export interface HealthTypography {
  /** undefined = platform system font (San Francisco / Roboto). */
  fontFamily?: string;
  /** Monospace for the developer panel. */
  monoFamily: string;
  largeTitle: TextStyleToken;
  headline: TextStyleToken;
  ringNumber: TextStyleToken;
  sheetTitle: TextStyleToken;
  cardTitle: TextStyleToken;
  section: TextStyleToken;
  body: TextStyleToken;
  row: TextStyleToken;
  button: TextStyleToken;
  caption: TextStyleToken;
  small: TextStyleToken;
  /** Upper bound for Dynamic Type / font scale on every Text. */
  maxFontSizeMultiplier: number;
}

export interface HealthTheme {
  scheme: ColorSchemeName;
  look: PlatformLook;
  colors: HealthColors;
  radii: HealthRadii;
  spacing: HealthSpacing;
  typography: HealthTypography;
  ring: {
    size: number;
    stroke: number;
    gap: number;
    /**
     * Optional (8 Dec redesign). Segment colour for a passed check.
     * Default: `colors.accent`, so the ring reads like the brand mark
     * (calm segments, only problems coloured); `colors.ok` when the accent
     * is red, orange or yellow (it would read as a problem).
     */
    passedColor?: string;
    /** Optional. Segment colour for a check only the user can confirm. Default: `colors.textMuted`. */
    unknownColor?: string;
  };
  /**
   * Card elevation. Default false: flat surfaces with a hairline border.
   * Set to true for the soft drop shadow of earlier versions.
   */
  shadow: boolean;
}

export const LIGHT_COLORS: HealthColors = {
  bg: '#F3F5F9',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF1F6',
  border: '#DFE4EC',
  text: '#141B2D',
  textMuted: '#566177',
  textFaint: '#8A93A6',
  accent: '#3049D1',
  onAccent: '#FFFFFF',
  accentText: '#2A40BD',
  accentSoft: '#EBEEFC',
  ok: '#1D8058',
  okText: '#136B47',
  okSoft: '#E5F3EC',
  critical: '#C8283E',
  criticalSoft: '#FBEAEC',
  criticalLine: 'rgba(200,40,62,0.28)',
  high: '#C2500C',
  highText: '#9A3F06',
  highSoft: '#FCEFE6',
  medium: '#A06F00',
  mediumSoft: '#FAF1DD',
  low: '#66718A',
  lowSoft: '#EDF0F5',
  unknown: '#3F485D',
  unknownSoft: '#ECEEF3',
  info: '#566177',
  track: '#E1E5EC',
  scrim: 'rgba(8,12,22,0.45)',
};

export const DARK_COLORS: HealthColors = {
  bg: '#0F1524',
  surface: '#171F31',
  surfaceMuted: '#1F283C',
  border: '#29334A',
  text: '#EDF1F8',
  textMuted: '#9DA8BD',
  textFaint: '#6D788F',
  accent: '#8EA1FF',
  onAccent: '#0F1524',
  accentText: '#A7B6FF',
  accentSoft: '#222C4D',
  ok: '#4CC491',
  okText: '#6ED9A8',
  okSoft: '#15342A',
  critical: '#FF7385',
  criticalSoft: '#3A1C26',
  criticalLine: 'rgba(255,115,133,0.35)',
  high: '#FF9550',
  highText: '#FFB07A',
  highSoft: '#3A2618',
  medium: '#E7B94A',
  mediumSoft: '#342B16',
  low: '#9DA8BD',
  lowSoft: '#232B3D',
  unknown: '#C9D0DE',
  unknownSoft: '#252D40',
  info: '#9DA8BD',
  track: '#273049',
  scrim: 'rgba(0,0,0,0.55)',
};

const RADII: Record<PlatformLook, HealthRadii> = {
  android: { card: 16, group: 16, button: 999, chip: 999, sheet: 28, icon: 8 },
  ios: { card: 12, group: 12, button: 10, chip: 999, sheet: 14, icon: 8 },
};

const SPACING: HealthSpacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  screen: 16,
};

function typographyFor(look: PlatformLook): HealthTypography {
  const ios = look === 'ios';
  // Android: Material weights (500 = medium); iOS: SF semibold/bold.
  const strong = ios ? '600' : '500';
  return {
    fontFamily: undefined,
    monoFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    largeTitle: ios
      ? { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.37 }
      : { fontSize: 22, lineHeight: 28, fontWeight: '400' },
    headline: {
      fontSize: 22,
      lineHeight: 27,
      fontWeight: ios ? '700' : '500',
      letterSpacing: ios ? -0.4 : 0,
    },
    ringNumber: {
      fontSize: 34,
      lineHeight: 38,
      fontWeight: ios ? '600' : '500',
      letterSpacing: -0.8,
    },
    sheetTitle: ios
      ? { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 }
      : { fontSize: 24, lineHeight: 30, fontWeight: '400' },
    cardTitle: ios
      ? { fontSize: 16, lineHeight: 21, fontWeight: '600', letterSpacing: -0.2 }
      : { fontSize: 16, lineHeight: 22, fontWeight: '500' },
    section: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: strong,
      letterSpacing: ios ? -0.08 : 0.1,
    },
    body: { fontSize: ios ? 15 : 14, lineHeight: 20, fontWeight: '400' },
    row: {
      fontSize: ios ? 16 : 15,
      lineHeight: 21,
      fontWeight: ios ? '400' : '500',
    },
    button: {
      fontSize: ios ? 15 : 14,
      lineHeight: 20,
      fontWeight: strong,
      letterSpacing: ios ? -0.1 : 0.1,
    },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
    small: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
    maxFontSizeMultiplier: 1.8,
  };
}

// ---------------------------------------------------------------------------
// Colour helpers (no dependency)
// ---------------------------------------------------------------------------

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m || !m[1]) {
    return null;
  }
  let h = m[1];
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const n = parseInt(h, 16);
  return [Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256];
}

function toHex(rgb: [number, number, number]): string {
  return (
    '#' +
    rgb
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase()
  );
}

/** Mix `a` toward `b` by `t` (0..1). Non-hex input returns `a`. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  if (!pa || !pb) {
    return a;
  }
  return toHex([
    pa[0] + (pb[0] - pa[0]) * t,
    pa[1] + (pb[1] - pa[1]) * t,
    pa[2] + (pb[2] - pa[2]) * t,
  ]);
}

/** WCAG relative luminance (0..1); 0.5 for non-hex input. */
export function luminance(hex: string): number {
  const p = parseHex(hex);
  if (!p) {
    return 0.5;
  }
  const [r, g, b] = p.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

export interface CreateThemeOptions {
  scheme?: ColorSchemeName;
  look?: PlatformLook;
  /**
   * One brand colour; derives onAccent, accentText and accentSoft. A mid-tone
   * colour that fails 4.5:1 with both white and dark labels is shifted
   * slightly darker/lighter for button fills. Use `overrides.colors.accent`
   * to force an exact value.
   */
  accent?: string;
  /** Any token override (applied last). */
  overrides?: DeepPartial<HealthTheme>;
}

function deepMerge<T>(base: T, patch: DeepPartial<T> | undefined): T {
  if (!patch) {
    return base;
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (v === undefined) {
      continue;
    }
    const cur = out[k];
    if (
      v !== null &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      cur !== null &&
      typeof cur === 'object'
    ) {
      out[k] = deepMerge(cur, v as DeepPartial<typeof cur>);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

export function defaultLook(): PlatformLook {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

export function createHealthTheme(
  options: CreateThemeOptions = {}
): HealthTheme {
  const scheme = options.scheme ?? 'light';
  const look = options.look ?? defaultLook();
  const colors: HealthColors = {
    ...(scheme === 'dark' ? DARK_COLORS : LIGHT_COLORS),
  };
  if (options.accent) {
    const a = options.accent;
    // Button label: whichever of white / ink reads better on the brand colour.
    const ink = '#0F1524';
    const onAccent =
      contrast(a, '#FFFFFF') >= contrast(a, ink) ? '#FFFFFF' : ink;
    // Mid-tone brands (e.g. #E5484D, #7A7A7A) pass 4.5:1 with neither: nudge
    // the fill away from the label colour until the label is readable.
    let fill = a;
    for (let i = 0; i < 20 && contrast(fill, onAccent) < 4.5; i++) {
      fill = mix(fill, onAccent === '#FFFFFF' ? '#000000' : '#FFFFFF', 0.08);
    }
    colors.accent = fill;
    colors.onAccent = onAccent;
    colors.accentSoft = mix(colors.surface, a, scheme === 'dark' ? 0.22 : 0.11);
    // Link / tonal-button text must read on both the surface and the tint.
    const toward = scheme === 'dark' ? '#FFFFFF' : '#000000';
    let t = a;
    for (
      let i = 0;
      i < 20 &&
      (contrast(t, colors.surface) < 4.5 ||
        contrast(t, colors.accentSoft) < 4.5);
      i++
    ) {
      t = mix(t, toward, 0.15);
    }
    colors.accentText = t;
  }
  const base: HealthTheme = {
    scheme,
    look,
    colors,
    radii: { ...RADII[look] },
    spacing: { ...SPACING },
    typography: typographyFor(look),
    ring: { size: 108, stroke: 8, gap: 4 },
    shadow: false,
  };
  return deepMerge(base, options.overrides);
}

export const lightTheme: HealthTheme = createHealthTheme({ scheme: 'light' });
export const darkTheme: HealthTheme = createHealthTheme({ scheme: 'dark' });

/** Severity / group -> [strong colour, soft background]. */
export type ToneKey =
  'critical' | 'high' | 'medium' | 'low' | 'unknown' | 'ok' | 'info';

export function tone(
  theme: HealthTheme,
  key: ToneKey
): { fg: string; bg: string } {
  const c = theme.colors;
  switch (key) {
    case 'critical':
      return { fg: c.critical, bg: c.criticalSoft };
    case 'high':
      return { fg: c.high, bg: c.highSoft };
    case 'medium':
      return { fg: c.medium, bg: c.mediumSoft };
    case 'low':
      return { fg: c.low, bg: c.lowSoft };
    case 'unknown':
      return { fg: c.unknown, bg: c.unknownSoft };
    case 'ok':
      return { fg: c.ok, bg: c.okSoft };
    default:
      return { fg: c.info, bg: c.surfaceMuted };
  }
}
