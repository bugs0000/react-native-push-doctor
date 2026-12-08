import {
  ActivityIndicator,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { HealthView } from './adapter';
import { deviceName, deviceOs } from './adapter';
import { useHealthUI } from './context';
import { Icon, T } from './primitives';
import { ScoreRing } from './ScoreRing';
import { fmt } from './strings';
import type { HealthTheme, ToneKey } from './theme';
import { tone } from './theme';

/** True for red-to-yellow hues (they would read as a severity colour). */
function isWarm(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m || !m[1]) {
    return false;
  }
  const n = parseInt(m[1], 16);
  const r = Math.floor(n / 65536) / 255;
  const g = (Math.floor(n / 256) % 256) / 255;
  const b = (n % 256) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.15) {
    return false; // grey-ish: no hue to confuse
  }
  let h =
    max === r
      ? ((g - b) / d) % 6
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h < 70 || h > 330;
}

/**
 * Ring colours. Like the brand mark: passed checks are calm accent segments,
 * only problems carry a severity colour, and "only you can check" segments
 * stay neutral (never green, never alarming). A red/orange/yellow brand
 * accent would look like a problem, so passed segments use `ok` then.
 * Override with `theme.ring.passedColor` / `unknownColor`.
 */
export function ringColors(
  segments: readonly ToneKey[],
  theme: HealthTheme
): string[] {
  const c = theme.colors;
  const passed = theme.ring.passedColor ?? (isWarm(c.accent) ? c.ok : c.accent);
  const unknown = theme.ring.unknownColor ?? c.textMuted;
  return segments.map((k) =>
    k === 'ok' ? passed : k === 'unknown' ? unknown : tone(theme, k).fg
  );
}

export interface HealthSummaryProps {
  view: HealthView | null;
  headline: string;
  sub: string;
  /** What the ring centre shows: number of things to fix (default) or the 0-100 score. */
  summaryValue?: 'count' | 'score';
  loading?: boolean;
  /** A full re-check is running. */
  checking?: boolean;
  /** When the shown report was generated (ISO). */
  checkedAt?: string | null;
  onRecheck?: () => void;
  /** Hide the device line + re-check button. */
  showMeta?: boolean;
  /** Hide the "Tuned for" chip. */
  showProfile?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function minutesAgo(iso: string | null | undefined): number {
  if (!iso) {
    return 0;
  }
  const t = Date.parse(iso);
  return Number.isFinite(t)
    ? Math.max(0, Math.floor((Date.now() - t) / 60000))
    : 0;
}

/** The hero: segmented ring + verdict + device line + re-check. */
export function HealthSummary({
  view,
  headline,
  sub,
  summaryValue = 'count',
  loading,
  checking,
  checkedAt,
  onRecheck,
  showMeta = true,
  showProfile = true,
  style,
  testID = 'health-summary',
}: HealthSummaryProps) {
  const { theme, strings, svg } = useHealthUI();
  const { fontScale, width } = useWindowDimensions();
  const c = theme.colors;
  const sp = theme.spacing;
  const stacked = fontScale > 1.35 || width < 340;

  const counts = view?.counts;
  const colors =
    view && !loading && view.segments.length
      ? ringColors(view.segments, theme)
      : Array(12).fill(c.track);
  const a11yRing = counts
    ? fmt(strings.summary.a11yRing, {
        problems: counts.problems,
        unknown: counts.unknown,
        passed: counts.ok,
        total: counts.total,
      })
    : headline;

  let center;
  if (loading || !counts) {
    center = <ActivityIndicator color={c.accent} />;
  } else if (counts.total === 0) {
    center = (
      <View style={{ alignItems: 'center' }} testID="health-summary-notchecked">
        <T variant="ringNumber" color={c.textMuted}>
          –
        </T>
        <T variant="small" color={c.textMuted} style={{ marginTop: -2 }}>
          {strings.summary.notCheckedShort}
        </T>
      </View>
    );
  } else if (summaryValue === 'score') {
    center = (
      <View style={{ alignItems: 'center' }}>
        <T variant="ringNumber">{view?.score ?? 0}</T>
        <T variant="small" color={c.textMuted}>
          {strings.summary.score}
        </T>
      </View>
    );
  } else if (counts.problems > 0) {
    center = (
      <View style={{ alignItems: 'center' }}>
        <T variant="ringNumber" testID="health-summary-count">
          {counts.problems}
        </T>
        <T variant="small" color={c.textMuted} style={{ marginTop: -2 }}>
          {strings.summary.toFix}
        </T>
      </View>
    );
  } else {
    center = (
      <View style={{ alignItems: 'center' }}>
        <Icon
          name="check"
          size={counts.unknown ? 34 : 44}
          color={c.ok}
          strokeWidth={2.6}
        />
        {counts.unknown > 0 ? (
          <T variant="small" color={c.textMuted}>
            {counts.unknown} {strings.summary.toConfirm}
          </T>
        ) : null}
      </View>
    );
  }

  const ringBlock = svg ? (
    <ScoreRing colors={colors} accessibilityLabel={a11yRing}>
      {center}
    </ScoreRing>
  ) : (
    <View style={{ width: 76, alignItems: 'center' }}>{center}</View>
  );

  const ago = minutesAgo(checkedAt);
  const profileName = view?.profile
    ? (strings.profileName[view.profile as keyof typeof strings.profileName] ??
      view.profile)
    : null;

  return (
    <View testID={testID} style={style}>
      <View
        accessible
        accessibilityRole="summary"
        accessibilityLabel={`${headline}. ${sub}`}
        style={{
          flexDirection: stacked ? 'column' : 'row',
          alignItems: stacked ? 'flex-start' : 'center',
          gap: stacked ? sp.lg : 20,
          paddingHorizontal: sp.xs,
          paddingTop: sp.md,
        }}
      >
        {ringBlock}
        <View style={{ flex: stacked ? undefined : 1 }}>
          <T variant="headline" accessibilityRole="header">
            {headline}
          </T>
          <T variant="body" color={c.textMuted} style={{ marginTop: sp.xs }}>
            {sub}
          </T>
        </View>
      </View>
      {!svg ? (
        <ScoreRing
          colors={colors}
          accessibilityLabel={a11yRing}
          style={{ marginTop: 14, marginHorizontal: sp.xs }}
        />
      ) : null}

      {showMeta && view ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: sp.md,
            marginTop: sp.xl,
            marginHorizontal: sp.xs,
            paddingTop: sp.md,
            borderTopWidth: 1,
            borderTopColor: c.border,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            {view.verdict !== 'notChecked' ? (
              <>
                <T variant="row" weight={theme.look === 'ios' ? '600' : '500'}>
                  {deviceName(view.device)}
                </T>
                <T
                  variant="caption"
                  color={c.textMuted}
                  style={{ marginTop: 2 }}
                >
                  {deviceOs(view.device)}
                </T>
              </>
            ) : null}
            <T variant="caption" color={c.textMuted}>
              {checking
                ? strings.meta.checking
                : ago < 1
                  ? strings.meta.checkedNow
                  : fmt(strings.meta.checkedAgo, { minutes: ago })}
            </T>
          </View>
          {onRecheck ? (
            <Pressable
              onPress={onRecheck}
              disabled={checking}
              accessibilityRole="button"
              accessibilityLabel={strings.meta.recheck}
              accessibilityState={{ busy: !!checking, disabled: !!checking }}
              hitSlop={8}
              testID="health-recheck"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: 44,
                paddingHorizontal: 12,
                marginEnd: -6,
                borderRadius: theme.radii.button,
                backgroundColor: pressed ? c.accentSoft : 'transparent',
                opacity: checking ? 0.5 : 1,
              })}
            >
              {checking ? (
                <ActivityIndicator size="small" color={c.accentText} />
              ) : (
                <Icon
                  name="refresh"
                  size={17}
                  color={c.accentText}
                  strokeWidth={2}
                />
              )}
              <T variant="button" color={c.accentText}>
                {strings.meta.recheck}
              </T>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {showProfile && profileName ? (
        <T
          variant="caption"
          color={c.textMuted}
          style={{ marginTop: sp.sm, marginHorizontal: sp.xs }}
        >
          {strings.tunedFor}{' '}
          <T variant="caption" weight={theme.look === 'ios' ? '600' : '500'}>
            {profileName}
          </T>
        </T>
      ) : null}
    </View>
  );
}
