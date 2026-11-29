import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, Entry, EpochMs } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';

export type Bottle = Extract<Entry, { type: 'bottle' }>;
export type BottleContents = Bottle['details']['contents'];

export const CONTENTS: { contents: BottleContents; label: string }[] = [
  { contents: 'breast_milk', label: 'Breast milk' },
  { contents: 'formula', label: 'Formula' },
  { contents: 'mixed', label: 'Mixed' },
];

export const AMOUNT = { min: 5, max: 500, step: 10 } as const;
const DEFAULT_PRESETS = [60, 90, 120];

/** The three most recent different amounts, newest first, topped up with common sizes. */
export function bottlePresets(recent: Bottle[]): number[] {
  const presets: number[] = [];
  for (const amount of [...recent.map((b) => b.details.amountMl), ...DEFAULT_PRESETS]) {
    if (!presets.includes(amount)) presets.push(amount);
    if (presets.length === 3) break;
  }
  return presets;
}

/** The sheet remembers the last contents chosen. */
export const lastContents = (recent: Bottle[]): BottleContents => recent[0]?.details.contents ?? 'breast_milk';

export const clampAmount = (ml: number) => Math.min(AMOUNT.max, Math.max(AMOUNT.min, Math.round(ml)));

/** A bottle is logged as a moment, at the time chip's time. Returns how to undo. */
export async function logBottle(db: SQLiteDatabase, args: { child: Child; contents: BottleContents; amountMl: number; at: EpochMs }) {
  const { memberId } = await ensureHousehold(db);
  const entry: Bottle = {
    ...entryBase({ child: args.child, memberId, startedAt: args.at, endedAt: args.at }),
    type: 'bottle',
    details: { contents: args.contents, amountMl: clampAmount(args.amountMl), stashItemId: null },
  };
  await saveEntry(db, entry, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}
