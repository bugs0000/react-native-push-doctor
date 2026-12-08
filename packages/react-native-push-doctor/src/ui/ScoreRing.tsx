import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useHealthUI } from './context';
import { getSvg } from './optional';

export interface ScoreRingProps {
  /** One colour per check, clockwise from 12 o'clock. */
  colors: readonly string[];
  size?: number;
  stroke?: number;
  /** Gap between segments, in px along the ring. */
  gap?: number;
  /** Content in the middle (count, check mark, spinner). */
  children?: ReactNode;
  /** Animate in on mount (skipped when reduce motion is on). */
  animate?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** SVG arc path from angle a0 to a1 (radians, 0 = 3 o'clock, clockwise). */
export function arcPath(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number
): string {
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** Segment angles for n checks. Exported for tests. */
export function segmentAngles(
  n: number,
  r: number,
  stroke: number,
  gap: number
): [number, number][] {
  if (n <= 0) {
    return [];
  }
  if (n === 1) {
    // Full circle drawn as two halves so the path is valid.
    return [
      [-Math.PI / 2, Math.PI / 2 - 0.0001],
      [Math.PI / 2, (3 * Math.PI) / 2 - 0.0001],
    ];
  }
  const step = (2 * Math.PI) / n;
  // Round caps extend the arc by stroke/2 on each side: subtract them from the gap budget.
  const g = Math.min((stroke + gap) / r, step * 0.6);
  return Array.from({ length: n }, (_, i) => {
    const a0 = -Math.PI / 2 + i * step + g / 2;
    return [a0, a0 + step - g] as [number, number];
  });
}

/**
 * Segmented ring: one arc per check, coloured by result. Falls back to a
 * horizontal segment bar when react-native-svg is not installed.
 */
export function ScoreRing({
  colors,
  size,
  stroke,
  gap,
  children,
  animate = true,
  accessibilityLabel,
  style,
  testID,
}: ScoreRingProps) {
  const { theme, svg, reduceMotion, rtl } = useHealthUI();
  const S = svg ? getSvg() : null;
  const sz = size ?? theme.ring.size;
  const sw = stroke ?? theme.ring.stroke;
  const gp = gap ?? theme.ring.gap;
  const anim = useRef(
    new Animated.Value(animate && !reduceMotion ? 0 : 1)
  ).current;

  useEffect(() => {
    if (!animate || reduceMotion) {
      anim.setValue(1);
      return;
    }
    Animated.timing(anim, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim, animate, reduceMotion]);

  if (!S) {
    return (
      <View
        testID={testID ?? 'health-segment-bar'}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={[{ flexDirection: 'row', gap: 3 }, style]}
      >
        {colors.map((c, i) => (
          <View
            key={i}
            style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c }}
          />
        ))}
      </View>
    );
  }

  const { Svg, Path } = S;
  const r = (sz - sw) / 2 - 1;
  const angles = segmentAngles(colors.length, r, sw, gp);
  // Reduced motion (or animate=false): plain View, no Animated node at all.
  const still = !animate || reduceMotion;
  const rotate = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-40deg', '0deg'],
  });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });

  return (
    <View
      testID={testID ?? 'health-score-ring'}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[{ width: sz, height: sz }, style]}
    >
      {still ? (
        <View
          style={{
            position: 'absolute',
            width: sz,
            height: sz,
            transform: rtl ? [{ scaleX: -1 }] : undefined,
          }}
        >
          <Svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`}>
            {angles.map(([a0, a1], i) => (
              <Path
                key={i}
                d={arcPath(sz / 2, sz / 2, r, a0, a1)}
                stroke={colors[colors.length === 1 ? 0 : i]}
                strokeWidth={sw}
                strokeLinecap={colors.length === 1 ? 'butt' : 'round'}
                fill="none"
              />
            ))}
          </Svg>
        </View>
      ) : (
        <Animated.View
          style={{
            position: 'absolute',
            width: sz,
            height: sz,
            opacity: anim,
            transform: [
              { rotate },
              { scale },
              ...(rtl ? [{ scaleX: -1 }] : []),
            ],
          }}
        >
          <Svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`}>
            {angles.map(([a0, a1], i) => (
              <Path
                key={i}
                d={arcPath(sz / 2, sz / 2, r, a0, a1)}
                stroke={colors[colors.length === 1 ? 0 : i]}
                strokeWidth={sw}
                strokeLinecap={colors.length === 1 ? 'butt' : 'round'}
                fill="none"
              />
            ))}
          </Svg>
        </Animated.View>
      )}
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </View>
    </View>
  );
}
