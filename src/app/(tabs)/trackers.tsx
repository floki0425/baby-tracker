import { router } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { TrackerBadge, type Tracker } from '@/components/ui/tracker-badge';
import { Radius, Size, Spacing } from '@/constants/theme';
import { lastEntry } from '@/db/repositories/entries';
import { listStoredStash } from '@/db/repositories/stash';
import type { Entry, EntryType } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { ChildHeader } from '@/features/children/child-header';
import { useSelectedChild } from '@/features/children/use-children';
import { stashTotals } from '@/features/logging/stash';
import { useFormat } from '@/features/settings/preferences';
import { useLayouts } from '@/features/today/layout-store';
import { useTheme } from '@/hooks/use-theme';
import { useNow } from '@/hooks/use-now';
import { agoLabel, monthsOld, toDateKey } from '@/lib/time';
import { durationLabel, entryDetail } from '@/features/timeline/describe';
import type { Format } from '@/lib/units';

// Meals and potty have no history screen of their own: the Timeline, filtered, is their history.
const openHistory = (filter: string) => router.navigate({ pathname: '/timeline', params: { filter, at: String(Date.now()) } });

const FEEDS: EntryType[] = ['breastfeed', 'bottle'];
const SLEEPS: EntryType[] = ['sleep'];
const DIAPERS: EntryType[] = ['diaper'];
const PUMPS: EntryType[] = ['pump'];

/** The latest entry of these types for the child, kept live. */
function useLast(childId: string | undefined, types: EntryType[]) {
  return useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? lastEntry(db, childId, types) : Promise.resolve(null)), [childId, types]),
  );
}

/** A row's live status ("2h ago · Bottle · 60 mL", "Asleep · 1h 32m"), or its description until something is logged. */
function status(entry: Entry | null | undefined, now: number, fmt: Format, fallback: string): string {
  if (!entry) return fallback;
  if (entry.type === 'sleep') return entry.endedAt === null ? `Asleep · ${durationLabel(now - entry.startedAt)}` : `Awake ${durationLabel(now - entry.endedAt)}`;
  return `${agoLabel(entry.startedAt, now)} · ${entry.type === 'bottle' ? 'Bottle · ' : ''}${entryDetail(entry, fmt)}`;
}

export default function TrackersScreen() {
  const theme = useTheme();
  const stored = useLiveQuery('stash_items', listStoredStash);
  const totals = stashTotals(stored ?? []);
  const fmt = useFormat();
  const child = useSelectedChild();
  const layouts = useLayouts();
  const now = useNow();
  const lastFeed = useLast(child?.id, FEEDS);
  const lastSleep = useLast(child?.id, SLEEPS);
  const lastDiaper = useLast(child?.id, DIAPERS);
  const lastPump = useLast(child?.id, PUMPS);
  const toddlerFirst = !!child && (!!layouts[child.id]?.toddler || monthsOld(child.birthDate, toDateKey(new Date())) >= 6);

  const toddlerRows = (
    <>
      <SectionLabel>Toddler</SectionLabel>
      <TrackerRow title="Meals" detail="Offered, eaten and new foods" tracker="meal" onPress={() => openHistory('Meals')} />
      <TrackerRow title="Potty" detail="Attempts, successes and accidents" tracker="potty" onPress={() => openHistory('Potty')} />
      <TrackerRow title="Routine" detail="Today's checklist" tracker="routine" onPress={() => router.push('/routine')} />
    </>
  );
  const insightRows = (
    <>
      <SectionLabel>Insights</SectionLabel>
      {/* Reports are not trackers: a neutral tint keeps the tracker colours meaning one tracker each. */}
      <TrackerRow title="7-day summary" detail="Feeds, diapers and sleep per day" icon="calendar" neutral onPress={() => router.push('/summary')} />
      <TrackerRow title="30-day patterns" detail="Feeds, pumping, sleep and growth" icon="chartBar" neutral onPress={() => router.push('/insights')} />
    </>
  );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ChildHeader compact />
        <ThemedText type="titleLarge" accessibilityRole="header">
          Trackers
        </ThemedText>
        {/* The four newborn trackers come first, in the reference board's order; their history is the filtered Timeline. */}
        <TrackerRow title="Feeding" detail={status(lastFeed, now, fmt, 'Breastfeeding and bottles')} tracker="feed" onPress={() => openHistory('Feeds')} />
        <TrackerRow title="Sleep" detail={status(lastSleep, now, fmt, 'Naps and night sleep')} tracker="sleep" onPress={() => openHistory('Sleep')} />
        <TrackerRow title="Diaper" detail={status(lastDiaper, now, fmt, 'Wet, dirty and both')} tracker="diaper" onPress={() => openHistory('Diapers')} />
        <TrackerRow title="Pumping" detail={status(lastPump, now, fmt, 'Sessions and amounts')} tracker="pump" onPress={() => openHistory('Pump')} />
        <TrackerRow
          title="Milk stash"
          detail={`Fridge ${fmt.volume(totals.fridge)} · Freezer ${fmt.volume(totals.freezer)}`}
          tracker="pump"
          icon="snowflake"
          onPress={() => router.push('/milk-stash')}
        />
        <TrackerRow title="Growth" detail="Weight, length and head size" tracker="growth" onPress={() => router.push('/history/growth')} />
        <TrackerRow title="Vaccinations" detail="Each dose and its date" tracker="health" onPress={() => router.push('/history/vaccination')} />
        <TrackerRow title="Milestones" detail="Firsts, with photos" tracker="milestone" onPress={() => router.push('/history/milestone')} />

        {/* Age only reorders, nothing disappears (UX step 3): toddler tools come after the reports until 6 months or the toddler layout. */}
        {toddlerFirst ? (
          <>
            {toddlerRows}
            {insightRows}
          </>
        ) : (
          <>
            {insightRows}
            {toddlerRows}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <ThemedText type="subhead" themeColor="textSecondary" accessibilityRole="header" style={styles.section}>
      {children}
    </ThemedText>
  );
}

type RowProps = { title: string; detail: string; icon?: IconName; onPress: () => void } & ({ tracker: Tracker; neutral?: never } | { tracker?: never; neutral: true; icon: IconName });

function TrackerRow({ title, detail, tracker, icon, neutral, onPress }: RowProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
      <TrackerBadge tracker={tracker} icon={icon} color={neutral ? 'textSecondary' : undefined} size={44} />
      <View style={styles.rowText}>
        <ThemedText type="headline">{title}</ThemedText>
        <ThemedText type="subhead" themeColor="textSecondary" numberOfLines={1}>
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
  section: { marginTop: Spacing[12] },
});
