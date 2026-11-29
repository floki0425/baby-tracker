import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry } from '@/db/repositories/entries';
import type { Entry, EpochMs } from '@/db/types';
import { stopFeed, type Breastfeed } from '@/features/logging/breastfeed';
import { currentSide, elapsedMs, isPaused } from '@/features/logging/breastfeed-timer';
import type { Pump } from '@/features/logging/pump';
import { stopSleep, type Sleep } from '@/features/logging/sleep';

// Breastfeeding, sleep and pump share one way of running: an entry with no end yet (UX plan, Timers).

export type Timer = Breastfeed | Sleep | Pump;

export const asTimer = (entry: Entry | null | undefined): Timer | null =>
  entry && entry.endedAt === null && (entry.type === 'breastfeed' || entry.type === 'sleep' || entry.type === 'pump') ? entry : null;

/** Time the timer has counted: feeds leave out pauses; sleep and pump run from their start. */
export const timerElapsed = (t: Timer, now: EpochMs) =>
  t.type === 'breastfeed' ? elapsedMs(t.details.segments, now) : Math.max(0, now - t.startedAt);

/** "Feeding (Left)", "Feeding (Left), paused", "Asleep". */
export function timerLabel(t: Timer): string {
  if (t.type === 'sleep') return 'Asleep';
  if (t.type === 'pump') return 'Pumping';
  const s = t.details.segments;
  return `Feeding (${currentSide(s) === 'left' ? 'Left' : 'Right'})${isPaused(s) ? ', paused' : ''}`;
}

/** What the timer is called in messages: "feed", "sleep". */
export const timerNoun = (t: Timer) => ({ breastfeed: 'feed', sleep: 'sleep', pump: 'pump' })[t.type];

/**
 * Decision Q5: past this long, the next open asks "Still going?". Reminders to check the log,
 * not feeding or sleep guidance.
 */
// shortcut: fixed thresholds; parents can change them once Settings exists (item 12).
export const THRESHOLD_MS: Record<Timer['type'], number> = { breastfeed: 60 * 60_000, sleep: 14 * 3_600_000, pump: 45 * 60_000 };

/** Wall-clock time since the start, so a feed paused for hours still counts as forgotten. */
export const isForgotten = (t: Timer, now: EpochMs) => now - t.startedAt > THRESHOLD_MS[t.type];

/** Stops and saves at `at`; returns how to undo. A pump stops through its amounts form instead. */
export const stopTimer = (db: SQLiteDatabase, t: Breastfeed | Sleep, at: EpochMs) =>
  t.type === 'breastfeed' ? stopFeed(db, t, at) : stopSleep(db, t, at);

export async function discardTimer(db: SQLiteDatabase, t: Timer) {
  const { memberId } = await ensureHousehold(db);
  await deleteEntry(db, t.id, memberId);
}
