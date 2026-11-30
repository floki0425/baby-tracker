import type { Entry, EpochMs } from '@/db/types';
import { lastDayKeys } from '@/features/summary/summary';
import { dayBounds, dayCounts } from '@/features/timeline/group';
import { fromDateKey } from '@/lib/time';

// Facts about the child's own logs, never targets or advice (PRD D10). Premium from R2.

export const INSIGHT_DAYS = 30;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** A cluster: 3 or more feeds, each starting within this long after the previous one ended. */
export const CLUSTER_GAP_MS = 60 * MIN;

export interface InsightDay {
  key: string;
  label: string; // day of the month, "23"
  bottleMl: number;
  feedGapMs: number; // average time from one feed's start to the next; 0 when under 2 feeds
  sleepMs: number;
  longestSleepMs: number;
  wakeWindowMs: number; // average awake time between sleeps; 0 when none ended that day
}

const end = (e: Entry, now: EpochMs) => e.endedAt ?? now;
const average = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const isFeed = (e: Entry) => e.type === 'breastfeed' || e.type === 'bottle';

/** Per-day numbers for the last `days` local days, oldest first. `entries` must be sorted by start. */
export function insightDays(entries: Entry[], now: EpochMs, days = INSIGHT_DAYS): InsightDay[] {
  const feeds = entries.filter(isFeed);
  const sleeps = entries.filter((e) => e.type === 'sleep');
  return lastDayKeys(now, days).map((key) => {
    const [from, to] = dayBounds(key);
    const inDay = (t: number) => t >= from && t < to;
    const c = dayCounts(entries, key, now);

    // A gap belongs to the day the later feed started, so the first feed after midnight still counts.
    const gaps = feeds.flatMap((f, i) => (i > 0 && inDay(f.startedAt) ? [f.startedAt - feeds[i - 1].startedAt] : []));
    const daySleeps = sleeps.filter((s) => inDay(s.startedAt));
    const wakes = sleeps.flatMap((s, i) => {
      const prev = sleeps[i - 1];
      if (!prev || !inDay(s.startedAt) || prev.endedAt === null) return [];
      const awake = s.startedAt - prev.endedAt;
      return awake > 0 && awake < DAY ? [awake] : []; // overlapping or a missing night: not a wake window
    });

    return {
      key,
      label: String(fromDateKey(key).getDate()),
      bottleMl: c.bottleMl,
      feedGapMs: average(gaps),
      sleepMs: c.sleepMs,
      longestSleepMs: Math.max(0, ...daySleeps.map((s) => end(s, now) - s.startedAt)),
      wakeWindowMs: average(wakes),
    };
  });
}

export interface Cluster {
  startedAt: EpochMs;
  feeds: number;
}

/** Runs of 3+ feeds close together, oldest first. `entries` must be sorted by start. */
export function feedClusters(entries: Entry[], now: EpochMs): Cluster[] {
  const clusters: Cluster[] = [];
  let run: Entry[] = [];
  const close = () => {
    if (run.length >= 3) clusters.push({ startedAt: run[0].startedAt, feeds: run.length });
  };
  for (const f of entries.filter(isFeed)) {
    const prev = run[run.length - 1];
    if (prev && f.startedAt - end(prev, now) > CLUSTER_GAP_MS) {
      close();
      run = [];
    }
    run.push(f);
  }
  close();
  return clusters;
}

/** Total breastfeeding time per side; a running segment counts up to now. */
export function sideBalance(entries: Entry[], now: EpochMs): { leftMs: number; rightMs: number } {
  const totals = { leftMs: 0, rightMs: 0 };
  for (const e of entries) {
    if (e.type !== 'breastfeed') continue;
    for (const s of e.details.segments) totals[s.side === 'left' ? 'leftMs' : 'rightMs'] += Math.max(0, (s.endedAt ?? now) - s.startedAt);
  }
  return totals;
}

export const PUMP_PERIODS = [
  { label: 'Night', from: 0 },
  { label: 'Morning', from: 6 },
  { label: 'Afternoon', from: 12 },
  { label: 'Evening', from: 18 },
] as const;

/** Pumping sessions and average output per session in each part of the local day. */
export function pumpByTimeOfDay(entries: Entry[]): { key: string; label: string; sessions: number; averageMl: number }[] {
  return PUMP_PERIODS.map((p, i) => {
    const until = PUMP_PERIODS[i + 1]?.from ?? 24;
    const ml = entries.flatMap((e) => {
      const hour = new Date(e.startedAt).getHours();
      return e.type === 'pump' && hour >= p.from && hour < until ? [e.details.totalMl] : [];
    });
    return { key: p.label, label: p.label, sessions: ml.length, averageMl: Math.round(average(ml)) };
  });
}

export type GrowthMetric = 'weightG' | 'lengthMm' | 'headMm';
/** Under this many days apart, a home scale's error outweighs the change. */
export const MIN_VELOCITY_DAYS = 7;

/**
 * Change per week between the latest measurement and the newest one at least a week before it,
 * or null without such a pair. Any growth entries, in any order.
 */
export function growthVelocity(entries: Entry[], metric: GrowthMetric): { perWeek: number; days: number } | null {
  const points = entries
    .flatMap((e) => (e.type === 'growth' && e.details[metric] !== null ? [{ at: e.startedAt, value: e.details[metric]! }] : []))
    .sort((a, b) => b.at - a.at);
  const latest = points[0];
  const earlier = points.find((p) => latest.at - p.at >= MIN_VELOCITY_DAYS * DAY);
  if (!latest || !earlier) return null;
  const days = (latest.at - earlier.at) / DAY;
  return { perWeek: ((latest.value - earlier.value) / days) * 7, days: Math.round(days) };
}
