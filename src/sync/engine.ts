import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';

import { ensureHousehold } from '@/db/repositories/children';
import { defaultChoices, rehome, type ChildLite, type LocalData } from '@/features/household/join-plan';
import { supabase } from '@/lib/supabase';
import { fromServer, nextCursor, pullDecision, pullFrom, retryDelayMs, SYNCED_TABLES, toServer, type Row, type SyncedTable } from '@/sync/rows';

const PUSH_BATCH = 100;
const PULL_PAGE = 500;

// --- Phone-only state (the sync_state table) -------------------------------------------------

export async function getState(db: SQLiteDatabase, key: string): Promise<string | null> {
  return (await db.getFirstAsync<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key]))?.value ?? null;
}

export async function setState(db: SQLiteDatabase, key: string, value: string) {
  await db.runAsync('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}

/** Logs, children and stash changes not yet on the server. */
export async function countUnsynced(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT (SELECT COUNT(*) FROM entries WHERE dirty = 1) + (SELECT COUNT(*) FROM children WHERE dirty = 1) + (SELECT COUNT(*) FROM stash_items WHERE dirty = 1) AS n',
  );
  return row?.n ?? 0;
}

const hasDirty = async (db: SQLiteDatabase) =>
  (await db.getFirstAsync(SYNCED_TABLES.map((t) => `SELECT 1 FROM ${t} WHERE dirty = 1`).join(' UNION ALL ') + ' LIMIT 1')) !== null;

/** Removes the household from this phone (sign-out, or before restoring an account's household). */
export async function wipeLocal(db: SQLiteDatabase) {
  await db.withTransactionAsync(async () => {
    for (const table of [...SYNCED_TABLES].reverse()) await db.runAsync(`DELETE FROM ${table}`);
    await db.runAsync('DELETE FROM sync_state');
  });
}

// --- Status, for the Account screen ----------------------------------------------------------

export interface SyncStatus {
  state: 'off' | 'syncing' | 'ok' | 'error' | 'conflict' | 'removed';
  lastSyncedAt: number | null;
}
let status: SyncStatus = { state: 'off', lastSyncedAt: null };
const listeners = new Set<() => void>();
function setStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  listeners.forEach((l) => l());
}
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );

// --- Sync ------------------------------------------------------------------------------------

function client() {
  if (!supabase) throw new Error('Accounts are not set up in this build.');
  return supabase;
}

/**
 * Links this phone to the account's household. A new account uploads the phone's household; an
 * account whose household is elsewhere is restored here, and this phone's own logs move into it
 * (bringIntoFamily). Returns the household id, or 'conflict'.
 */
async function link(db: SQLiteDatabase, userId: string): Promise<string | 'conflict' | 'removed'> {
  const { data: serverHousehold, error } = await client().rpc('my_household');
  if (error) throw error;
  const linked = await getState(db, 'household_id');
  if (linked && (await getState(db, 'user_id')) === userId) {
    if (serverHousehold === linked) return linked;
    if (serverHousehold) return 'conflict'; // never wipe logs because of a mix-up; keep them and stop
    // Removed by the owner (CG-2), or left on another phone: the server no longer lets us in.
    await wipeLocal(db);
    return 'removed';
  }

  const { householdId, memberId } = await ensureHousehold(db);

  if (!serverHousehold) {
    const me = await db.getFirstAsync<{ display_name: string }>('SELECT display_name FROM household_members WHERE id = ?', [memberId]);
    const created = await client().rpc('create_household', { p_household: householdId, p_member: memberId, p_display_name: me?.display_name ?? 'Me' });
    if (created.error) throw created.error;
    for (const table of SYNCED_TABLES) await db.runAsync(`UPDATE ${table} SET dirty = 1`); // first upload: everything
  } else if (serverHousehold !== householdId) {
    const own = await db.getFirstAsync<{ n: number }>('SELECT (SELECT COUNT(*) FROM children) + (SELECT COUNT(*) FROM entries) AS n');
    if ((own?.n ?? 0) === 0) await wipeLocal(db);
    else if (!(await bringIntoFamily(db, serverHousehold, userId))) return 'conflict';
  }
  const household = (serverHousehold as string | null) ?? householdId;
  await setState(db, 'user_id', userId);
  await setState(db, 'household_id', household);
  return household;
}

/**
 * Audit F4: logs made on this phone before signing in move into the account's family, as joining
 * by invite does (same-named children merge). Returns false, changing nothing, when some child's
 * logs would be left behind: a view-only caregiver, or no room for another child.
 */
async function bringIntoFamily(db: SQLiteDatabase, household: string, userId: string): Promise<boolean> {
  const [home, me, theirs] = await Promise.all([
    client().from('households').select('owner_member_id').eq('id', household).single(),
    client().from('household_members').select('id, display_name, role').eq('household_id', household).eq('user_id', userId).is('deleted_at', null).single(),
    client().from('children').select('id, name').eq('household_id', household).is('deleted_at', null),
  ]);
  for (const r of [home, me, theirs]) if (r.error) throw r.error;
  const owner = home.data!.owner_member_id; // single() errors when there is no row
  const { id: member, display_name: displayName, role } = me.data!;
  const mine = await db.getAllAsync<ChildLite>('SELECT id, name FROM children WHERE deleted_at IS NULL');
  const choices = defaultChoices(mine, theirs.data as ChildLite[], role === 'owner' ? 'coparent' : role); // owners have full access too
  if (Object.values(choices).some((c) => c.kind === 'leave')) return false;
  const local = {
    children: await db.getAllAsync<Row>('SELECT * FROM children'),
    entries: await db.getAllAsync<Row>('SELECT * FROM entries'),
    stash: await db.getAllAsync<Row>('SELECT * FROM stash_items'),
  };
  const moved = rehome(local, choices, { household, member, now: Date.now(), newId: randomUUID });
  await replaceLocal(db, { household, owner, member, userId, displayName, role }, moved);
  return true;
}

/**
 * Swaps this phone's household for another one, in one transaction, so a failure keeps the phone's
 * logs exactly as they were. The household and this caregiver go in as placeholders (updated_at 0,
 * so the next pull wins), then the logs moved across by rehome().
 */
export async function replaceLocal(
  db: SQLiteDatabase,
  to: { household: string; owner: string; member: string; userId: string; displayName: string; role: string },
  moved: LocalData,
) {
  await db.withTransactionAsync(async () => {
    for (const table of [...SYNCED_TABLES].reverse()) await db.runAsync(`DELETE FROM ${table}`);
    await db.runAsync('DELETE FROM sync_state');
    await db.runAsync('INSERT INTO households (id, owner_member_id, updated_at, updated_by, dirty) VALUES (?, ?, 0, ?, 0)', [to.household, to.owner, to.owner]);
    await db.runAsync(
      'INSERT INTO household_members (id, household_id, user_id, display_name, role, updated_at, updated_by, dirty) VALUES (?, ?, ?, ?, ?, 0, ?, 0)',
      [to.member, to.household, to.userId, to.displayName.trim() || 'Caregiver', to.role, to.member],
    );
    for (const [table, rows] of [['children', moved.children], ['entries', moved.entries], ['stash_items', moved.stash]] as const) {
      for (const row of rows) {
        const cols = Object.keys(row);
        await db.runAsync(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] as string | number | null));
      }
    }
    await db.runAsync('INSERT INTO sync_state (key, value) VALUES (?, ?), (?, ?)', ['user_id', to.userId, 'household_id', to.household]);
  });
}

const PERMISSION_DENIED = '42501';

/**
 * A batch the server refused for this caregiver's role (for example, they were made view-only
 * while offline): rows are retried one by one, and each refused row is undone on this phone. It
 * is deleted, and a full pull brings back the server's copy if there is one. Without this, one
 * refused row would stop every later sync.
 */
async function dropRefused(db: SQLiteDatabase, table: SyncedTable, rows: Row[]) {
  const refused: string[] = [];
  for (const r of rows) {
    const { error } = await client().from(table).upsert(r, { onConflict: 'id' });
    if (error?.code === PERMISSION_DENIED) refused.push(r.id as string);
    else if (error) throw error;
    else await db.runAsync(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updated_at = ? AND dirty = 1`, [r.id as string, r.updated_at as number]);
  }
  if (!refused.length) return;
  console.warn(`sync: the server refused ${refused.length} ${table} change(s) for this caregiver's role; undoing them here`);
  await db.withTransactionAsync(async () => {
    // A refused child can't be deleted while its logs point at it; those logs were refused too, and
    // children push first, so keep the child and only clear its flag. It returns to the server's copy on pull.
    if (table === 'children') {
      for (const id of refused) await db.runAsync('UPDATE children SET dirty = 0 WHERE id = ?', [id]);
    } else {
      for (const id of refused) await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, [id]);
    }
    await db.runAsync("DELETE FROM sync_state WHERE key = 'cursor'");
  });
}

/** Push: dirty rows, parents first, in batches; dirty clears only on rows unchanged since read. */
async function push(db: SQLiteDatabase) {
  for (const table of SYNCED_TABLES) {
    for (;;) {
      const rows = await db.getAllAsync<Row>(`SELECT * FROM ${table} WHERE dirty = 1 LIMIT ${PUSH_BATCH}`);
      if (rows.length === 0) break;
      const up = rows.map((r) => toServer(table, r));
      if (table === 'households' || table === 'household_members') {
        // These exist from create_household(); an upsert would also need an insert right, which RLS withholds.
        for (const r of up) {
          // Role, account link, removal and ownership change only through household functions; a stale
          // copy sent here would make the server refuse the push, and every later sync with it (audit F10).
          const { role: _role, user_id: _user, deleted_at: _removed, ...member } = r;
          const { owner_member_id: _owner, ...household } = r;
          const { error } = await client().from(table).update(table === 'household_members' ? member : household).eq('id', r.id as string);
          if (error) throw error;
        }
      } else {
        const { error } = await client().from(table).upsert(up, { onConflict: 'id' });
        if (error?.code === PERMISSION_DENIED) {
          await dropRefused(db, table, up);
          continue; // the refused rows are no longer dirty; read the batch again
        }
        if (error) throw error;
      }
      await db.withTransactionAsync(async () => {
        for (const r of rows) await db.runAsync(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updated_at = ? AND dirty = 1`, [r.id as string, r.updated_at as number]);
      });
      if (rows.length < PUSH_BATCH) break;
    }
  }
}

const columnCache = new Map<SyncedTable, string[]>();
async function localColumns(db: SQLiteDatabase, table: SyncedTable) {
  if (!columnCache.has(table)) {
    const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    columnCache.set(table, info.map((c) => c.name).filter((c) => c !== 'dirty'));
  }
  return columnCache.get(table)!;
}

async function apply(db: SQLiteDatabase, table: SyncedTable, rows: Row[]) {
  const columns = await localColumns(db, table);
  const sql = `INSERT INTO ${table} (${columns.join(', ')}, dirty) VALUES (${columns.map(() => '?').join(', ')}, 0)
    ON CONFLICT(id) DO UPDATE SET ${columns.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}, dirty = 0`;
  await db.withTransactionAsync(async () => {
    for (const raw of rows) {
      const row = fromServer(table, raw);
      if (!row) {
        console.warn(`sync: skipped an invalid ${table} row`, raw.id);
        continue;
      }
      const local = await db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE id = ?`, [row.id as string]);
      if (pullDecision(local, row) === 'skip') continue;
      await db.runAsync(sql, columns.map((c) => (row[c] ?? null) as string | number | null));
    }
  });
}

/** Pull: this household's rows stamped after the cursor (less 5 s), oldest first, 500 at a time. */
async function pull(db: SQLiteDatabase, householdId: string) {
  const cursor = await getState(db, 'cursor');
  const from = pullFrom(cursor);
  let newest = cursor;
  for (const table of SYNCED_TABLES) {
    for (let offset = 0; ; offset += PULL_PAGE) {
      let query = client()
        .from(table)
        .select('*')
        .eq(table === 'households' ? 'id' : 'household_id', householdId)
        .order('server_updated_at')
        .order('id')
        .range(offset, offset + PULL_PAGE - 1);
      if (from) query = query.gt('server_updated_at', from);
      const { data, error } = await query;
      if (error) throw error;
      await apply(db, table, data);
      newest = nextCursor(newest, data);
      if (data.length < PULL_PAGE) break;
    }
  }
  if (newest && newest !== cursor) await setState(db, 'cursor', newest);
}

let running: Promise<void> | null = null;
let again = false;
let failures = 0;
let retry: ReturnType<typeof setTimeout> | undefined;

let held = false;
/** Pauses sync while the Join screen moves this phone into another household. */
export function holdSync(on: boolean) {
  held = on;
}
/** Resolves once no sync is running. */
export const whenIdle = () => running ?? Promise.resolve();

async function runOnce(db: SQLiteDatabase) {
  if (held) return;
  const { data } = await client().auth.getSession();
  if (!data.session) return setStatus({ state: 'off' });
  setStatus({ state: 'syncing' });
  const household = await link(db, data.session.user.id);
  if (household === 'conflict' || household === 'removed') return setStatus({ state: household });
  await push(db);
  await pull(db, household);
  setStatus({ state: 'ok', lastSyncedAt: Date.now() });
}

/**
 * Pushes then pulls. Only one sync runs at a time; a call during a sync queues one more run.
 * Failures retry on a growing wait; nothing is lost, because dirty flags and the cursor are saved.
 */
export function syncNow(db: SQLiteDatabase): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  clearTimeout(retry);
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce(db);
      } while (again);
      failures = 0;
    } catch (e) {
      failures++;
      console.warn('sync failed', e);
      setStatus({ state: 'error' });
      retry = setTimeout(() => syncNow(db), retryDelayMs(failures));
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Runs a sync 2 seconds after the last local save, so a burst of logs is one sync. */
export function syncSoon(db: SQLiteDatabase): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (await hasDirty(db)) syncNow(db);
    }, 2_000);
  };
}

/** Stops scheduled retries (on sign-out). */
export function stopSync() {
  clearTimeout(retry);
  failures = 0;
  setStatus({ state: 'off', lastSyncedAt: null });
}
