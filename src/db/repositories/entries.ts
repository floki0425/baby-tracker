import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Entry, EntryType, EpochMs, Id, SyncFields } from '@/db/types';

/** One row of the entries table as SQLite returns it. */
export interface EntryRow {
  id: string;
  household_id: string;
  child_id: string;
  type: string;
  started_at: number;
  ended_at: number | null;
  time_zone: string;
  details: string;
  note: string | null;
  created_by: string;
  updated_at: number;
  updated_by: string;
  deleted_at: number | null;
}

export function rowToEntry(row: EntryRow & { dirty?: number }): Entry {
  return {
    id: row.id,
    householdId: row.household_id,
    childId: row.child_id,
    type: row.type,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    timeZone: row.time_zone,
    details: JSON.parse(row.details),
    note: row.note,
    createdBy: row.created_by,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
    deletedAt: row.deleted_at,
    dirty: row.dirty === undefined ? undefined : row.dirty === 1,
  } as Entry; // the type column decides the details shape; only this module writes it
}

export function entryToRow(entry: Entry): EntryRow {
  return {
    id: entry.id,
    household_id: entry.householdId,
    child_id: entry.childId,
    type: entry.type,
    started_at: entry.startedAt,
    ended_at: entry.endedAt,
    time_zone: entry.timeZone,
    details: JSON.stringify(entry.details),
    note: entry.note,
    created_by: entry.createdBy,
    updated_at: entry.updatedAt,
    updated_by: entry.updatedBy,
    deleted_at: entry.deletedAt,
  };
}

/** Fields every new row starts with: its final ID is made here, on the phone. */
export function newSyncFields(householdId: Id, memberId: Id): SyncFields {
  return { id: randomUUID(), householdId, updatedAt: Date.now(), updatedBy: memberId, deletedAt: null };
}

const COLUMNS: (keyof EntryRow)[] = [
  'id', 'household_id', 'child_id', 'type', 'started_at', 'ended_at', 'time_zone',
  'details', 'note', 'created_by', 'updated_at', 'updated_by', 'deleted_at',
];

/** Inserts or updates an entry, stamps the edit time and marks it for sync. */
export async function saveEntry(db: SQLiteDatabase, entry: Entry, memberId: Id) {
  const row = entryToRow({ ...entry, updatedAt: Date.now(), updatedBy: memberId });
  await db.runAsync(
    `INSERT INTO entries (${COLUMNS.join(', ')}, dirty) VALUES (${COLUMNS.map(() => '?').join(', ')}, 1)
     ON CONFLICT(id) DO UPDATE SET ${COLUMNS.filter((c) => c !== 'id')
       .map((c) => `${c} = excluded.${c}`)
       .join(', ')}, dirty = 1`,
    COLUMNS.map((c) => row[c]),
  );
}

/** Soft delete: the row stays so the delete can sync; undo is saveEntry with deletedAt null. */
export async function deleteEntry(db: SQLiteDatabase, id: Id, memberId: Id) {
  await db.runAsync('UPDATE entries SET deleted_at = ?, updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?', [
    Date.now(),
    Date.now(),
    memberId,
    id,
  ]);
}

/** Undoes deleteEntry; the row comes back exactly as it was. */
export async function restoreEntry(db: SQLiteDatabase, id: Id, memberId: Id) {
  await db.runAsync('UPDATE entries SET deleted_at = NULL, updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?', [
    Date.now(),
    memberId,
    id,
  ]);
}

export async function getEntry(db: SQLiteDatabase, id: Id): Promise<Entry | null> {
  const row = await db.getFirstAsync<EntryRow>('SELECT * FROM entries WHERE id = ? AND deleted_at IS NULL', [id]);
  return row ? rowToEntry(row) : null;
}

/** A child's entries, newest first, optionally only some types (the timeline filter) and only those started before `before` (jump to a date). */
export async function listEntries(
  db: SQLiteDatabase,
  childId: Id,
  { limit = 200, types = null, before = null }: { limit?: number; types?: readonly EntryType[] | null; before?: EpochMs | null } = {},
): Promise<Entry[]> {
  const typeClause = types ? ` AND type IN (${types.map(() => '?').join(', ')})` : '';
  const beforeClause = before === null ? '' : ' AND started_at < ?';
  const rows = await db.getAllAsync<EntryRow>(
    `SELECT * FROM entries WHERE child_id = ? AND deleted_at IS NULL${typeClause}${beforeClause} ORDER BY started_at DESC LIMIT ?`,
    [childId, ...(types ?? []), ...(before === null ? [] : [before]), limit],
  );
  return rows.map(rowToEntry);
}

/** Entries still going or ending at or after `from`, so an overnight sleep that started earlier is included. */
export async function entriesSince(db: SQLiteDatabase, childId: Id, from: EpochMs): Promise<Entry[]> {
  const rows = await db.getAllAsync<EntryRow>(
    'SELECT * FROM entries WHERE child_id = ? AND deleted_at IS NULL AND (ended_at IS NULL OR ended_at >= ?) ORDER BY started_at',
    [childId, from],
  );
  return rows.map(rowToEntry);
}

/** Every child's bottles started at or after `from`: the stash is the household's, so twins draw on one supply. */
export async function householdBottlesSince(db: SQLiteDatabase, from: EpochMs): Promise<Entry[]> {
  const rows = await db.getAllAsync<EntryRow>(
    "SELECT * FROM entries WHERE type = 'bottle' AND deleted_at IS NULL AND started_at >= ? ORDER BY started_at",
    [from],
  );
  return rows.map(rowToEntry);
}

/** The latest entry of some types, e.g. the dashboard's "last diaper" or "last feed" (breast or bottle). */
export async function lastEntry(db: SQLiteDatabase, childId: Id, types: readonly EntryType[]): Promise<Entry | null> {
  const row = await db.getFirstAsync<EntryRow>(
    `SELECT * FROM entries WHERE child_id = ? AND type IN (${types.map(() => '?').join(', ')}) AND deleted_at IS NULL
     ORDER BY started_at DESC LIMIT 1`,
    [childId, ...types],
  );
  return row ? rowToEntry(row) : null;
}

/** The timer still running for this child and type, if any (uses the entries_running index). */
export async function runningEntry(db: SQLiteDatabase, childId: Id, type: EntryType): Promise<Entry | null> {
  const row = await db.getFirstAsync<EntryRow>(
    'SELECT * FROM entries WHERE child_id = ? AND type = ? AND ended_at IS NULL AND deleted_at IS NULL LIMIT 1',
    [childId, type],
  );
  return row ? rowToEntry(row) : null;
}

/** Every timer still running for this child, oldest first. */
export async function runningEntries(db: SQLiteDatabase, childId: Id): Promise<Entry[]> {
  const rows = await db.getAllAsync<EntryRow>(
    'SELECT * FROM entries WHERE child_id = ? AND ended_at IS NULL AND deleted_at IS NULL ORDER BY started_at',
    [childId],
  );
  return rows.map(rowToEntry);
}
