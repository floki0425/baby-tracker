import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Child, Id } from '@/db/types';
import { monthsOld } from '@/lib/time';

/** The free plan's child limit (PRD AC-11); a third child is not offered in R1. */
export const MAX_CHILDREN = 2;

/** Theme colour keys a child can wear; the first unused one is picked for a new child. */
export const CHILD_COLOURS = ['sleep', 'diaper', 'pump', 'growth', 'health', 'milestone'] as const;

export function nextChildColour(used: readonly string[]): string {
  return CHILD_COLOURS.find((c) => !used.includes(c)) ?? CHILD_COLOURS[0];
}

/** What a parent types; checked before saving. Returns an error to show, or null. */
export function childError(input: { name: string; birthDate: string }, today: string): string | null {
  const name = input.name.trim();
  if (!name) return 'Enter a name or nickname.';
  if (name.length > 30) return 'Use 30 characters or fewer.';
  if (input.birthDate > today) return "The date of birth can't be in the future. Come back after your baby arrives.";
  return null;
}

/** A gentle, non-blocking note for children past the app's range. */
export function childNote(birthDate: string, today: string): string | null {
  return monthsOld(birthDate, today) >= 36 ? 'BabyTrack is designed for 0 to 3 years, but you can still use it.' : null;
}

interface ChildRow {
  id: string;
  household_id: string;
  name: string;
  birth_date: string;
  due_date: string | null;
  feeding_type: string | null;
  colour: string;
  archived_at: number | null;
  routine: string | null;
  updated_at: number;
  updated_by: string;
  deleted_at: number | null;
}

/** The stored checklist, or null when unset or unreadable (it arrives through sync as text). */
export function parseRoutine(text: string | null | undefined): string[] | null {
  try {
    const items: unknown = text ? JSON.parse(text) : null;
    return Array.isArray(items) && items.every((i) => typeof i === 'string') ? items : null;
  } catch {
    return null;
  }
}

function rowToChild(row: ChildRow): Child {
  return {
    id: row.id,
    householdId: row.household_id,
    name: row.name,
    birthDate: row.birth_date,
    dueDate: row.due_date,
    feedingType: row.feeding_type as Child['feedingType'],
    colour: row.colour,
    archivedAt: row.archived_at,
    routine: parseRoutine(row.routine),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
    deletedAt: row.deleted_at,
  };
}

/** Children in the switcher (not archived or deleted), in the order they were added. */
export async function listChildren(db: SQLiteDatabase): Promise<Child[]> {
  const rows = await db.getAllAsync<ChildRow>(
    'SELECT * FROM children WHERE deleted_at IS NULL AND archived_at IS NULL ORDER BY rowid',
  );
  return rows.map(rowToChild);
}

export async function getChild(db: SQLiteDatabase, id: Id): Promise<Child | null> {
  const row = await db.getFirstAsync<ChildRow>('SELECT * FROM children WHERE id = ?', [id]);
  return row ? rowToChild(row) : null;
}

/**
 * This phone's household and member. The first call creates both, so a parent can log
 * before having an account; signing in (backlog item 13) attaches them to a user.
 */
export async function ensureHousehold(db: SQLiteDatabase): Promise<{ householdId: Id; memberId: Id }> {
  const found = await db.getFirstAsync<{ householdId: Id; memberId: Id }>(
    // This phone's caregiver: the one linked to the signed-in account (a restored household has
    // several members), otherwise the owner made at onboarding.
    `SELECT household_id AS householdId, id AS memberId FROM household_members WHERE deleted_at IS NULL
     ORDER BY user_id IS NOT NULL AND user_id = (SELECT value FROM sync_state WHERE key = 'user_id') DESC, role = 'owner' DESC
     LIMIT 1`,
  );
  if (found) return found;

  const householdId = randomUUID();
  const memberId = randomUUID();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync('INSERT INTO households (id, owner_member_id, updated_at, updated_by) VALUES (?, ?, ?, ?)', [
      householdId, memberId, now, memberId,
    ]);
    await db.runAsync(
      "INSERT INTO household_members (id, household_id, display_name, role, updated_at, updated_by) VALUES (?, ?, 'Me', 'owner', ?, ?)",
      [memberId, householdId, now, memberId],
    );
  });
  return { householdId, memberId };
}

export type ChildInput = Pick<Child, 'name' | 'birthDate' | 'dueDate'> & { colour?: string; feedingType?: Child['feedingType'] };

/** Adds a child to this phone's household, with the next free colour unless one is given. */
export async function addChild(db: SQLiteDatabase, input: ChildInput): Promise<Id> {
  const { householdId, memberId } = await ensureHousehold(db);
  const used = (await listChildren(db)).map((c) => c.colour);
  const id = randomUUID();
  await db.runAsync(
    `INSERT INTO children (id, household_id, name, birth_date, due_date, colour, updated_at, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, householdId, input.name.trim(), input.birthDate, input.dueDate, input.colour ?? nextChildColour(used), Date.now(), memberId],
  );
  return id;
}

/** Saves edits; changing the birth date only changes age labels, never logged entries. */
export async function updateChild(db: SQLiteDatabase, id: Id, input: ChildInput) {
  const { memberId } = await ensureHousehold(db);
  await db.runAsync(
    `UPDATE children SET name = ?, birth_date = ?, due_date = ?, colour = COALESCE(?, colour),
       feeding_type = COALESCE(?, feeding_type), updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?`,
    [input.name.trim(), input.birthDate, input.dueDate, input.colour ?? null, input.feedingType ?? null, Date.now(), memberId, id],
  );
}

/** Feeding setup (UX step 2): how these children are fed; it picks which kind the Feed sheet opens on. */
export async function setFeedingType(db: SQLiteDatabase, ids: Id[], feedingType: NonNullable<Child['feedingType']>) {
  const { memberId } = await ensureHousehold(db);
  for (const id of ids) {
    await db.runAsync('UPDATE children SET feeding_type = ?, updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?', [feedingType, Date.now(), memberId, id]);
  }
}

/** The child's daily routine checklist (R3); null puts back the default. */
export async function setRoutine(db: SQLiteDatabase, id: Id, items: string[] | null) {
  const { memberId } = await ensureHousehold(db);
  await db.runAsync('UPDATE children SET routine = ?, updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?', [
    items ? JSON.stringify(items) : null, Date.now(), memberId, id,
  ]);
}
