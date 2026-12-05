import type { Entry, EntryType, EpochMs } from '@/db/types';
import { durationLabel } from '@/features/timeline/describe';
import { fromDateKey, toDateKey } from '@/lib/time';

export const FILTERS: { label: string; types: EntryType[] | null }[] = [
  { label: 'All', types: null },
  { label: 'Feeds', types: ['breastfeed', 'bottle'] },
  { label: 'Diapers', types: ['diaper'] },
  { label: 'Sleep', types: ['sleep'] },
  { label: 'Pump', types: ['pump'] },
  { label: 'Growth', types: ['growth'] },
  { label: 'Health', types: ['vaccination'] },
  { label: 'Milestones', types: ['milestone'] },
  { label: 'Meals', types: ['meal'] },
  { label: 'Potty', types: ['potty'] },
  { label: 'Routine', types: ['routine'] },
];

export interface DaySection {
  key: string; // 'YYYY-MM-DD', the viewer's local day
  title: string;
  totals: string;
  data: Entry[];
}

/** Local midnight to next local midnight; built from calendar parts so DST days are 23 or 25 hours. */
export function dayBounds(key: string): [EpochMs, EpochMs] {
  const noon = fromDateKey(key);
  return [
    new Date(noon.getFullYear(), noon.getMonth(), noon.getDate()).getTime(),
    new Date(noon.getFullYear(), noon.getMonth(), noon.getDate() + 1).getTime(),
  ];
}

function dayTitle(key: string, now: EpochMs): string {
  const today = toDateKey(new Date(now));
  const n = fromDateKey(today);
  const yesterday = toDateKey(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 12));
  const date = fromDateKey(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  if (key === today) return `Today · ${date}`;
  if (key === yesterday) return `Yesterday · ${date}`;
  return date;
}

const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : null);

export interface DayCounts {
  feeds: number;
  bottleMl: number;
  diapers: number;
  wet: number;
  dirty: number;
  pumps: number;
  pumpMl: number;
  sleepMs: number;
}

/**
 * One day's numbers, shared by the Timeline headers and the 7-day summary so they always agree (TL-1).
 * Entries count on the day they started; sleep counts only the part inside the day (PRD AC-7).
 */
export function dayCounts(entries: Entry[], key: string, now: EpochMs): DayCounts {
  const [start, end] = dayBounds(key);
  const c: DayCounts = { feeds: 0, bottleMl: 0, diapers: 0, wet: 0, dirty: 0, pumps: 0, pumpMl: 0, sleepMs: 0 };
  for (const e of entries) {
    if (e.type === 'sleep') c.sleepMs += Math.max(0, Math.min(e.endedAt ?? now, end) - Math.max(e.startedAt, start));
    if (e.startedAt < start || e.startedAt >= end) continue;
    if (e.type === 'breastfeed') c.feeds++;
    if (e.type === 'bottle') {
      c.feeds++;
      c.bottleMl += e.details.amountMl;
    }
    if (e.type === 'pump') {
      c.pumps++;
      c.pumpMl += e.details.totalMl;
    }
    if (e.type === 'diaper') {
      c.diapers++;
      if (e.details.kind === 'wet' || e.details.kind === 'both') c.wet++;
      if (e.details.kind === 'dirty' || e.details.kind === 'both') c.dirty++;
    }
  }
  return c;
}

/**
 * "8 feeds · 6 diapers · 13h 20m sleep". When the sleep total holds part of a sleep that crosses
 * midnight, it says which part, since that sleep's row shows its whole length on one day only.
 */
export function dayTotals(entries: Entry[], key: string, now: EpochMs): string {
  const c = dayCounts(entries, key, now);
  const [start, end] = dayBounds(key);
  const sleeps = entries.filter((e) => e.type === 'sleep' && e.startedAt < end && (e.endedAt ?? now) > start);
  const split = sleeps.some((e) => e.startedAt < start) ? ' (since midnight)' : sleeps.some((e) => (e.endedAt ?? now) > end) ? ' (to midnight)' : '';
  return [count(c.feeds, 'feed'), count(c.diapers, 'diaper'), count(c.pumps, 'pump'), c.sleepMs ? `${durationLabel(c.sleepMs)} sleep${split}` : null]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Newest-first entries into day sections. An entry sits on the day it started, so an overnight
 * sleep shows once; a running one sits under Today, since it is happening now. Today is always present.
 */
export function groupByDay(entries: Entry[], now: EpochMs): DaySection[] {
  const today = toDateKey(new Date(now));
  const byDay = new Map<string, Entry[]>([[today, []]]);
  for (const entry of entries) {
    const key = entry.endedAt === null ? today : toDateKey(new Date(entry.startedAt));
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(entry);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, data]) => ({ key, title: dayTitle(key, now), totals: dayTotals(entries, key, now), data }));
}
