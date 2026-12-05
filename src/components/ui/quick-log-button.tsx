import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { IconName } from '@/components/ui/icon';
import { TrackerBadge, type Tracker } from '@/components/ui/tracker-badge';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';

/** Quick-log tile (reference board): four across, the icon on a round tint over its label; two across with large text. */
export function QuickLogButton({ label, tracker, icon, color, onPress, a11y }: { label: string; tracker?: Tracker; icon?: IconName; color?: ThemeColor; onPress: () => void; a11y: string }) {
  const theme = useTheme();
  const large = useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [styles.button, large && styles.large, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
      <TrackerBadge tracker={tracker} icon={icon} color={color} size={44} round />
      <ThemedText type="footnote" numberOfLines={1} style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 22% + three 12-pt gaps fills the row; the tile stays near square and far above the 44-pt touch minimum.
  button: {
    flexBasis: '22%',
    flexGrow: 1,
    minHeight: 92,
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingVertical: Spacing[12],
    paddingHorizontal: Spacing[4],
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[8],
  },
  large: { flexBasis: '47%' },
  label: { fontWeight: '600' },
});
