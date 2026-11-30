import { router, Stack, useLocalSearchParams } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { listEntries } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { GrowthChart } from '@/features/records/growth-chart';
import { isRecordType, RECORD_TITLES, type RecordType } from '@/features/records/records';
import { TimelineRow } from '@/features/timeline/timeline-row';
import { useDeleteEntry } from '@/features/timeline/use-delete-entry';
import { usePermissions } from '@/features/household/use-permissions';
import { useTheme } from '@/hooks/use-theme';

const EMPTY: Record<RecordType, string> = {
  growth: 'Log weight, length and head circumference to see them over time.',
  vaccination: "Vaccines you log appear here. BabyTrack doesn't keep a vaccine schedule.",
  milestone: 'First smile, first steps: log them with a photo to keep them here.',
};

/** A tracker's history: Growth (chart and list), Vaccinations or Milestones, newest first. */
export default function HistoryScreen() {
  const { type: param } = useLocalSearchParams<{ type: string }>();
  const type: RecordType = isRecordType(param) ? param : 'growth';
  const theme = useTheme();
  const child = useSelectedChild();
  const onDelete = useDeleteEntry();
  const { canLog, canEdit } = usePermissions();
  const childId = child?.id;
  const entries = useLiveQuery(
    'entries',
    useCallback(
      // shortcut: the newest 500 only; page with a cursor if a child ever has more of one record type.
      (db: SQLiteDatabase) => (childId ? listEntries(db, childId, { types: [type], limit: 500 }) : Promise.resolve([])),
      [childId, type],
    ),
  );

  return (
    <>
      <Stack.Screen options={{ title: RECORD_TITLES[type].history }} />
      <FlatList
        style={{ backgroundColor: theme.canvas }}
        contentInsetAdjustmentBehavior="automatic"
        data={entries ?? []}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <TimelineRow entry={item} onDelete={canEdit(item) ? onDelete : undefined} showDate />}
        ListHeaderComponent={
          <View style={styles.header}>
            {canLog && <Button label={`Log ${RECORD_TITLES[type].log.toLowerCase()}`} onPress={() => router.push(`/log/${type}`)} />}
            {type === 'growth' && entries && entries.length > 0 && <GrowthChart entries={entries} />}
          </View>
        }
        ListEmptyComponent={
          entries ? (
            <ThemedText type="body" themeColor="textSecondary" style={styles.empty}>
              {EMPTY[type]}
            </ThemedText>
          ) : undefined
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: { padding: Spacing[16], gap: Spacing[12] },
  empty: { paddingHorizontal: Spacing[16] },
});
