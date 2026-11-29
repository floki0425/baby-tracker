import type { SQLiteDatabase } from 'expo-sqlite';

import { setStashItem } from '@/db/repositories/stash';
import type { Id, StashItem } from '@/db/types';

export type StashChange = { id: Id; volumeMl: number; status: StashItem['status'] };

/**
 * How a bottle draws on the stash (QL-8): the amount comes off the chosen item, which is marked
 * used at zero. When the bottle is bigger and `takeRest` is set, the rest comes from the next
 * oldest items in turn. Returns the changes and how much the stash could not cover.
 */
export function planStashUse(stored: StashItem[], chosenId: Id, amountMl: number, takeRest: boolean) {
  const chosen = stored.find((s) => s.id === chosenId);
  const order = chosen ? [chosen, ...(takeRest ? stored.filter((s) => s.id !== chosenId) : [])] : [];
  const changes: StashChange[] = [];
  let left = amountMl;
  for (const item of order) {
    if (left <= 0) break;
    const take = Math.min(left, item.volumeMl);
    left -= take;
    const volumeMl = item.volumeMl - take;
    changes.push({ id: item.id, volumeMl, status: volumeMl === 0 ? 'used' : 'stored' });
  }
  return { changes, shortMl: Math.max(0, left) };
}

/** Applies changes and returns the ones that put every item back as it was, for Undo. */
export async function applyStashChanges(db: SQLiteDatabase, stored: StashItem[], changes: StashChange[], memberId: Id) {
  const before = changes.map((c) => {
    const item = stored.find((s) => s.id === c.id)!;
    return { id: item.id, volumeMl: item.volumeMl, status: item.status };
  });
  for (const c of changes) await setStashItem(db, c.id, c, memberId);
  return before;
}

/** "Fridge 320 ml · Freezer 1200 ml": what is stored in each place. */
export function stashTotals(stored: StashItem[]) {
  const sum = (location: StashItem['location']) => stored.filter((s) => s.location === location).reduce((n, s) => n + s.volumeMl, 0);
  return { fridge: sum('fridge'), freezer: sum('freezer') };
}
