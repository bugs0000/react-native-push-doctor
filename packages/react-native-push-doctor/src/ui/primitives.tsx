/**
 * Text, icons and severity glyphs. Icons are drawn with react-native-svg when
 * it is installed; otherwise a plain-text glyph keeps meaning (never colour
 * alone: every severity glyph also has a distinct character).
 */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextProps, TextStyle, ViewStyle } from 'react-native';
import { useHealthUI } from './context';
import { getSvg } from './optional';
import type { HealthTypography, ToneKey } from './theme';
import { contrast, tone } from './theme';

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

export type TypeVariant = Exclude<
  keyof HealthTypography,
  'fontFamily' | 'monoFamily' | 'maxFontSizeMultiplier'
>;

export interface TProps extends TextProps {
  variant?: TypeVariant;
  color?: string;
  weight?: TextStyle['fontWeight'];
  mono?: boolean;
  style?: StyleProp<TextStyle>;
  children?: ReactNode;
}

/** Themed Text with Dynamic Type capped at theme.typography.maxFontSizeMultiplier. */
export function T({
  variant = 'body',
  color,
  weight,
  mono,
  style,
  ...rest
}: TProps) {
  const { theme } = useHealthUI();
  const ty = theme.typography;
  const tok = ty[variant];
  return (
    <Text
      maxFontSizeMultiplier={ty.maxFontSizeMultiplier}
      {...rest}
      style={[
        {
          fontSize: tok.fontSize,
          lineHeight: tok.lineHeight,
          fontWeight: weight ?? tok.fontWeight,
          letterSpacing: tok.letterSpacing,
          color: color ?? theme.colors.text,
          fontFamily: mono ? ty.monoFamily : ty.fontFamily,
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    />
  );
}

// ---------------------------------------------------------------------------
// Icons (24x24 grid, 1.8 stroke). Same drawings as design/health-screen.html.
// ---------------------------------------------------------------------------

type Shape =
  | { p: string; fill?: boolean }
  | { c: [number, number, number]; fill?: boolean }
  | { r: [number, number, number, number, number] };

export const ICONS = {
  bellOff: [
    {
      p: 'M8.6 4.1A6 6 0 0 1 18 9v3.6l1.6 2.6M6 9v3.6L4 17h11M10 20a2 2 0 0 0 4 0M3 3l18 18',
    },
  ],
  bell: [{ p: 'M6 9a6 6 0 1 1 12 0v3.6L20 17H4l2-4.4zM10 20a2 2 0 0 0 4 0' }],
  battery: [{ r: [3, 7, 16, 10, 2.5] }, { p: 'M21 10.5v3M7 10v4' }],
  moon: [{ p: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z' }],
  zzz: [{ p: 'M4 6h6l-6 7h6M13 12h5l-5 6h5' }],
  history: [
    { p: 'M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5M3.5 4v4.5H8M12 8v4.5l3 1.5' },
  ],
  refresh: [
    {
      p: 'M20 11a8 8 0 0 0-14.3-4.6L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.6L20 15.5M20 20v-4.5h-4.5',
    },
  ],
  share: [
    {
      p: 'M12 15V3.5M8 7.5l4-4 4 4M6 11H5a1 1 0 0 0-1 1v7.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V12a1 1 0 0 0-1-1h-1',
    },
  ],
  code: [{ p: 'M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5' }],
  back: [{ p: 'M15 5l-7 7 7 7' }],
  arrowBack: [{ p: 'M20 12H5M11 6l-6 6 6 6' }],
  chev: [{ p: 'M9 5l7 7-7 7' }],
  chevDown: [{ p: 'M5 9l7 7 7-7' }],
  check: [{ p: 'M5 12.5l4.5 4.5L19 7.5' }],
  close: [{ p: 'M6 6l12 12M18 6L6 18' }],
  focus: [
    { c: [12, 12, 8.5] },
    { p: 'M12 3.5a8.5 8.5 0 0 0 0 17z', fill: true },
  ],
  bolt: [{ p: 'M13 3 5 13.5h6L10 21l8-10.5h-6z' }],
  layers: [{ p: 'M12 4 3 9l9 5 9-5zM3 14l9 5 9-5' }],
  sync: [
    {
      p: 'M4 12a8 8 0 0 1 13.7-5.6M20 12a8 8 0 0 1-13.7 5.6M18 3v4h-4M6 21v-4h4',
    },
  ],
  phone: [{ r: [6.5, 2.5, 11, 19, 2.5] }, { p: 'M10.5 18.5h3' }],
  shield: [
    { p: 'M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6z' },
    { p: 'M9 12l2.2 2.2L15.5 10' },
  ],
  wifi: [
    {
      p: 'M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0',
    },
    { c: [12, 19.2, 1.1], fill: true },
  ],
  key: [{ c: [8, 15, 4] }, { p: 'M11 12l8-8M16 7l2.5 2.5M14 9l2 2' }],
  alarm: [
    { c: [12, 13, 7.5] },
    { p: 'M12 9v4.2l2.6 1.6M4 5l3-2.5M20 5l-3-2.5' },
  ],
  sound: [
    {
      p: 'M4 9.5h3.5L12 5v14l-4.5-4.5H4zM16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
    },
  ],
  lock: [{ r: [5, 10.5, 14, 10, 2.5] }, { p: 'M8 10.5V8a4 4 0 0 1 8 0v2.5' }],
  pause: [{ r: [6.5, 5, 3.5, 14, 1] }, { r: [14, 5, 3.5, 14, 1] }],
  rocket: [
    {
      p: 'M12 3c3 2 5 5.5 5 9.5L15 16H9l-2-3.5C7 8.5 9 5 12 3zM9 16l-2 4M15 16l2 4M12 16v4',
    },
    { c: [12, 10, 1.6] },
  ],
  fullscreen: [{ p: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' }],
  data: [{ p: 'M7 20V9M12 20V4M17 20v-7' }],
  question: [
    { c: [12, 12, 8.5] },
    { p: 'M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6' },
    { c: [12, 17, 0.6], fill: true },
  ],
  info: [
    { c: [12, 12, 8.5] },
    { p: 'M12 11v5.5' },
    { c: [12, 8, 0.6], fill: true },
  ],
  badge: [{ r: [4, 6, 14, 14, 3] }, { c: [18, 6, 3], fill: true }],
} satisfies Record<string, readonly Shape[]>;

export type IconName = keyof typeof ICONS;

/** Text fallbacks (no emoji; plain symbols that render in system fonts). */
const FALLBACK: Partial<Record<IconName, string>> = {
  check: '✓',
  close: '×',
  chev: '›',
  chevDown: '⌄',
  back: '‹',
  arrowBack: '←',
  refresh: '↻',
  share: '↑',
  code: '</>',
  question: '?',
  info: 'i',
};

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** Mirror horizontally in RTL (arrows, chevrons). */
  flipRtl?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Icon({
  name,
  size = 22,
  color,
  strokeWidth = 1.8,
  flipRtl,
  style,
}: IconProps) {
  const { theme, svg, rtl } = useHealthUI();
  const c = color ?? theme.colors.text;
  const flip = flipRtl && rtl ? { transform: [{ scaleX: -1 }] } : null;
  const S = svg ? getSvg() : null;
  if (!S) {
    const g = FALLBACK[name] ?? '•';
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            alignItems: 'center',
            justifyContent: 'center',
          },
          flip,
          style,
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text
          allowFontScaling={false}
          style={{
            color: c,
            fontSize: Math.round(size * (g.length > 1 ? 0.5 : 0.8)),
            fontWeight: '600',
            lineHeight: size,
          }}
        >
          {g}
        </Text>
      </View>
    );
  }
  const { Svg, Path, Circle, Rect } = S;
  const shapes = ICONS[name] as readonly Shape[];
  return (
    <View
      style={[{ width: size, height: size }, flip, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {shapes.map((s, i) => {
          const common = {
            stroke: c,
            strokeWidth,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            fill: 'fill' in s && s.fill ? c : 'none',
          };
          if ('p' in s) {
            return <Path key={i} d={s.p} {...common} />;
          }
          if ('c' in s) {
            return (
              <Circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.c[2]} {...common} />
            );
          }
          return (
            <Rect
              key={i}
              x={s.r[0]}
              y={s.r[1]}
              width={s.r[2]}
              height={s.r[3]}
              rx={s.r[4]}
              {...common}
            />
          );
        })}
      </Svg>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Severity glyph: shape + colour + character
// ---------------------------------------------------------------------------

const GLYPH_CHAR: Record<ToneKey, string> = {
  critical: '!',
  high: '!',
  medium: '!',
  low: '•',
  unknown: '?',
  ok: '✓',
  info: 'i',
};

export function SevGlyph({
  kind,
  size = 18,
}: {
  kind: ToneKey;
  size?: number;
}) {
  const { theme, svg } = useHealthUI();
  const c = tone(theme, kind).fg;
  const S = svg ? getSvg() : null;
  const hidden = {
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants' as const,
  };
  if (!S) {
    const outline = kind === 'low' || kind === 'info';
    const square = kind === 'critical';
    return (
      <View
        {...hidden}
        style={{
          width: size,
          height: size,
          borderRadius: square ? size * 0.28 : size / 2,
          backgroundColor: outline ? 'transparent' : c,
          borderWidth: outline ? 1.8 : 0,
          borderColor: c,
          alignItems: 'center',
          justifyContent: 'center',
          transform: square ? [{ rotate: '0deg' }] : undefined,
        }}
      >
        <Text
          allowFontScaling={false}
          style={{
            color: outline
              ? c
              : contrast(c, '#FFFFFF') >= contrast(c, theme.colors.bg)
                ? '#FFFFFF'
                : theme.colors.bg,
            fontSize: size * 0.62,
            fontWeight: '800',
            lineHeight: size,
          }}
        >
          {GLYPH_CHAR[kind]}
        </Text>
      </View>
    );
  }
  const { Svg, Path, Circle } = S;
  // Inner mark: white on deep fills, page ink on light (dark-theme) fills.
  const w =
    contrast(c, '#FFFFFF') >= contrast(c, theme.colors.bg)
      ? '#FFFFFF'
      : theme.colors.bg;
  let body: ReactNode;
  switch (kind) {
    case 'critical':
      body = (
        <>
          <Path
            d="M6.3 1.5h5.4l3.8 3.8v5.4l-3.8 3.8H6.3l-3.8-3.8V5.3z"
            fill={c}
          />
          <Path
            d="M9 5v4.4"
            stroke={w}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Circle cx={9} cy={12.2} r={1.05} fill={w} />
        </>
      );
      break;
    case 'high':
      body = (
        <>
          <Path
            d="M9 1.8 16.6 15a.9.9 0 0 1-.8 1.4H2.2a.9.9 0 0 1-.8-1.4z"
            fill={c}
          />
          <Path
            d="M9 6.6v4.2"
            stroke={w}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Circle cx={9} cy={13.5} r={1.05} fill={w} />
        </>
      );
      break;
    case 'medium':
      body = (
        <>
          <Circle cx={9} cy={9} r={7.5} fill={c} />
          <Path
            d="M9 5.2v4.4"
            stroke={w}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Circle cx={9} cy={12.4} r={1.05} fill={w} />
        </>
      );
      break;
    case 'low':
      body = (
        <>
          <Circle
            cx={9}
            cy={9}
            r={6.75}
            fill="none"
            stroke={c}
            strokeWidth={2}
          />
          <Circle cx={9} cy={9} r={2.4} fill={c} />
        </>
      );
      break;
    case 'unknown':
      body = (
        <>
          <Circle cx={9} cy={9} r={7.5} fill={c} />
          <Path
            d="M7 7.2a2 2 0 1 1 2.7 1.9c-.5.2-.7.6-.7 1.1v.5"
            stroke={w}
            strokeWidth={1.7}
            strokeLinecap="round"
            fill="none"
          />
          <Circle cx={9} cy={12.9} r={1} fill={w} />
        </>
      );
      break;
    case 'ok':
      body = (
        <>
          <Circle cx={9} cy={9} r={7.5} fill={c} />
          <Path
            d="M5.6 9.2l2.3 2.3 4.5-4.7"
            stroke={w}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
      break;
    default:
      body = (
        <>
          <Circle
            cx={9}
            cy={9}
            r={6.75}
            fill="none"
            stroke={c}
            strokeWidth={1.8}
          />
          <Path
            d="M9 8.2v4.2"
            stroke={c}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Circle cx={9} cy={5.7} r={1} fill={c} />
        </>
      );
  }
  return (
    <View {...hidden} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 18 18">
        {body}
      </Svg>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Item -> icon
// ---------------------------------------------------------------------------

const ITEM_ICON: Record<string, IconName> = {
  'android.notifications.permission-denied': 'bellOff',
  'android.notifications.blocked': 'bellOff',
  'android.notifications.paused': 'pause',
  'android.channel.blocked': 'bellOff',
  'android.channel.missing': 'bell',
  'android.channel.low-importance': 'bell',
  'android.channel-group.blocked': 'bellOff',
  'android.battery.restricted': 'battery',
  'android.battery.optimized': 'battery',
  'android.battery.saver-on': 'battery',
  'android.standby.bucket': 'zzz',
  'android.hibernation.eligible': 'pause',
  'android.data-saver.restricted': 'data',
  'android.process.killed': 'history',
  'android.boot.autostart-blocked': 'rocket',
  'android.exact-alarm.denied': 'alarm',
  'android.fsi.denied': 'fullscreen',
  'android.dnd.active': 'moon',
  'android.gms.unavailable': 'shield',
  'fcm.token.missing': 'key',
  'fcm.priority.downgraded': 'bolt',
  'oem.autostart': 'rocket',
  'oem.background-activity': 'sync',
  'oem.app-launch': 'rocket',
  'oem.sleeping-apps': 'moon',
  'oem.battery': 'battery',
  'oem.miui.optimization-off': 'info',
  'oem.sony.stamina': 'battery',
  'ios.notifications.denied': 'bellOff',
  'ios.notifications.not-determined': 'bell',
  'ios.notifications.provisional': 'bell',
  'ios.alerts.disabled': 'bell',
  'ios.sound.disabled': 'sound',
  'ios.badge.disabled': 'badge',
  'ios.lockscreen.disabled': 'lock',
  'ios.notification-center.disabled': 'layers',
  'ios.time-sensitive.disabled': 'bolt',
  'ios.critical-alerts.disabled': 'alarm',
  'ios.scheduled-summary.enabled': 'layers',
  'ios.background-refresh.disabled': 'sync',
  'ios.low-power-mode.on': 'battery',
  'ios.focus.active': 'focus',
  'apns.registration.missing': 'key',
  'device.info': 'phone',
};

export function iconForItem(id: string): IconName {
  if (ITEM_ICON[id]) {
    return ITEM_ICON[id];
  }
  if (id.startsWith('probe.') || id.startsWith('oem.')) {
    return 'rocket';
  }
  return 'bell';
}

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
