import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Phase 3 chip: a single choice from a short list, or a small toggle. */
export function Chip({ label, selected, onPress, a11y }: { label: string; selected: boolean; onPress: () => void; a11y?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={HIT}
      style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.card, borderColor: selected ? theme.primary : theme.border }]}>
      <ThemedText type="subhead" themeColor={selected ? 'textOnPrimary' : 'text'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

// Drawn 34 tall (Phase 3); the 5-point slop above and below keeps the touch area at 44.
const HIT = { top: 5, bottom: 5 };

const styles = StyleSheet.create({
  chip: { maxWidth: '100%', minHeight: Size.touchMin - 10, justifyContent: 'center', paddingHorizontal: Spacing[12], borderRadius: Radius.full, borderWidth: 1 },
});
