import type { Entry, EpochMs } from '@/db/types';
import { dayBounds, dayCounts, type DayCounts } from '@/features/timeline/group';
import { fromDateKey, toDateKey } from '@/lib/time';

export interface SummaryDay extends DayCounts {
  key: string;
  label: string; // "Mon", or "Today"
}

/** The last `days` local days, oldest first, ending today. */
export function lastDayKeys(now: EpochMs, days = 7): string[] {
  const today = fromDateKey(toDateKey(new Date(now)));
  return Array.from({ length: days }, (_, i) =>
    toDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i), 12)),
  );
}

/** Where to start reading entries for the summary: local midnight of its first day. */
export const summaryStart = (now: EpochMs, days = 7) => dayBounds(lastDayKeys(now, days)[0])[0];

/** Per-day counts and totals for the 7-day summary, oldest first. */
export function weekSummary(entries: Entry[], now: EpochMs, days = 7): SummaryDay[] {
  return lastDayKeys(now, days).map((key, i) => ({
    key,
    label: i === days - 1 ? 'Today' : fromDateKey(key).toLocaleDateString([], { weekday: 'short' }),
    ...dayCounts(entries, key, now),
  }));
}
