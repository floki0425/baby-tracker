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
];

export interface DaySection {
  key: string; // 'YYYY-MM-DD', the viewer's local day
  title: string;
  totals: string;
  data: Entry[];
}

/** Local midnight to next local midnight; built from calendar parts so DST days are 23 or 25 hours. */
function dayBounds(key: string): [EpochMs, EpochMs] {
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
  if (key === today) return 'Today';
  if (key === yesterday) return 'Yesterday';
  return fromDateKey(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : null);

/** "8 feeds · 6 diapers · 13h 20m sleep". Sleep counts only the part inside the day (PRD AC-7). */
export function dayTotals(entries: Entry[], key: string, now: EpochMs): string {
  const [start, end] = dayBounds(key);
  const starts = entries.filter((e) => e.startedAt >= start && e.startedAt < end);
  const sleepMs = entries
    .filter((e) => e.type === 'sleep')
    .reduce((sum, e) => sum + Math.max(0, Math.min(e.endedAt ?? now, end) - Math.max(e.startedAt, start)), 0);
  return [
    count(starts.filter((e) => e.type === 'breastfeed' || e.type === 'bottle').length, 'feed'),
    count(starts.filter((e) => e.type === 'diaper').length, 'diaper'),
    count(starts.filter((e) => e.type === 'pump').length, 'pump'),
    sleepMs ? `${durationLabel(sleepMs)} sleep` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Newest-first entries into day sections. An entry sits on the day it started, so an overnight
 * sleep shows once; Today is always present, even when empty.
 */
export function groupByDay(entries: Entry[], now: EpochMs): DaySection[] {
  const today = toDateKey(new Date(now));
  const byDay = new Map<string, Entry[]>([[today, []]]);
  for (const entry of entries) {
    const key = toDateKey(new Date(entry.startedAt));
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(entry);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, data]) => ({ key, title: dayTitle(key, now), totals: dayTotals(entries, key, now), data }));
}
