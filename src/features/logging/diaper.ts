import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, EpochMs, Id } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';

export type DiaperKind = 'wet' | 'dirty' | 'both' | 'dry';

export const DIAPER_KINDS: { kind: DiaperKind; label: string }[] = [
  { kind: 'wet', label: 'Wet' },
  { kind: 'dirty', label: 'Dirty' },
  { kind: 'both', label: 'Both' },
  { kind: 'dry', label: 'Dry' },
];

/** A diaper change is a moment, so it starts and ends at the same time. */
export function buildDiaperEntry(args: { child: Child; memberId: Id; kind: DiaperKind; at: EpochMs; note: string }) {
  const { child, memberId, kind, at, note } = args;
  return {
    ...entryBase({ child, memberId, startedAt: at, endedAt: at, note }),
    type: 'diaper' as const,
    details: { kind, colour: null, consistency: null },
  };
}

const WEEK_MS = 7 * 86_400_000;

/** Times over 7 days old ask first, to catch a wrong-day slip (UX plan, Time adjust). */
export const needsOldTimeConfirm = (at: EpochMs, now: EpochMs) => now - at > WEEK_MS;

/** Saves a diaper for the child and returns how to undo it. */
export async function logDiaper(db: SQLiteDatabase, args: { child: Child; kind: DiaperKind; at: EpochMs; note: string }) {
  const { memberId } = await ensureHousehold(db);
  const entry = buildDiaperEntry({ ...args, memberId });
  await saveEntry(db, entry, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}
