import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, Entry, EpochMs, Id, StashItem } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';
import { applyStashChanges, planStashUse } from '@/features/logging/stash';

export type Bottle = Extract<Entry, { type: 'bottle' }>;
export type BottleContents = Bottle['details']['contents'];

export const CONTENTS: { contents: BottleContents; label: string }[] = [
  { contents: 'breast_milk', label: 'Breast milk' },
  { contents: 'formula', label: 'Formula' },
  { contents: 'mixed', label: 'Mixed' },
];

export const AMOUNT = { min: 5, max: 500, step: 10 } as const;
const DEFAULT_PRESETS = [60, 90, 120];

/** The three most recent different amounts, newest first, topped up with common sizes (2, 3, 4 oz in ounces). */
export function bottlePresets(recent: Bottle[], defaults: number[] = DEFAULT_PRESETS): number[] {
  const presets: number[] = [];
  for (const amount of [...recent.map((b) => b.details.amountMl), ...defaults]) {
    if (!presets.includes(amount)) presets.push(amount);
    if (presets.length === 3) break;
  }
  return presets;
}

/** The sheet remembers the last contents chosen. */
export const lastContents = (recent: Bottle[]): BottleContents => recent[0]?.details.contents ?? 'breast_milk';

export const clampAmount = (ml: number) => Math.min(AMOUNT.max, Math.max(AMOUNT.min, Math.round(ml)));

/** Contents that can come from the stash. */
export const canUseStash = (contents: BottleContents) => contents !== 'formula';

/**
 * A bottle is logged as a moment, at the time chip's time. With `stash`, the amount comes off the
 * chosen item (and, with `takeRest`, the next oldest) in the same transaction (QL-8).
 * Returns how to undo, which also puts the milk back.
 */
export async function logBottle(
  db: SQLiteDatabase,
  args: {
    child: Child;
    contents: BottleContents;
    amountMl: number;
    at: EpochMs;
    stash?: { stored: StashItem[]; chosenId: Id; takeRest: boolean } | null;
  },
) {
  const { memberId } = await ensureHousehold(db);
  const amountMl = clampAmount(args.amountMl);
  const stash = args.stash ?? null;
  const entry: Bottle = {
    ...entryBase({ child: args.child, memberId, startedAt: args.at, endedAt: args.at }),
    type: 'bottle',
    details: { contents: args.contents, amountMl, stashItemId: stash?.chosenId ?? null },
  };
  let before: Awaited<ReturnType<typeof applyStashChanges>> = [];
  await db.withTransactionAsync(async () => {
    await saveEntry(db, entry, memberId);
    if (stash) {
      const { changes } = planStashUse(stash.stored, stash.chosenId, amountMl, stash.takeRest);
      before = await applyStashChanges(db, stash.stored, changes, memberId);
    }
  });
  return () =>
    db.withTransactionAsync(async () => {
      await deleteEntry(db, entry.id, memberId);
      await applyStashChanges(db, stash?.stored ?? [], before, memberId);
    });
}
