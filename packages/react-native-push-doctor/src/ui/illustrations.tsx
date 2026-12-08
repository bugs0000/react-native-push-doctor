/**
 * Step illustrations: tiny vector phone screens drawn with plain Views, so
 * they work with or without react-native-svg. Same drawings as the design
 * mock (design/health-screen.html, miniPhone()).
 */
import { View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { useHealthUI } from './context';
import type { StepArt } from './steps';

const W = 104;
const H = 150;

function Bar({
  x,
  y,
  w,
  h = 5,
  color,
  opacity = 1,
}: {
  x: number;
  y: number;
  w: number;
  h?: number;
  color: string;
  opacity?: number;
}) {
  return (
    <View
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        borderRadius: h / 2,
        backgroundColor: color,
        opacity,
      }}
    />
  );
}

function Dot({
  x,
  y,
  r,
  color,
  ring,
}: {
  x: number;
  y: number;
  r: number;
  color: string;
  ring?: number;
}) {
  const s: ViewStyle = {
    position: 'absolute',
    left: x - r,
    top: y - r,
    width: r * 2,
    height: r * 2,
    borderRadius: r,
  };
  return (
    <View
      style={[
        s,
        ring
          ? { borderWidth: ring, borderColor: color }
          : { backgroundColor: color },
      ]}
    />
  );
}

export interface StepIllustrationProps {
  art: StepArt;
  /** Rendered width; height keeps the 104:150 ratio. */
  width?: number;
}

export function StepIllustration({ art, width = W }: StepIllustrationProps) {
  const { theme } = useHealthUI();
  const c = theme.colors;
  const k = width / W;
  const rows = (hi: number) =>
    [0, 1, 2, 3].map((i) => {
      const y = 48 + i * 19;
      const on = i === hi;
      return (
        <View key={i}>
          {on ? (
            <View
              style={{
                position: 'absolute',
                left: 4,
                top: y - 6,
                width: 68,
                height: 17,
                borderRadius: 5,
                backgroundColor: c.accentSoft,
              }}
            />
          ) : null}
          <View
            style={{
              position: 'absolute',
              left: 9,
              top: y - 1,
              width: 7,
              height: 7,
              borderRadius: 2,
              backgroundColor: on ? c.accent : c.border,
            }}
          />
          <Bar
            x={20}
            y={y}
            w={on ? 26 : 34 - i * 3}
            color={on ? c.accentText : c.textFaint}
            opacity={on ? 1 : 0.5}
          />
        </View>
      );
    });

  let inner;
  switch (art) {
    case 'tap-row':
    case 'find-app':
      inner = (
        <>
          {art === 'find-app' ? (
            <View
              style={{
                position: 'absolute',
                left: 8,
                top: 22,
                width: 60,
                height: 12,
                borderRadius: 6,
                backgroundColor: c.surfaceMuted,
              }}
            />
          ) : (
            <Dot x={38} y={31} r={7} color={c.accent} />
          )}
          {rows(art === 'find-app' ? 1 : 2)}
          <Dot
            x={59}
            y={art === 'find-app' ? 69 : 88}
            r={9}
            color={c.accent}
            ring={1.6}
          />
          <Dot
            x={59}
            y={art === 'find-app' ? 69 : 88}
            r={3.5}
            color={c.accent}
          />
        </>
      );
      break;
    case 'choose-option':
      inner = (
        <>
          <Bar x={10} y={28} w={40} h={7} color={c.text} opacity={0.8} />
          {[0, 1, 2].map((i) => {
            const y = 52 + i * 26;
            const on = i === 0;
            return (
              <View key={i}>
                <Dot
                  x={13}
                  y={y}
                  r={5}
                  color={on ? c.accent : c.textFaint}
                  ring={1.6}
                />
                {on ? <Dot x={13} y={y} r={2.4} color={c.accent} /> : null}
                <Bar
                  x={23}
                  y={y - 5}
                  w={on ? 36 : 30}
                  color={on ? c.text : c.textFaint}
                  opacity={on ? 0.85 : 0.5}
                />
                <Bar
                  x={23}
                  y={y + 3}
                  w={40 - i * 4}
                  h={3.5}
                  color={c.textFaint}
                  opacity={0.35}
                />
              </View>
            );
          })}
        </>
      );
      break;
    case 'toggle':
      inner = (
        <>
          <Bar x={10} y={28} w={40} h={7} color={c.text} opacity={0.8} />
          {[0, 1, 2].map((i) => {
            const y = 52 + i * 24;
            const on = i === 0;
            return (
              <View key={i}>
                {on ? (
                  <View
                    style={{
                      position: 'absolute',
                      left: 4,
                      top: y - 8,
                      width: 68,
                      height: 18,
                      borderRadius: 5,
                      backgroundColor: c.accentSoft,
                    }}
                  />
                ) : null}
                <Bar
                  x={9}
                  y={y - 2}
                  w={on ? 30 : 26}
                  color={on ? c.text : c.textFaint}
                  opacity={on ? 0.85 : 0.5}
                />
                <View
                  style={{
                    position: 'absolute',
                    left: 50,
                    top: y - 5,
                    width: 18,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: on ? c.accent : c.border,
                  }}
                />
                <Dot x={on ? 63 : 55} y={y} r={3.5} color={c.surface} />
              </View>
            );
          })}
        </>
      );
      break;
    default:
      inner = (
        <>
          <View
            style={{
              position: 'absolute',
              left: 20,
              top: 34,
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: c.okSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: 14,
                height: 8,
                borderStartWidth: 3,
                borderBottomWidth: 3,
                borderColor: c.ok,
                transform: [{ rotate: '-45deg' }],
                marginTop: -3,
              }}
            />
          </View>
          <Bar x={16} y={82} w={44} h={6} color={c.text} opacity={0.8} />
          <Bar x={22} y={94} w={32} h={4} color={c.textFaint} opacity={0.45} />
          <Bar x={12} y={119} w={52} h={3} color={c.textFaint} opacity={0.4} />
        </>
      );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height: H * k,
        borderRadius: 16 * k,
        backgroundColor: c.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <View style={{ width: W, height: H, transform: [{ scale: k }] }}>
        <View
          style={{
            position: 'absolute',
            left: 14,
            top: 10,
            width: 76,
            height: 134,
            borderRadius: 12,
            backgroundColor: c.surface,
            borderWidth: 1.5,
            borderColor: c.border,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              position: 'absolute',
              left: 26,
              top: 5,
              width: 24,
              height: 4,
              borderRadius: 2,
              backgroundColor: c.border,
            }}
          />
          {inner}
        </View>
      </View>
    </View>
  );
}
