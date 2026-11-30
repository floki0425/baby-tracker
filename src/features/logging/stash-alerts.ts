import type { Entry, EpochMs, StashItem } from '@/db/types';
import { lastDayKeys } from '@/features/summary/summary';
import { dayBounds } from '@/features/timeline/group';
import { toDateKey } from '@/lib/time';

// Limits are the parent's own; BabyTrack ships no milk-storage guidance (PRD: no medical content).
// shortcut: open to every household until items 20-21 add the Plus entitlement (advanced stash is Plus).

export interface StashLimits {
  fridgeDays: number | null; // null: no alert
  freezerMonths: number | null;
}

const DAY = 86_400_000;
export const ALERT_HOUR = 9; // alerts arrive in the morning, not at the minute a night pump turns old

/** When an item passes the parent's limit for where it is stored, or null without a limit. */
export function limitReachedAt(item: StashItem, limits: StashLimits): EpochMs | null {
  if (item.location === 'fridge') return limits.fridgeDays === null ? null : item.pumpedAt + limits.fridgeDays * DAY;
  if (limits.freezerMonths === null) return null;
  const d = new Date(item.pumpedAt);
  d.setMonth(d.getMonth() + limits.freezerMonths); // calendar months, local time
  return d.getTime();
}

export const isPastLimit = (item: StashItem, limits: StashLimits, now: EpochMs) => {
  const at = limitReachedAt(item, limits);
  return at !== null && at <= now;
};

export interface StashAlert {
  key: string; // the local day, 'YYYY-MM-DD'
  fireAt: EpochMs;
  count: number;
}

/**
 * One notification per day on which stored items reach their limit, at 9:00 that day (or at the
 * moment itself, if 9:00 has already passed). Days already passed are left to the stash screen.
 */
export function stashAlerts(stored: StashItem[], limits: StashLimits, now: EpochMs): StashAlert[] {
  const byDay = new Map<string, { reached: EpochMs; count: number }>();
  for (const item of stored) {
    const reached = limitReachedAt(item, limits);
    if (reached === null || reached <= now) continue;
    const key = toDateKey(new Date(reached));
    const day = byDay.get(key);
    byDay.set(key, { reached: Math.min(day?.reached ?? reached, reached), count: (day?.count ?? 0) + 1 });
  }
  return [...byDay.entries()]
    .map(([key, { reached, count }]) => {
      const morning = dayBounds(key)[0] + ALERT_HOUR * 3_600_000; // shortcut: off by an hour on a DST-change day, harmless for a morning alert
      return { key, fireAt: morning > now ? morning : reached, count };
    })
    .sort((a, b) => a.fireAt - b.fireAt);
}

/**
 * How many days the stored milk lasts at the household's breast-milk bottle intake over the last 7
 * whole days (today is still going), or null with no such bottles. Mixed bottles are left out, as
 * their breast-milk share is unknown.
 */
export function daysOfSupply(storedMl: number, bottles: Entry[], now: EpochMs): number | null {
  const keys = lastDayKeys(now, 8).slice(0, 7);
  const [from] = dayBounds(keys[0]);
  const [to] = dayBounds(toDateKey(new Date(now)));
  let ml = 0;
  for (const b of bottles) {
    if (b.type === 'bottle' && b.details.contents === 'breast_milk' && b.startedAt >= from && b.startedAt < to) ml += b.details.amountMl;
  }
  return ml ? storedMl / (ml / 7) : null;
}

/** "About 6 days", "Less than a day". */
export const supplyLabel = (days: number) =>
  days < 1 ? 'Less than a day' : `About ${Math.round(days)} ${Math.round(days) === 1 ? 'day' : 'days'}`;
