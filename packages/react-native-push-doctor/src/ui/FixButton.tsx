import { ActivityIndicator, Pressable, View } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useHealthUI } from './context';
import type { IconName } from './primitives';
import { Icon, T } from './primitives';

export type FixButtonVariant = 'primary' | 'tonal' | 'ghost' | 'surface';

export interface FixButtonProps extends Omit<
  PressableProps,
  'style' | 'children'
> {
  label: string;
  variant?: FixButtonVariant;
  icon?: IconName;
  loading?: boolean;
  /** Stretch to the container width. */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** One-tap action button. 44pt minimum target, platform ripple / dim. */
export function FixButton({
  label,
  variant = 'primary',
  icon,
  loading,
  block,
  disabled,
  style,
  accessibilityLabel,
  ...rest
}: FixButtonProps) {
  const { theme } = useHealthUI();
  const c = theme.colors;
  const android = theme.look === 'android';
  const palette: Record<FixButtonVariant, { bg: string; fg: string }> = {
    primary: { bg: c.accent, fg: c.onAccent },
    tonal: { bg: c.accentSoft, fg: c.accentText },
    ghost: { bg: 'transparent', fg: c.accentText },
    surface: { bg: c.surface, fg: c.text },
  };
  const p = palette[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      android_ripple={
        android
          ? {
              color:
                variant === 'primary' ? 'rgba(255,255,255,0.22)' : c.accentSoft,
              borderless: false,
            }
          : undefined
      }
      hitSlop={
        variant === 'ghost' ? { top: 4, bottom: 4, left: 10, right: 10 } : 4
      }
      style={({ pressed }) => [
        {
          minHeight: android ? 40 : 44,
          paddingHorizontal: variant === 'ghost' ? 4 : android ? 20 : 16,
          borderRadius: theme.radii.button,
          backgroundColor: p.bg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          overflow: 'hidden',
          alignSelf: block ? 'stretch' : 'flex-start',
          opacity: off ? 0.55 : !android && pressed ? 0.7 : 1,
        },
        variant === 'surface' && theme.shadow
          ? {
              shadowColor: '#141B2D',
              shadowOpacity: 0.06,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 1,
            }
          : variant === 'surface'
            ? { borderWidth: 1, borderColor: c.border }
            : null,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={p.fg} />
      ) : icon ? (
        <Icon name={icon} size={18} color={p.fg} strokeWidth={2} />
      ) : null}
      <View style={{ paddingVertical: 10, flexShrink: 1 }}>
        <T
          variant="button"
          color={p.fg}
          numberOfLines={2}
          style={{ textAlign: 'center' }}
        >
          {label}
        </T>
      </View>
    </Pressable>
  );
}
