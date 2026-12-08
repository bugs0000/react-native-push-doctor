/**
 * Example-app chrome (tab bar, chips, plain screens) drawn with the same
 * tokens as react-native-push-doctor/ui, so the demo shell and the library
 * screen read as one product in light and dark.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme } from 'react-native';
import { DARK_COLORS, LIGHT_COLORS } from 'react-native-push-doctor/ui';
import type { HealthColors } from 'react-native-push-doctor/ui';

export function usePalette(): HealthColors {
  return useColorScheme() === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

/** Filter / mode chip: hairline outline; selected = ink fill. */
export function Chip({
  label,
  on,
  onPress,
  testID,
}: {
  label: ReactNode;
  on?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      testID={testID}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [
        chipStyles.chip,
        {
          borderColor: on ? c.text : c.border,
          backgroundColor: on ? c.text : pressed ? c.surfaceMuted : c.surface,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.6}
        style={[chipStyles.text, { color: on ? c.bg : c.text }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const chipStyles = StyleSheet.create({
  chip: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  text: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
});
