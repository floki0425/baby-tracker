import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TrackerBadge, type Tracker } from '@/components/ui/tracker-badge';
import { Radius, Spacing } from '@/constants/theme';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';

/** Status card: a tracker's "since last" on Today, e.g. "45m ago" over "Wet"; tap opens its history. */
export function StatusCard({ title, value, detail, tracker, onPress }: { title: string; value: string; detail?: string; tracker: Tracker; onPress: () => void }) {
  const theme = useTheme();
  const large = useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${[title, value, detail].filter(Boolean).join(', ')}. Open history`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { flexBasis: large ? '100%' : 0 }, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
      <View style={styles.title}>
        <TrackerBadge tracker={tracker} size={24} />
        <ThemedText type="footnote" themeColor="textSecondary">
          {title}
        </ThemedText>
      </View>
      <ThemedText type="headline">{value}</ThemedText>
      {detail && (
        <ThemedText type="footnote" themeColor="textSecondary" numberOfLines={2}>
          {detail}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, borderRadius: Radius.lg, borderWidth: 1, padding: Spacing[12], gap: Spacing[4] },
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing[8], marginBottom: Spacing[4] },
});
