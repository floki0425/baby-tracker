import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, runningEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, Entry, EpochMs, Side } from '@/db/types';
import { pastFeedSegments, startSegments, stop, type Segment } from '@/features/logging/breastfeed-timer';
import { entryBase } from '@/features/logging/entry-base';

export type Breastfeed = Extract<Entry, { type: 'breastfeed' }>;

export const asBreastfeed = (entry: Entry | null | undefined) => (entry?.type === 'breastfeed' ? entry : null);

/** The breastfeeding timer running for this child, if any. */
export async function runningFeed(db: SQLiteDatabase, childId: string) {
  return asBreastfeed(await runningEntry(db, childId, 'breastfeed'));
}

/** Starts a timer: an entry with no end yet, saved like any other, so it survives the app closing. */
export async function startFeed(db: SQLiteDatabase, child: Child, side: Side, now: EpochMs): Promise<Breastfeed> {
  const { memberId } = await ensureHousehold(db);
  const entry: Breastfeed = {
    ...entryBase({ child, memberId, startedAt: now, endedAt: null }),
    type: 'breastfeed',
    details: { segments: startSegments(side, now) },
  };
  await saveEntry(db, entry, memberId);
  return entry;
}

/** Saves a switch, pause or resume. */
export async function updateSegments(db: SQLiteDatabase, entry: Breastfeed, segments: Segment[]) {
  const { memberId } = await ensureHousehold(db);
  await saveEntry(db, { ...entry, details: { segments } }, memberId);
}

/** Stops and saves the feed; returns how to undo, which deletes it. */
export async function stopFeed(db: SQLiteDatabase, entry: Breastfeed, now: EpochMs) {
  const { memberId } = await ensureHousehold(db);
  await saveEntry(db, { ...entry, endedAt: now, details: { segments: stop(entry.details.segments, now) } }, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}

export async function discardFeed(db: SQLiteDatabase, entry: Breastfeed) {
  const { memberId } = await ensureHousehold(db);
  await deleteEntry(db, entry.id, memberId);
}

/** "Log a past feed": a start time and minutes per side. */
export async function logPastFeed(db: SQLiteDatabase, child: Child, startedAt: EpochMs, leftMin: number, rightMin: number) {
  const { memberId } = await ensureHousehold(db);
  const segments = pastFeedSegments(startedAt, leftMin, rightMin);
  const entry: Breastfeed = {
    ...entryBase({ child, memberId, startedAt, endedAt: segments[segments.length - 1].endedAt }),
    type: 'breastfeed',
    details: { segments },
  };
  await saveEntry(db, entry, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}
