import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Chip } from '@/components/ui/chip';
import { Spacing } from '@/constants/theme';
import { listEntries } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useSession } from '@/features/account/auth';
import { ChildHeader } from '@/features/children/child-header';
import { useSelectedChild } from '@/features/children/use-children';
import { initials, useMembers } from '@/features/household/household';
import { FILTERS, groupByDay } from '@/features/timeline/group';
import { TimelineRow } from '@/features/timeline/timeline-row';
import { useDeleteEntry } from '@/features/timeline/use-delete-entry';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { syncNow } from '@/sync/engine';

const PAGE = 200;

export default function TimelineScreen() {
  const theme = useTheme();
  const child = useSelectedChild();
  const now = useNow();
  const onDelete = useDeleteEntry();
  const members = useMembers() ?? [];
  const by = (id: string) => (members.length >= 2 ? initials(members.find((m) => m.id === id)?.displayName ?? '?') : undefined);
  const db = useSQLiteContext();
  const signedIn = !!useSession();
  const [refreshing, setRefreshing] = useState(false);
  // Kept in this screen's state, so the filter is remembered until the app restarts.
  const [filter, setFilter] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const childId = child?.id;
  const types = FILTERS[filter].types;

  const entries = useLiveQuery(
    'entries',
    useCallback(
      (db: SQLiteDatabase) => (childId ? listEntries(db, childId, { limit, types }) : Promise.resolve([])),
      [childId, limit, types],
    ),
  );
  // shortcut: the oldest loaded day can be partial, so its totals may undercount until more loads.
  const sections = useMemo(() => groupByDay(entries ?? [], now), [entries, now]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <SectionList
        sections={sections}
        keyExtractor={(entry) => entry.id}
        stickySectionHeadersEnabled
        refreshControl={
          signedIn ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await syncNow(db);
                setRefreshing(false);
              }}
            />
          ) : undefined
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <ChildHeader compact />
            <ThemedText type="titleLarge" accessibilityRole="header">
              Timeline
            </ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              {FILTERS.map((f, i) => (
                <Chip
                  key={f.label}
                  label={f.label}
                  selected={i === filter}
                  a11y={`Show ${f.label.toLowerCase()}`}
                  onPress={() => {
                    setFilter(i);
                    setLimit(PAGE);
                  }}
                />
              ))}
            </ScrollView>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={[styles.dayHeader, { backgroundColor: theme.canvas, borderBottomColor: theme.border }]} accessibilityRole="header">
            <ThemedText type="headline">{section.title}</ThemedText>
            {section.totals ? (
              <ThemedText type="footnote" themeColor="textSecondary">
                {section.totals}
              </ThemedText>
            ) : null}
          </View>
        )}
        renderSectionFooter={({ section }) =>
          section.data.length === 0 ? (
            <ThemedText type="subhead" themeColor="textSecondary" style={styles.empty}>
              {filter === 0 ? 'Nothing logged yet today' : `No ${FILTERS[filter].label.toLowerCase()} logged yet today`}
            </ThemedText>
          ) : null
        }
        renderItem={({ item }) => <TimelineRow entry={item} onDelete={onDelete} by={by(item.createdBy)} />}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (entries && entries.length >= limit) setLimit((l) => l + PAGE);
        }}
        contentContainerStyle={styles.list}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingBottom: Spacing[64] },
  header: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], gap: Spacing[12] },
  filters: { gap: Spacing[8], paddingBottom: Spacing[8] },
  dayHeader: { paddingHorizontal: Spacing[16], paddingTop: Spacing[16], paddingBottom: Spacing[8], borderBottomWidth: StyleSheet.hairlineWidth },
  empty: { paddingHorizontal: Spacing[16], paddingVertical: Spacing[16] },
});
