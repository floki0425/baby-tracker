import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, Entry, EpochMs } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';

export type Sleep = Extract<Entry, { type: 'sleep' }>;
export type SleepLabel = Sleep['details']['label'];

export const SLEEP_LABELS: { label: SleepLabel; text: string }[] = [
  { label: 'nap', text: 'Nap' },
  { label: 'night', text: 'Night' },
];

export const asSleep = (entry: Entry | null | undefined) => (entry?.type === 'sleep' ? entry : null);

// shortcut: the night window is fixed at 19:00 to 07:00; it becomes a setting with item 12.
const NIGHT_FROM_HOUR = 19;
const NIGHT_TO_HOUR = 7;

/** Nap or night, from when the sleep started in the phone's zone. */
export function sleepLabel(startedAt: EpochMs): SleepLabel {
  const hour = new Date(startedAt).getHours();
  return hour >= NIGHT_FROM_HOUR || hour < NIGHT_TO_HOUR ? 'night' : 'nap';
}

/** Checks a past sleep typed in by hand. Returns a message to show, or null. */
export function pastSleepError(startedAt: EpochMs, endedAt: EpochMs, now: EpochMs): string | null {
  if (endedAt <= startedAt) return 'The end has to be after the start.';
  if (endedAt > now) return "The sleep can't end in the future.";
  if (endedAt - startedAt > 24 * 3_600_000) return 'A single sleep can be up to 24 hours. Check the dates.';
  return null;
}

export async function startSleep(db: SQLiteDatabase, child: Child, now: EpochMs): Promise<Sleep> {
  const { memberId } = await ensureHousehold(db);
  const entry: Sleep = {
    ...entryBase({ child, memberId, startedAt: now, endedAt: null }),
    type: 'sleep',
    details: { label: sleepLabel(now) },
  };
  await saveEntry(db, entry, memberId);
  return entry;
}

/** Ends the sleep at `at`, never before it started. Returns how to undo, which deletes it. */
export async function stopSleep(db: SQLiteDatabase, entry: Sleep, at: EpochMs) {
  const { memberId } = await ensureHousehold(db);
  await saveEntry(db, { ...entry, endedAt: Math.max(at, entry.startedAt) }, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}

export async function logPastSleep(db: SQLiteDatabase, child: Child, startedAt: EpochMs, endedAt: EpochMs, label: SleepLabel) {
  const { memberId } = await ensureHousehold(db);
  const entry: Sleep = { ...entryBase({ child, memberId, startedAt, endedAt }), type: 'sleep', details: { label } };
  await saveEntry(db, entry, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}
