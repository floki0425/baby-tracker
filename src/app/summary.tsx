import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { entriesSince } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { DayBars } from '@/features/summary/day-bars';
import { summaryStart, weekSummary } from '@/features/summary/summary';
import { durationLabel } from '@/features/timeline/describe';
import { useFormat } from '@/features/settings/preferences';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

const times = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const hours = (ms: number) => `${Math.round(ms / 360_000) / 10}h`;

/** 7-day summary: feeds, diapers, sleep (and pumping, if any) per day, for a doctor's visit (J4). */
export default function SummaryScreen() {
  const theme = useTheme();
  const now = useNow();
  const child = useSelectedChild();
  const fmt = useFormat();
  const childId = child?.id;
  const from = summaryStart(now); // changes only at midnight, so the query isn't rebuilt every minute
  const entries = useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? entriesSince(db, childId, from) : Promise.resolve([])), [childId, from]),
  );

  if (!child || !entries) return null;
  const days = weekSummary(entries, now);
  const bottleMl = days.reduce((s, d) => s + d.bottleMl, 0);
  const pumped = days.some((d) => d.pumps > 0);

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <ThemedText type="subhead" themeColor="textSecondary">
        {child.name}, last 7 days. Today is so far.
      </ThemedText>
      <DayBars
        title="Feeds"
        days={days}
        value={(d) => d.feeds}
        short={String}
        spoken={(n) => times(n, 'feed')}
        colour={theme.feed}
        note="Breast and bottle"
      />
      {bottleMl > 0 && (
        <DayBars title="Bottle milk" days={days} value={(d) => d.bottleMl} short={fmt.volumeNumber} spoken={fmt.volume} colour={theme.feed} note={`${fmt.units.volume} per day`} />
      )}
      <DayBars title="Wet diapers" days={days} value={(d) => d.wet} short={String} spoken={(n) => times(n, 'wet diaper')} colour={theme.diaper} />
      <DayBars title="Dirty diapers" days={days} value={(d) => d.dirty} short={String} spoken={(n) => times(n, 'dirty diaper')} colour={theme.diaper} />
      <DayBars title="Sleep" days={days} value={(d) => d.sleepMs} short={hours} spoken={durationLabel} colour={theme.sleep} />
      {pumped && (
        <DayBars title="Pumped" days={days} value={(d) => d.pumpMl} short={fmt.volumeNumber} spoken={fmt.volume} colour={theme.pump} note={`${fmt.units.volume} per day`} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[16], gap: Spacing[12] },
});
