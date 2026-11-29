import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { EpochMs, Id, StashItem } from '@/db/types';

interface StashRow {
  id: string;
  household_id: string;
  volume_ml: number;
  pumped_at: number;
  location: string;
  status: string;
  source_entry_id: string | null;
  updated_at: number;
  updated_by: string;
  deleted_at: number | null;
}

function rowToStash(row: StashRow): StashItem {
  return {
    id: row.id,
    householdId: row.household_id,
    volumeMl: row.volume_ml,
    pumpedAt: row.pumped_at,
    location: row.location as StashItem['location'],
    status: row.status as StashItem['status'],
    sourceEntryId: row.source_entry_id,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
    deletedAt: row.deleted_at,
  };
}

/** Milk still stored, oldest first: the order it should be used in. The stash belongs to the household. */
export async function listStoredStash(db: SQLiteDatabase): Promise<StashItem[]> {
  const rows = await db.getAllAsync<StashRow>(
    "SELECT * FROM stash_items WHERE status = 'stored' AND deleted_at IS NULL ORDER BY pumped_at, rowid",
  );
  return rows.map(rowToStash);
}

export async function insertStashItem(
  db: SQLiteDatabase,
  item: { householdId: Id; volumeMl: number; pumpedAt: EpochMs; location: StashItem['location']; sourceEntryId: Id | null; memberId: Id },
): Promise<Id> {
  const id = randomUUID();
  await db.runAsync(
    `INSERT INTO stash_items (id, household_id, volume_ml, pumped_at, location, status, source_entry_id, updated_at, updated_by)
     VALUES (?, ?, ?, ?, ?, 'stored', ?, ?, ?)`,
    [id, item.householdId, item.volumeMl, item.pumpedAt, item.location, item.sourceEntryId, Date.now(), item.memberId],
  );
  return id;
}

/** Sets what is left and whether it is still stored; used, discarded and undo all come through here. */
export async function setStashItem(db: SQLiteDatabase, id: Id, change: { volumeMl: number; status: StashItem['status'] }, memberId: Id) {
  await db.runAsync('UPDATE stash_items SET volume_ml = ?, status = ?, updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?', [
    change.volumeMl,
    change.status,
    Date.now(),
    memberId,
    id,
  ]);
}

/** Removes an item made by mistake (Undo of a pump). Soft, like entries, so the delete can sync. */
export async function deleteStashItem(db: SQLiteDatabase, id: Id, memberId: Id) {
  await db.runAsync('UPDATE stash_items SET deleted_at = ?, updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?', [
    Date.now(),
    Date.now(),
    memberId,
    id,
  ]);
}
