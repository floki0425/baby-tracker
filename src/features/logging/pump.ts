import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import { deleteStashItem, insertStashItem } from '@/db/repositories/stash';
import type { Child, Entry, EpochMs, StashItem } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';

export type Pump = Extract<Entry, { type: 'pump' }>;

export const asPump = (entry: Entry | null | undefined) => (entry?.type === 'pump' ? entry : null);

export const PUMP_AMOUNT = { min: 0, max: 500, step: 10 } as const;

/** Per side, or a single total when the parent doesn't split it. */
export type PumpAmounts = { leftMl: number; rightMl: number } | { totalMl: number };

export function pumpDetails(amounts: PumpAmounts): Pump['details'] {
  return 'totalMl' in amounts
    ? { leftMl: null, rightMl: null, totalMl: amounts.totalMl }
    : { ...amounts, totalMl: amounts.leftMl + amounts.rightMl };
}

/** A pump timer: an entry with no end; the amounts are filled in when it stops. */
export async function startPump(db: SQLiteDatabase, child: Child, now: EpochMs): Promise<Pump> {
  const { memberId } = await ensureHousehold(db);
  const entry: Pump = {
    ...entryBase({ child, memberId, startedAt: now, endedAt: null }),
    type: 'pump',
    details: { leftMl: null, rightMl: null, totalMl: 0 },
  };
  await saveEntry(db, entry, memberId);
  return entry;
}

/**
 * Saves a pump session, finishing a running timer or as a new moment at `at`, and with `stash`
 * adds the milk to the fridge or freezer as one transaction, so neither exists without the other.
 * Returns how to undo both.
 */
export async function savePump(
  db: SQLiteDatabase,
  args: { child: Child; running: Pump | null; at: EpochMs; amounts: PumpAmounts; stash: StashItem['location'] | null },
) {
  const { memberId, householdId } = await ensureHousehold(db);
  const { child, running, at, amounts, stash } = args;
  const details = pumpDetails(amounts);
  const entry: Pump = running
    ? { ...running, endedAt: Math.max(at, running.startedAt), details }
    : { ...entryBase({ child, memberId, startedAt: at, endedAt: at }), type: 'pump', details };

  let stashId: string | null = null;
  await db.withTransactionAsync(async () => {
    await saveEntry(db, entry, memberId);
    if (stash && details.totalMl > 0) {
      stashId = await insertStashItem(db, { householdId, volumeMl: details.totalMl, pumpedAt: at, location: stash, sourceEntryId: entry.id, memberId });
    }
  });

  return async () => {
    await db.withTransactionAsync(async () => {
      // Same as feeds and sleep: Undo removes the session.
      await deleteEntry(db, entry.id, memberId);
      if (stashId) await deleteStashItem(db, stashId, memberId);
    });
  };
}
