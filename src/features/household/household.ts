import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Share } from 'react-native';

import { useLiveQuery } from '@/db/use-live-query';
import { cleanInviteCode, rehome, type ChildChoice } from '@/features/household/join-plan';
import type { InviteRole, Role } from '@/features/household/permissions';
import { supabase } from '@/lib/supabase';
import { getState, holdSync, setState, syncNow, whenIdle, wipeLocal } from '@/sync/engine';
import { SYNCED_TABLES } from '@/sync/rows';

function client() {
  if (!supabase) throw new Error('Accounts are not set up in this build.');
  return supabase;
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// --- Members ---------------------------------------------------------------------------------

export interface Member {
  id: string;
  displayName: string;
  role: Role;
  userId: string | null;
}

async function listMembers(db: SQLiteDatabase): Promise<Member[]> {
  return db.getAllAsync<Member>(
    `SELECT id, display_name AS displayName, role, user_id AS userId FROM household_members
     WHERE deleted_at IS NULL ORDER BY role = 'owner' DESC, display_name`,
  );
}

/** The household's caregivers, kept live; the owner first. */
export const useMembers = () => useLiveQuery('household_members', listMembers);

/** "MD" for Maya Diaz, "M" for Maya: the logged-by mark on timeline rows (decision T3). */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/**
 * "Logged by Daniel · edited by Maya" for the entry sheet, only when the household has 2
 * caregivers (decision T3); null otherwise.
 */
export function attribution(entry: { createdBy: string; updatedBy: string }, members: Member[]): string | null {
  if (members.length < 2) return null;
  const name = (id: string) => members.find((m) => m.id === id)?.displayName ?? 'a former caregiver';
  return entry.updatedBy === entry.createdBy ? `Logged by ${name(entry.createdBy)}` : `Logged by ${name(entry.createdBy)} · edited by ${name(entry.updatedBy)}`;
}

// --- Invites (owner) -------------------------------------------------------------------------

export interface PendingInvite {
  id: string;
  expiresAt: string;
}

/** The owner's pending invite, if any (CG-1). */
export async function pendingInvite(): Promise<PendingInvite | null> {
  const { data, error } = await client()
    .from('invites')
    .select('id, expires_at')
    .is('used_at', null)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return data[0] ? { id: data[0].id, expiresAt: data[0].expires_at } : null;
}

const inviteMessage = (code: string) =>
  `Join our family on BabyTrack, so we can both see feeds, diapers and sleep.\n\nOpen babytrack://join/${code}\nor enter the code ${code} in BabyTrack.`;

/**
 * Creates an invite and opens the share sheet. The code is kept on this phone so Share again
 * works; the server only stores its hash.
 */
export async function createAndShareInvite(db: SQLiteDatabase, role: InviteRole = 'coparent'): Promise<void> {
  const [invite] = await rpc<{ id: string; code: string; expires_at: string }[]>('create_invite', { p_role: role });
  await setState(db, 'invite', JSON.stringify({ id: invite.id, code: invite.code }));
  await Share.share({ message: inviteMessage(invite.code) });
}

/** Shares the pending invite again, or a new one if its code was made on another phone. */
export async function shareInviteAgain(db: SQLiteDatabase, invite: PendingInvite) {
  const saved = JSON.parse((await getState(db, 'invite')) ?? 'null') as { id: string; code: string } | null;
  if (saved?.id === invite.id) await Share.share({ message: inviteMessage(saved.code) });
  else await createAndShareInvite(db);
}

export const revokeInvite = (id: string) => rpc<void>('revoke_invite', { p_invite: id });

// --- Membership changes ----------------------------------------------------------------------

export async function removeMember(db: SQLiteDatabase, memberId: string) {
  await rpc<void>('remove_member', { p_member: memberId });
  await syncNow(db);
}

export async function setMemberRole(db: SQLiteDatabase, memberId: string, role: InviteRole) {
  await rpc<void>('set_member_role', { p_member: memberId, p_role: role });
  await syncNow(db);
}

export async function transferOwnership(db: SQLiteDatabase, memberId: string) {
  await rpc<void>('transfer_ownership', { p_member: memberId });
  await syncNow(db);
}

/** A co-parent leaves (CG-3): their logs stay in the household, and the household leaves this phone. */
export async function leaveHousehold(db: SQLiteDatabase) {
  await syncNow(db); // their last logs reach the household first
  await rpc<void>('leave_household');
  await wipeLocal(db);
}

// --- Joining ---------------------------------------------------------------------------------

export interface InvitePreview {
  householdId: string;
  ownerMemberId: string;
  inviter: string;
  own: boolean;
  full: boolean;
  role: InviteRole;
  children: { id: string; name: string }[];
}

export async function previewInvite(code: string): Promise<InvitePreview> {
  const p = await rpc<{
    error?: string; // a wrong or expired code, reported without raising so the server can count it
    household_id: string;
    owner_member_id: string;
    inviter: string;
    own: boolean;
    full: boolean;
    role?: InviteRole;
    children: { id: string; name: string }[];
  }>('invite_preview', { code: cleanInviteCode(code) });
  if (p.error) throw new Error(p.error);
  return {
    householdId: p.household_id,
    ownerMemberId: p.owner_member_id,
    inviter: p.inviter,
    own: p.own,
    full: p.full,
    role: p.role ?? 'coparent',
    children: p.children.map((c) => ({ id: c.id, name: c.name })),
  };
}

/**
 * Joins the household: the server adds this caregiver, then this phone's own logs move across as
 * chosen per child (merge, separate, or leave behind), and sync uploads them. Sync is held for the
 * move, so it never uploads this phone's old household in between.
 */
export async function joinHousehold(
  db: SQLiteDatabase,
  args: { code: string; preview: InvitePreview; displayName: string; userId: string; choices: Record<string, ChildChoice> },
) {
  holdSync(true);
  try {
    await whenIdle();
    const member = randomUUID();
    const household = await rpc<string | null>('accept_invite', { code: cleanInviteCode(args.code), p_member: member, p_display_name: args.displayName });
    if (!household) throw new Error('BT_INVITE_EXPIRED'); // previewed a moment ago, so expired or used since
    const now = Date.now();
    const moved = rehome(
      {
        children: await db.getAllAsync('SELECT * FROM children'),
        entries: await db.getAllAsync('SELECT * FROM entries'),
        stash: await db.getAllAsync('SELECT * FROM stash_items'),
      },
      args.choices,
      { household, member, now, newId: randomUUID },
    );
    // One transaction: if anything fails, this phone keeps its own logs exactly as they were.
    await db.withTransactionAsync(async () => {
      for (const table of [...SYNCED_TABLES].reverse()) await db.runAsync(`DELETE FROM ${table}`);
      await db.runAsync('DELETE FROM sync_state');
      // Placeholders until the first pull brings the real rows (updated_at 0, so the pull wins).
      await db.runAsync('INSERT INTO households (id, owner_member_id, updated_at, updated_by, dirty) VALUES (?, ?, 0, ?, 0)', [
        household, args.preview.ownerMemberId, args.preview.ownerMemberId,
      ]);
      await db.runAsync(
        "INSERT INTO household_members (id, household_id, user_id, display_name, role, updated_at, updated_by, dirty) VALUES (?, ?, ?, ?, ?, 0, ?, 0)",
        [member, household, args.userId, args.displayName.trim() || 'Caregiver', args.preview.role, member],
      );
      for (const [table, rows] of [['children', moved.children], ['entries', moved.entries], ['stash_items', moved.stash]] as const) {
        for (const row of rows) {
          const cols = Object.keys(row);
          await db.runAsync(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] as string | number | null));
        }
      }
      await db.runAsync('INSERT INTO sync_state (key, value) VALUES (?, ?), (?, ?)', ['user_id', args.userId, 'household_id', household]);
    });
  } finally {
    holdSync(false);
  }
  await syncNow(db);
}
