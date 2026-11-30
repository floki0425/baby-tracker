import { useSQLiteContext } from 'expo-sqlite';
import { SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { useUndoToast } from '@/components/undo-toast';
import { Spacing } from '@/constants/theme';
import { ensureHousehold } from '@/db/repositories/children';
import { listStoredStash, setStashItem } from '@/db/repositories/stash';
import type { StashItem } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { stashTotals } from '@/features/logging/stash';
import { useFormat } from '@/features/settings/preferences';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel } from '@/lib/time';

const PLACES: { location: StashItem['location']; title: string }[] = [
  { location: 'fridge', title: 'Fridge' },
  { location: 'freezer', title: 'Freezer' },
];

/** Milk stash: what is stored where, oldest first, to use or discard (the household's, not a child's). */
export default function MilkStashScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const now = useNow();
  const showUndo = useUndoToast();
  const fmt = useFormat();
  const stored = useLiveQuery('stash_items', listStoredStash);

  if (!stored) return null;
  const totals = stashTotals(stored);
  const sections = PLACES.map((p) => ({ ...p, data: stored.filter((s) => s.location === p.location) })).filter((s) => s.data.length);

  async function finish(item: StashItem, status: 'used' | 'discarded') {
    const { memberId } = await ensureHousehold(db);
    await setStashItem(db, item.id, { volumeMl: status === 'used' ? 0 : item.volumeMl, status }, memberId);
    showUndo(`${fmt.volume(item.volumeMl)} ${status}`, () => setStashItem(db, item.id, { volumeMl: item.volumeMl, status: 'stored' }, memberId));
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['left', 'right']}>
      <SectionList
        sections={sections}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <ThemedText type="headline" style={styles.totals}>
            Fridge {fmt.volume(totals.fridge)} · Freezer {fmt.volume(totals.freezer)}
          </ThemedText>
        }
        ListEmptyComponent={
          <ThemedText type="body" themeColor="textSecondary" style={styles.empty}>
            No milk stored. Pumps you add to the stash show here, oldest first.
          </ThemedText>
        }
        renderSectionHeader={({ section }) => (
          <ThemedText type="title3" accessibilityRole="header" style={[styles.section, { backgroundColor: theme.canvas }]}>
            {section.title}
          </ThemedText>
        )}
        renderItem={({ item }) => (
          <View style={[styles.row, { borderBottomColor: theme.border }]}>
            <View style={styles.rowText}>
              <ThemedText type="headline">{fmt.volume(item.volumeMl)}</ThemedText>
              <ThemedText type="subhead" themeColor="textSecondary">
                Pumped {agoLabel(item.pumpedAt, now)} ·{' '}
                {new Date(item.pumpedAt).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}
              </ThemedText>
            </View>
            <Button label="Use" variant="secondary" onPress={() => finish(item, 'used')} />
            <Button label="Discard" variant="text" onPress={() => finish(item, 'discarded')} />
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingBottom: Spacing[64] },
  totals: { padding: Spacing[16] },
  empty: { padding: Spacing[16] },
  section: { paddingHorizontal: Spacing[16], paddingTop: Spacing[16], paddingBottom: Spacing[8] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[8],
    paddingHorizontal: Spacing[16],
    paddingVertical: Spacing[8],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1 },
});
