import { Redirect, router } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { QuickLogButton } from '@/components/ui/quick-log-button';
import { StatusCard } from '@/components/ui/status-card';
import { Spacing } from '@/constants/theme';
import { lastEntry } from '@/db/repositories/entries';
import type { Entry, EntryType } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useChildren, useSelectedChild } from '@/features/children/use-children';
import { runningFeed } from '@/features/logging/breastfeed';
import { FeedTimerCard } from '@/features/logging/timer-card';
import { entryDetail } from '@/features/timeline/describe';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { ageLabel, agoLabel, toDateKey } from '@/lib/time';

const FEEDS: EntryType[] = ['breastfeed', 'bottle'];
const DIAPERS: EntryType[] = ['diaper'];

/** The latest entry of these types for the child, kept live. */
function useLast(childId: string | undefined, types: EntryType[]) {
  return useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? lastEntry(db, childId, types) : Promise.resolve(null)), [childId, types]),
  );
}

export default function TodayScreen() {
  const theme = useTheme();
  const children = useChildren();
  const child = useSelectedChild();
  const now = useNow();
  const childId = child?.id;
  const lastFeed = useLast(childId, FEEDS);
  const lastDiaper = useLast(childId, DIAPERS);
  const running = useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? runningFeed(db, childId) : Promise.resolve(null)), [childId]),
  );

  if (!children) return null;
  if (!child) return <Redirect href="/add-child" />;

  // "Ago" counts from the start of a feed, and the card says so (UX plan, Today status cards).
  const prefix = (entry: Entry) => (entry.type === 'breastfeed' ? 'Started · ' : entry.type === 'bottle' ? 'Bottle · ' : '');
  const card = (entry: Entry | null | undefined, empty: string) =>
    entry ? { value: agoLabel(entry.startedAt, now), detail: `${prefix(entry)}${entryDetail(entry)}` } : { value: empty };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <ThemedText type="titleLarge" accessibilityRole="header">
            {child.name}
          </ThemedText>
          <ThemedText type="headline" themeColor="textSecondary">
            {ageLabel(child.birthDate, toDateKey(new Date(now)), child.dueDate)}
          </ThemedText>
        </View>

        {running && <FeedTimerCard feed={running} />}

        <View style={styles.row}>
          {!running && <StatusCard title="Feed" tracker="feed" {...card(lastFeed, 'No feeds yet')} />}
          <StatusCard title="Diaper" tracker="diaper" {...card(lastDiaper, 'No diapers yet')} />
        </View>

        <View style={styles.grid}>
          <QuickLogButton label="Feed" tracker="feed" a11y={`Log a feed for ${child.name}`} onPress={() => router.push('/log/feed')} />
          <QuickLogButton label="Diaper" tracker="diaper" a11y={`Log a diaper for ${child.name}`} onPress={() => router.push('/log/diaper')} />
        </View>

        <ThemedText type="subhead" themeColor="textSecondary">
          Sleep and pump arrive in backlog items 8 and 9.
        </ThemedText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], paddingBottom: Spacing[32], gap: Spacing[16] },
  row: { flexDirection: 'row', gap: Spacing[12] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
});
