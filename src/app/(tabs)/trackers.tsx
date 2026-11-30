import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { listStoredStash } from '@/db/repositories/stash';
import { useLiveQuery } from '@/db/use-live-query';
import { stashTotals } from '@/features/logging/stash';
import { useTheme } from '@/hooks/use-theme';

export default function TrackersScreen() {
  const theme = useTheme();
  const stored = useLiveQuery('stash_items', listStoredStash);
  const totals = stashTotals(stored ?? []);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <ThemedText type="titleLarge" accessibilityRole="header">
          Trackers
        </ThemedText>
        <TrackerRow
          title="7-day summary"
          detail="Feeds, diapers and sleep per day"
          colour={theme.sleep}
          onPress={() => router.push('/summary')}
        />
        <TrackerRow
          title="Milk stash"
          detail={`Fridge ${totals.fridge} ml · Freezer ${totals.freezer} ml`}
          label={`Milk stash, fridge ${totals.fridge} millilitres, freezer ${totals.freezer} millilitres`}
          colour={theme.pump}
          onPress={() => router.push('/milk-stash')}
        />
        <TrackerRow
          title="Growth"
          detail="Weight, length and head circumference"
          colour={theme.growth}
          onPress={() => router.push('/history/growth')}
        />
        <TrackerRow
          title="Vaccinations"
          detail="The vaccines you've logged"
          colour={theme.health}
          onPress={() => router.push('/history/vaccination')}
        />
        <TrackerRow
          title="Milestones"
          detail="Firsts, with photos"
          colour={theme.milestone}
          onPress={() => router.push('/history/milestone')}
        />
      </View>
    </SafeAreaView>
  );
}

function TrackerRow({ title, detail, label, colour, onPress }: { title: string; detail: string; label?: string; colour: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? `${title}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.selected : theme.card }]}>
      <View style={[styles.badge, { backgroundColor: colour }]} />
      <View style={styles.rowText}>
        <ThemedText type="headline">{title}</ThemedText>
        <ThemedText type="subhead" themeColor="textSecondary">
          {detail}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], gap: Spacing[12] },
  row: { minHeight: Size.input + Spacing[16], flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[12], borderRadius: Radius.lg },
  badge: { width: 36, height: 36, borderRadius: Radius.sm },
  rowText: { flex: 1 },
});
