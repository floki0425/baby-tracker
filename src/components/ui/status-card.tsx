import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';

/** Phase 3 status card: a tracker's "since last" on Today, e.g. "45m ago" over "Wet"; tap opens its history. */
export function StatusCard({ title, value, detail, tracker, onPress }: { title: string; value: string; detail?: string; tracker: ThemeColor; onPress: () => void }) {
  const theme = useTheme();
  const large = useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${[title, value, detail].filter(Boolean).join(', ')}. Open history`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { flexBasis: large ? '100%' : 0 }, { backgroundColor: pressed ? theme.selected : theme.card, borderTopColor: theme[tracker] }]}>
      <ThemedText type="footnote" themeColor="textSecondary">
        {title}
      </ThemedText>
      <ThemedText type="headline">{value}</ThemedText>
      {detail && (
        <ThemedText type="subhead" themeColor="textSecondary">
          {detail}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, borderRadius: Radius.lg, borderTopWidth: 4, padding: Spacing[12], gap: Spacing[4] },
});
