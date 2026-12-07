import { Redirect, router, type Href } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { QuickLogButton } from '@/components/ui/quick-log-button';
import { StatusCard } from '@/components/ui/status-card';
import { Radius, Spacing } from '@/constants/theme';
import { lastEntry } from '@/db/repositories/entries';
import type { Entry, EntryType } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { ChildHeader } from '@/features/children/child-header';
import { Wimi } from '@/features/mascot/wimi';
import { useChildren, useSelectedChild } from '@/features/children/use-children';
import { StillGoingCard } from '@/features/logging/still-going-card';
import { TimerCard } from '@/features/logging/timer-card';
import { usePermissions } from '@/features/household/use-permissions';
import { isForgotten, type Timer } from '@/features/logging/timers';
import { useRunningTimers } from '@/features/logging/use-running-timers';
import { durationLabel, entryDetail } from '@/features/timeline/describe';
import { openLogMenu } from '@/features/logging/log-menu';
import { useFormat } from '@/features/settings/preferences';
import { mealCardDue, QUICK_LOGS, quickLogs, transitionDue } from '@/features/today/layout';
import { MealCard, ToddlerCard } from '@/features/today/layout-cards';
import { useLayouts } from '@/features/today/layout-store';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel, toDateKey } from '@/lib/time';
import type { Format } from '@/lib/units';

/** A status card's history: the Timeline tab with that tracker's filter on. */
const openHistory = (filter: string) => router.navigate({ pathname: '/timeline', params: { filter, at: String(Date.now()) } });

const FEEDS: EntryType[] = ['breastfeed', 'bottle'];
const DIAPERS: EntryType[] = ['diaper'];
const SLEEPS: EntryType[] = ['sleep'];
const MEALS: EntryType[] = ['meal'];
const POTTY: EntryType[] = ['potty'];

/** The latest entry of these types for the child, kept live. */
function useLast(childId: string | undefined, types: EntryType[]) {
  return useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? lastEntry(db, childId, types) : Promise.resolve(null)), [childId, types]),
  );
}

// "Ago" counts from the start of a feed and the end of a sleep, and the card says which (UX plan, Today).
function feedCard(entry: Entry | null | undefined, now: number, fmt: Format) {
  if (!entry) return { value: 'None yet' };
  const prefix = entry.type === 'breastfeed' ? 'Started · ' : entry.type === 'bottle' ? 'Bottle · ' : '';
  return { value: agoLabel(entry.startedAt, now), detail: `${prefix}${entryDetail(entry, fmt)}` };
}

function sleepCard(entry: Entry | null | undefined, now: number) {
  if (!entry?.endedAt) return { value: 'None yet' };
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
  const lastMeal = useLast(childId, MEALS);
  const lastPotty = useLast(childId, POTTY);
  const timers = useRunningTimers(childId);
  const { canLog, canEdit } = usePermissions();
  const layouts = useLayouts();

  if (!children) return null;
  if (!child) return <Redirect href="/welcome" />;

  const running = (type: Timer['type']) => timers.some((t) => t.type === type);
  const today = toDateKey(new Date(now));
  const layout = layouts[child.id] ?? {};
  const toddler = !!layout.toddler;
  const buttons = quickLogs(child, layout, today);
  const due = children.filter((c) => transitionDue(c, layouts[c.id] ?? {}, today, now));
  // Toddler layout: Diaper or Potty, whichever was logged last (UX step 3).
  const potty = toddler && lastPotty && (!lastDiaper || lastPotty.startedAt > lastDiaper.startedAt);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <View style={styles.titleText}>
            <ThemedText type="titleLarge" accessibilityRole="header">
              Today
            </ThemedText>
            <ThemedText type="headline" themeColor="textSecondary">
              {new Date(now).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
            </ThemedText>
          </View>
          <Wimi />
        </View>
        <ChildHeader />

        {canLog && (
          <View style={styles.section}>
            <ThemedText type="title3" accessibilityRole="header">
              Quick log
            </ThemedText>
            <View style={styles.grid}>
              {buttons.map((log) => {
                const { label, tracker, href } = QUICK_LOGS[log];
                const a11y = log === 'pump' ? 'Log a pump session' : log === 'routine' ? `Open ${child.name}'s routine` : `Log ${label.toLowerCase()} for ${child.name}`;
                return <QuickLogButton key={log} label={label} tracker={tracker} a11y={a11y} onPress={() => router.push(href as Href)} />;
              })}
              <QuickLogButton label="More" icon="dotsThree" color="textSecondary" a11y="Log something else" onPress={openLogMenu} />
            </View>
          </View>
        )}
        {!canLog && (
          <ThemedText type="subhead" themeColor="textSecondary">
            You can see this family&apos;s logs. To log, ask the owner to change your access in Family.
          </ThemedText>
        )}

        {canLog && lastFeed === null && lastDiaper === null && lastSleep === null && timers.length === 0 && (
          <View style={[styles.hint, { backgroundColor: theme.selected }]}>
            <ThemedText type="body">Tap a button above to log your first entry.</ThemedText>
          </View>
        )}

        {timers.length > 0 && (
          <View style={styles.section}>
            <ThemedText type="title3" accessibilityRole="header">
              Current activity
            </ThemedText>
            {timers.map((t) => (
              <View key={t.id} style={styles.timer}>
                {isForgotten(t, now) && canEdit(t) && <StillGoingCard timer={t} now={now} />}
                <TimerCard timer={t} canStop={canEdit(t)} />
              </View>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <ThemedText type="title3" accessibilityRole="header">
            Since last
          </ThemedText>
          <View style={styles.row}>
            {toddler ? (
              <StatusCard title="Meal" tracker="meal" onPress={() => openHistory('Meals')} {...(lastMeal ? { value: agoLabel(lastMeal.startedAt, now), detail: entryDetail(lastMeal, fmt) } : { value: 'None yet' })} />
            ) : (
              !running('breastfeed') && <StatusCard title="Feed" tracker="feed" onPress={() => openHistory('Feeds')} {...feedCard(lastFeed, now, fmt)} />
            )}
            {potty && lastPotty ? (
              <StatusCard title="Potty" tracker="potty" onPress={() => openHistory('Potty')} value={agoLabel(lastPotty.startedAt, now)} detail={entryDetail(lastPotty, fmt)} />
            ) : (
              <StatusCard title="Diaper" tracker="diaper" onPress={() => openHistory('Diapers')} {...(lastDiaper ? { value: agoLabel(lastDiaper.startedAt, now), detail: entryDetail(lastDiaper, fmt) } : { value: 'None yet' })} />
            )}
            {!running('sleep') && <StatusCard title="Sleep" tracker="sleep" onPress={() => openHistory('Sleep')} {...sleepCard(lastSleep, now)} />}
          </View>
        </View>

        {due.length > 0 && <ToddlerCard due={due} layouts={layouts} today={today} now={now} />}
        {canLog && mealCardDue(child, layout, today) && <MealCard child={child} layout={layout} today={today} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[20], paddingTop: Spacing[8], paddingBottom: Spacing[32], gap: Spacing[20] },
  section: { gap: Spacing[12] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[12] },
  titleText: { flex: 1 },
  timer: { gap: Spacing[8] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
  hint: { padding: Spacing[12], borderRadius: Radius.md },
});
