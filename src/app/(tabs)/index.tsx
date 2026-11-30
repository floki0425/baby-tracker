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
import { StillGoingCard } from '@/features/logging/still-going-card';
import { TimerCard } from '@/features/logging/timer-card';
import { isForgotten, type Timer } from '@/features/logging/timers';
import { useRunningTimers } from '@/features/logging/use-running-timers';
import { durationLabel, entryDetail } from '@/features/timeline/describe';
import { useFormat } from '@/features/settings/preferences';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { ageLabel, agoLabel, toDateKey } from '@/lib/time';
import type { Format } from '@/lib/units';

const FEEDS: EntryType[] = ['breastfeed', 'bottle'];
const DIAPERS: EntryType[] = ['diaper'];
const SLEEPS: EntryType[] = ['sleep'];

/** The latest entry of these types for the child, kept live. */
function useLast(childId: string | undefined, types: EntryType[]) {
  return useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? lastEntry(db, childId, types) : Promise.resolve(null)), [childId, types]),
  );
}

// "Ago" counts from the start of a feed and the end of a sleep, and the card says which (UX plan, Today).
function feedCard(entry: Entry | null | undefined, now: number, fmt: Format) {
  if (!entry) return { value: 'No feeds yet' };
  const prefix = entry.type === 'breastfeed' ? 'Started · ' : entry.type === 'bottle' ? 'Bottle · ' : '';
  return { value: agoLabel(entry.startedAt, now), detail: `${prefix}${entryDetail(entry, fmt)}` };
}

function sleepCard(entry: Entry | null | undefined, now: number) {
  if (!entry?.endedAt) return { value: 'No sleep yet' };
  return { value: `Awake ${durationLabel(now - entry.endedAt)}`, detail: `Last slept ${durationLabel(entry.endedAt - entry.startedAt)}` };
}

export default function TodayScreen() {
  const theme = useTheme();
  const children = useChildren();
  const child = useSelectedChild();
  const now = useNow();
  const fmt = useFormat();
  const childId = child?.id;
  const lastFeed = useLast(childId, FEEDS);
  const lastDiaper = useLast(childId, DIAPERS);
  const lastSleep = useLast(childId, SLEEPS);
  const timers = useRunningTimers(childId);

  if (!children) return null;
  if (!child) return <Redirect href="/add-child" />;

  const running = (type: Timer['type']) => timers.some((t) => t.type === type);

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

        {timers.map((t) => (
          <View key={t.id} style={styles.timer}>
            {isForgotten(t, now) && <StillGoingCard timer={t} now={now} />}
            <TimerCard timer={t} />
          </View>
        ))}

        <View style={styles.row}>
          {!running('breastfeed') && <StatusCard title="Feed" tracker="feed" {...feedCard(lastFeed, now, fmt)} />}
          <StatusCard title="Diaper" tracker="diaper" {...(lastDiaper ? { value: agoLabel(lastDiaper.startedAt, now), detail: entryDetail(lastDiaper, fmt) } : { value: 'No diapers yet' })} />
          {!running('sleep') && <StatusCard title="Sleep" tracker="sleep" {...sleepCard(lastSleep, now)} />}
        </View>

        <View style={styles.grid}>
          <QuickLogButton label="Feed" tracker="feed" a11y={`Log a feed for ${child.name}`} onPress={() => router.push('/log/feed')} />
          <QuickLogButton label="Diaper" tracker="diaper" a11y={`Log a diaper for ${child.name}`} onPress={() => router.push('/log/diaper')} />
          <QuickLogButton label="Sleep" tracker="sleep" a11y={`Log sleep for ${child.name}`} onPress={() => router.push('/log/sleep')} />
          <QuickLogButton label="Pump" tracker="pump" a11y="Log a pump session" onPress={() => router.push('/log/pump')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], paddingBottom: Spacing[32], gap: Spacing[16] },
  timer: { gap: Spacing[8] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
});
