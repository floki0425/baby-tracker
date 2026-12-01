import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { TrackerBadge, type Tracker } from '@/components/ui/tracker-badge';
import { Radius, Size, Spacing } from '@/constants/theme';
import { listStoredStash } from '@/db/repositories/stash';
import { useLiveQuery } from '@/db/use-live-query';
import { ChildHeader } from '@/features/children/child-header';
import { stashTotals } from '@/features/logging/stash';
import { useFormat } from '@/features/settings/preferences';
import { useTheme } from '@/hooks/use-theme';

// Meals and potty have no history screen of their own: the Timeline, filtered, is their history.
const openHistory = (filter: string) => router.navigate({ pathname: '/timeline', params: { filter, at: String(Date.now()) } });

export default function TrackersScreen() {
  const theme = useTheme();
  const stored = useLiveQuery('stash_items', listStoredStash);
  const totals = stashTotals(stored ?? []);
  const fmt = useFormat();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ChildHeader compact />
        <ThemedText type="titleLarge" accessibilityRole="header">
          Trackers
        </ThemedText>
        <TrackerRow
          title="7-day summary"
          detail="Feeds, diapers and sleep per day"
          tracker="sleep"
          icon="chartBar"
          onPress={() => router.push('/summary')}
        />
        <TrackerRow
          title="Insights"
          detail="30-day patterns in feeds, pumping, sleep and growth"
          tracker="feed"
          icon="chartBar"
          onPress={() => router.push('/insights')}
        />
        <TrackerRow
          title="Milk stash"
          detail={`Fridge ${fmt.volume(totals.fridge)} · Freezer ${fmt.volume(totals.freezer)}`}
          tracker="pump"
          onPress={() => router.push('/milk-stash')}
        />
        <TrackerRow
          title="Meals"
          detail="What was offered and eaten, new foods"
          tracker="meal"
          onPress={() => openHistory('Meals')}
        />
        <TrackerRow
          title="Potty"
          detail="Attempts, successes and accidents"
          tracker="potty"
          onPress={() => openHistory('Potty')}
        />
        <TrackerRow
          title="Routine"
          detail="Today's checklist"
          tracker="routine"
          onPress={() => router.push('/routine')}
        />
        <TrackerRow
          title="Growth"
          detail="Weight, length and head circumference"
          tracker="growth"
          onPress={() => router.push('/history/growth')}
        />
        <TrackerRow
          title="Vaccinations"
          detail="The vaccines you've logged"
          tracker="health"
          onPress={() => router.push('/history/vaccination')}
        />
        <TrackerRow
          title="Milestones"
          detail="Firsts, with photos"
          tracker="milestone"
          onPress={() => router.push('/history/milestone')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function TrackerRow({ title, detail, label, tracker, icon, onPress }: { title: string; detail: string; label?: string; tracker: Tracker; icon?: IconName; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? `${title}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
      <TrackerBadge tracker={tracker} icon={icon} size={44} />
      <View style={styles.rowText}>
        <ThemedText type="headline">{title}</ThemedText>
        <ThemedText type="subhead" themeColor="textSecondary">
          {detail}
        </ThemedText>
      </View>
      <Icon name="caretRight" size={16} color="textSecondary" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[20], paddingTop: Spacing[8], paddingBottom: Spacing[32], gap: Spacing[12] },
  row: { minHeight: Size.input + Spacing[16], flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[12], borderRadius: Radius.lg, borderWidth: 1 },
  rowText: { flex: 1 },
});
