import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { label: string; value: number; unit: string; step: number; min: number; max: number; onChange: (n: number) => void };

/** − value + ; VoiceOver users swipe up or down on it, as on any iOS adjustable control. */
export function Stepper({ label, value, unit, step, min, max, onChange }: Props) {
  const theme = useTheme();
  const set = (n: number) => onChange(Math.min(max, Math.max(min, n)));

  const button = (text: string, delta: number) => (
    <Pressable
      accessibilityElementsHidden
      importantForAccessibility="no"
      disabled={delta < 0 ? value <= min : value >= max}
      onPress={() => set(value + delta)}
      style={({ pressed }) => [styles.button, pressed && { backgroundColor: theme.border }]}>
      <ThemedText type="title2" themeColor="link" maxFontSizeMultiplier={1.5}>
        {text}
      </ThemedText>
    </Pressable>
  );

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: `${value} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={[styles.row, { backgroundColor: theme.selected }]}>
      {button('−', -step)}
      <ThemedText type="title1" style={styles.value}>
        {value} {unit}
      </ThemedText>
      {button('+', step)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[4], borderRadius: Radius.lg },
  button: { width: Size.button, height: Size.button, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  value: { flex: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
