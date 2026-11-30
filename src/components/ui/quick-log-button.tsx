import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing, type ThemeColor } from '@/constants/theme';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';

/** Phase 3 quick-log button: at least 120 tall, a tinted tracker badge and a label. */
export function QuickLogButton({ label, tracker, onPress, a11y }: { label: string; tracker: ThemeColor; onPress: () => void; a11y: string }) {
  const theme = useTheme();
  const large = useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [styles.button, large && styles.full, { backgroundColor: pressed ? theme.selected : theme.card }]}>
      <View style={[styles.badge, { backgroundColor: theme[tracker] }]} />
      <ThemedText type="quickLog">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: Size.quickLog,
    borderRadius: Radius.lg,
    padding: Spacing[16],
    justifyContent: 'space-between',
  },
  full: { flexBasis: '100%' },
  badge: { width: 36, height: 36, borderRadius: Radius.sm },
});
