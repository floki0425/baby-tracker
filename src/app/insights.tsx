import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { entriesSince, listEntries } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { developmentalReportHtml, reportFileName } from '@/features/export/developmental-report';
import { day } from '@/features/export/doctor-summary';
import { sharePdf } from '@/features/export/export';
import {
  feedClusters,
  growthVelocity,
  INSIGHT_DAYS,
  insightDays,
  pumpByTimeOfDay,
  sideBalance,
  type GrowthMetric,
} from '@/features/insights/insights';
import { foodStats, newFoods, pottyByTimeOfDay, pottyWeeks, routineConsistency, routineDays } from '@/features/insights/toddler';
import { routineItems } from '@/features/logging/toddler';
import { useFormat } from '@/features/settings/preferences';
import { DayBars } from '@/features/summary/day-bars';
import { summaryStart } from '@/features/summary/summary';
import { durationLabel } from '@/features/timeline/describe';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { gToLb, type Format } from '@/lib/units';

const hours = (ms: number) => `${Math.round(ms / 360_000) / 10}h`;
const average = (xs: number[]) => {
  const set = xs.filter((x) => x > 0);
  return set.length ? set.reduce((s, x) => s + x, 0) / set.length : 0;
};
const sign = (n: number) => (n < 0 ? '−' : '+');

/** A weekly change in the parent's units: grams or ounces, since a week's gain is under a pound. */
function velocityLabel(metric: GrowthMetric, perWeek: number, fmt: Format): string {
  const size = Math.abs(perWeek);
  if (metric !== 'weightG') return `${sign(perWeek)}${fmt.length(size)}`;
  return `${sign(perWeek)}${fmt.units.weight === 'kg' ? `${Math.round(size)} g` : `${(gToLb(size) * 16).toFixed(1)} oz`}`;
}

const GROWTH: { metric: GrowthMetric; label: string }[] = [
  { metric: 'weightG', label: 'Weight' },
  { metric: 'lengthMm', label: 'Length' },
  { metric: 'headMm', label: 'Head' },
];

/**
 * 30-day patterns from the child's own logs (PRD section 5, premium column): feed intervals, side
 * balance, cluster feeds, bottle intake, pumping by time of day, sleep and growth velocity; and for
 * toddlers (Toddler Plus, item 28) foods offered, new foods, potty, routine and a developmental report.
 * shortcut: open to every household until items 20-21 add the Plus entitlement and locked previews.
 */
export default function InsightsScreen() {
  const theme = useTheme();
  const now = useNow();
  const child = useSelectedChild();
  const fmt = useFormat();
  const childId = child?.id;
  const from = summaryStart(now, INSIGHT_DAYS); // changes only at midnight
  const entries = useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? entriesSince(db, childId, from) : Promise.resolve([])), [childId, from]),
  );
  const records = useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? listEntries(db, childId, { types: ['growth', 'milestone'], limit: 500 }) : Promise.resolve([])), [childId]),
  );
  const [sharing, setSharing] = useState(false);

  if (!child || !entries || !records) return null;
  const days = insightDays(entries, now);
  const has = (type: string) => entries.some((e) => e.type === type);
  const feeds = has('breastfeed') || has('bottle');
  const sides = sideBalance(entries, now);
  const sideTotal = sides.leftMs + sides.rightMs;
  const clusters = feedClusters(entries, now);
  const lastCluster = clusters[clusters.length - 1];
  const pumps = pumpByTimeOfDay(entries);
  const velocities = GROWTH.flatMap((g) => {
    const v = growthVelocity(records, g.metric);
    return v ? [{ ...g, ...v }] : [];
  });
  const foods = foodStats(entries);
  const tried = newFoods(entries);
  const weeks = pottyWeeks(entries, now);
  const pottyParts = pottyByTimeOfDay(entries);
  const routine = routineItems(child);
  const routineWeek = routineDays(entries, routine, now);

  // shortcut: open to every household until items 20-21 add the Plus entitlement (the report is Toddler Plus).
  async function shareReport() {
    if (!child || !entries || !records) return;
    setSharing(true);
    try {
      const html = developmentalReportHtml({ child, recent: entries, records, routine, now, fmt });
      await sharePdf(html, reportFileName(child.name, now));
    } catch {
      Alert.alert("Couldn't make the PDF", 'Please try again.');
    } finally {
      setSharing(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <ThemedText type="subhead" themeColor="textSecondary">
        {child.name}, last {INSIGHT_DAYS} days. Patterns from your own logs, not targets.
      </ThemedText>

      {!entries.length && !velocities.length && (
        <ThemedText type="body" themeColor="textSecondary">
          Log feeds, sleep, meals or potty for a few days to see patterns here.
        </ThemedText>
      )}

      {feeds && (
        <DayBars
          compact
          title="Time between feeds"
          note={`Average ${durationLabel(average(days.map((d) => d.feedGapMs)))}, start to start`}
          days={days}
          value={(d) => d.feedGapMs}
          short={hours}
          spoken={(ms) => (ms ? durationLabel(ms) : 'none')}
          colour={theme.feed}
        />
      )}
      {feeds && (
        <Card title="Cluster feeds" note="3 or more feeds, each within an hour of the last">
          <ThemedText type="body">
            {lastCluster
              ? `${clusters.length} ${clusters.length === 1 ? 'time' : 'times'} in ${INSIGHT_DAYS} days. Most recent: ${new Date(lastCluster.startedAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${fmt.time(lastCluster.startedAt)}, ${lastCluster.feeds} feeds.`
              : `None in the last ${INSIGHT_DAYS} days.`}
          </ThemedText>
        </Card>
      )}
      {sideTotal > 0 && (
        <Card title="Side balance" note="Breastfeeding time per side">
          <View
            style={[styles.split, { backgroundColor: theme.border }]}
            accessible
            accessibilityLabel={`Left ${durationLabel(sides.leftMs)}, right ${durationLabel(sides.rightMs)}`}>
            <View style={{ flex: sides.leftMs, backgroundColor: theme.feed }} />
            <View style={{ flex: sides.rightMs }} />
          </View>
          <View style={styles.splitLabels} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <ThemedText type="subhead">Left {Math.round((sides.leftMs / sideTotal) * 100)}% · {durationLabel(sides.leftMs)}</ThemedText>
            <ThemedText type="subhead">Right {Math.round((sides.rightMs / sideTotal) * 100)}% · {durationLabel(sides.rightMs)}</ThemedText>
          </View>
        </Card>
      )}
      {has('bottle') && (
        <DayBars
          compact
          title="Bottle milk per day"
          note={`Average ${fmt.volume(Math.round(average(days.map((d) => d.bottleMl))))} on days with bottles`}
          days={days}
          value={(d) => d.bottleMl}
          short={fmt.volumeNumber}
          spoken={fmt.volume}
          colour={theme.feed}
        />
      )}

      {has('pump') && (
        <DayBars
          title="Pumping by time of day"
          note={`Average per session, ${fmt.units.volume}`}
          days={pumps}
          value={(p) => p.averageMl}
          short={fmt.volumeNumber}
          spoken={(ml) => (ml ? `${fmt.volume(ml)} a session` : 'no sessions')}
          colour={theme.pump}
        />
      )}

      {has('sleep') && (
        <>
          <DayBars
            compact
            title="Sleep per day"
            note={`Average ${durationLabel(average(days.map((d) => d.sleepMs)))}`}
            days={days}
            value={(d) => d.sleepMs}
            short={hours}
            spoken={durationLabel}
            colour={theme.sleep}
          />
          <DayBars
            compact
            title="Longest sleep"
            note={`Longest in ${INSIGHT_DAYS} days: ${durationLabel(Math.max(...days.map((d) => d.longestSleepMs)))}`}
            days={days}
            value={(d) => d.longestSleepMs}
            short={hours}
            spoken={durationLabel}
            colour={theme.sleep}
          />
          <DayBars
            compact
            title="Awake between sleeps"
            note={`Average ${durationLabel(average(days.map((d) => d.wakeWindowMs)))}`}
            days={days}
            value={(d) => d.wakeWindowMs}
            short={hours}
            spoken={(ms) => (ms ? durationLabel(ms) : 'none')}
            colour={theme.sleep}
          />
        </>
      )}

      {velocities.length > 0 && (
        <Card title="Growth per week" note="Between your latest measurement and one at least a week earlier">
          {velocities.map((v) => (
            <ThemedText key={v.metric} type="body">
              {v.label}: {velocityLabel(v.metric, v.perWeek, fmt)} a week, over {v.days} days
            </ThemedText>
          ))}
        </Card>
      )}

      {foods.length > 0 && (
        <Card title="Foods offered" note={`${foods.length} different ${foods.length === 1 ? 'food' : 'foods'}. Ate most or all, of the meals with an amount logged`}>
          {foods.slice(0, 8).map((f) => (
            <ThemedText key={f.food} type="body">
              {f.food}: {f.offered} {f.offered === 1 ? 'time' : 'times'}
              {f.rated ? `, ate most or all ${f.mostly} of ${f.rated}` : ''}
            </ThemedText>
          ))}
        </Card>
      )}
      {tried.length > 0 && (
        <Card title="New foods" note="Meals marked as a new food, newest first">
          {tried.slice(0, 10).map((m) => (
            <ThemedText key={m.id} type="body">
              {day(m.startedAt)}: {m.details.foods.join(', ') || 'No food named'}
              {m.details.reaction ? ` · ${m.details.reaction}` : ''}
            </ThemedText>
          ))}
        </Card>
      )}

      {has('potty') && (
        <>
          <Card title="Potty by week" note="Successes out of everything logged, 7 days at a time">
            {weeks.map((w) => {
              const all = w.success + w.accident + w.nothing;
              return (
                <ThemedText key={w.key} type="body">
                  From {w.label}: {all ? `${w.success} of ${all} (${Math.round((w.success / all) * 100)}%)` : 'none logged'}
                  {w.accident ? `, ${w.accident} ${w.accident === 1 ? 'accident' : 'accidents'}` : ''}
                </ThemedText>
              );
            })}
          </Card>
          <DayBars
            title="Potty successes by time of day"
            note={`Over ${INSIGHT_DAYS} days`}
            days={pottyParts}
            value={(p) => p.successes}
            short={String}
            spoken={(n) => `${n} ${n === 1 ? 'success' : 'successes'}`}
            colour={theme.potty}
          />
        </>
      )}

      {has('routine') && (
        <DayBars
          title="Routine this week"
          note={`${routineConsistency(routineWeek)}% of ${routine.length} daily items ticked, from the first tick this week`}
          days={routineWeek}
          value={(d) => d.done}
          short={String}
          spoken={(n) => `${n} of ${routine.length} ticked`}
          colour={theme.routine}
        />
      )}

      <Button label={sharing ? 'Making the PDF…' : 'Share developmental report'} variant="secondary" disabled={sharing} onPress={shareReport} />
      <ThemedText type="footnote" themeColor="textSecondary">
        A PDF of the last {INSIGHT_DAYS} days for family or the doctor: milestones, growth, meals, potty, routine and sleep.
      </ThemedText>
    </ScrollView>
  );
}

function Card({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <ThemedText type="headline" accessibilityRole="header">
        {title}
      </ThemedText>
      <ThemedText type="footnote" themeColor="textSecondary">
        {note}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[16], gap: Spacing[12] },
  card: { padding: Spacing[16], borderRadius: Radius.lg, gap: Spacing[8] },
  split: { height: 12, borderRadius: Radius.sm, overflow: 'hidden', flexDirection: 'row' },
  splitLabels: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing[8] },
});
