// Open audit findings in the sync engine (https://claude.ai/artifact/NHur8Gcz7vgiPddtH9jviM), each
// written as the behaviour we want and marked test.failing: it passes while the bug is there and
// fails once fixed, which is the cue to make it a plain test. The real engine runs on Node's
// SQLite with the app's migrations; Supabase is a small in-memory stand-in.
import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from '@/db/migrations';
import { stopSync, syncNow } from '@/sync/engine';

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID() }));
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockServer.client; } })); // read lazily: jest hoists this

type Row = Record<string, unknown>;
const mockServer = {
  household: null as string | null,
  rows: {} as Record<string, Row[]>,
  // Mirrors the server's triggers in their firing order: protect_membership() and protect_owner()
  // refuse a role or owner change, then keep_newest() ignores an edit older than the stored row.
  client: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }) },
    rpc: async (name: string) => (name === 'my_household' ? { data: mockServer.household, error: null } : { data: null, error: null }),
    from: (table: string) => {
      const rows = (mockServer.rows[table] ??= []);
      const done = (v: unknown) => ({ then: (ok: (x: unknown) => void) => ok(v) });
      const query = { select: () => query, eq: () => query, order: () => query, gt: () => query, range: () => done({ data: rows, error: null }) };
      return {
        ...query,
        upsert: (up: Row | Row[]) => {
          for (const r of [up].flat()) rows.splice(rows.findIndex((x) => x.id === r.id) >>> 0, 1, r);
          return done({ error: null });
        },
        update: (r: Row) => ({
          eq: (_: string, id: string) => {
            const found = rows.find((x) => x.id === id);
            if (table === 'household_members' && found && 'role' in r && found.role !== r.role)
              return done({ error: { code: 'P0001', message: 'membership can only change through household functions' } });
            if (table === 'households' && found && 'owner_member_id' in r && found.owner_member_id !== r.owner_member_id)
              return done({ error: { code: 'P0001', message: 'ownership can only change through household functions' } });
            if (found && Number(r.updated_at) >= Number(found.updated_at)) Object.assign(found, r);
            return done({ error: null });
          },
        }),
      };
    },
  },
};

/** expo-sqlite's async API over node:sqlite, enough for the engine and migrations. */
// node:sqlite (Node 22.5+); typed here because the app has no Node type definitions.
type Statement = { get: (...p: unknown[]) => unknown; all: (...p: unknown[]) => unknown[]; run: (...p: unknown[]) => unknown };
const { DatabaseSync } = jest.requireActual<{ DatabaseSync: new (path: string) => { exec: (sql: string) => void; prepare: (sql: string) => Statement } }>('node:sqlite');

function testDb(): SQLiteDatabase {
  const d = new DatabaseSync(':memory:');
  const params = (p: unknown[] = []) => p;
  const db = {
    execAsync: async (sql: string) => d.exec(sql),
    getFirstAsync: async (sql: string, p?: unknown[]) => d.prepare(sql).get(...params(p)) ?? null,
    getAllAsync: async (sql: string, p?: unknown[]) => d.prepare(sql).all(...params(p)),
    runAsync: async (sql: string, p?: unknown[]) => d.prepare(sql).run(...params(p)),
    withTransactionAsync: async (fn: () => Promise<void>) => {
      d.exec('BEGIN');
      try {
        await fn();
        d.exec('COMMIT');
      } catch (e) {
        d.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}

const entry = (id: string, household: string, child: string, member: string) =>
  [id, household, child, 'diaper', 1, 1, 'UTC', '{"kind":"wet"}', member, 1, member];
const ENTRY_SQL = `INSERT INTO entries (id, household_id, child_id, type, started_at, ended_at, time_zone, details, created_by, updated_at, updated_by)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

beforeEach(() => {
  mockServer.household = null;
  mockServer.rows = {};
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => stopSync());

// Control: proves the stand-in works, so the failing tests below fail for their bug, not the harness.
test("a new account uploads the phone's logs", async () => {
  const db = testDb();
  await migrate(db);
  await db.runAsync("INSERT INTO households (id, owner_member_id, updated_at, updated_by) VALUES ('hh', 'me', 1, 'me')");
  await db.runAsync("INSERT INTO household_members (id, household_id, user_id, display_name, role, updated_at, updated_by) VALUES ('me', 'hh', 'user-1', 'Me', 'owner', 1, 'me')");
  await db.runAsync("INSERT INTO children (id, household_id, name, birth_date, colour, updated_at, updated_by) VALUES ('child', 'hh', 'Ava', '2026-11-01', 'feed', 1, 'me')");
  await db.runAsync(ENTRY_SQL, entry('log', 'hh', 'child', 'me'));

  await syncNow(db);

  expect(mockServer.rows.entries?.map((e) => e.id)).toEqual(['log']);
  expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM entries WHERE dirty = 1')).toEqual({ n: 0 });
});

// F4: a guest logs on a new phone, then signs in to an account that already has a family elsewhere.
// Today sync stops at 'conflict' for good: the guest's logs never upload and the family never arrives.
test.failing("F4: a guest's logs reach the account's family after signing in", async () => {
  const db = testDb();
  await migrate(db);
  await db.runAsync("INSERT INTO households (id, owner_member_id, updated_at, updated_by) VALUES ('guest-hh', 'guest-me', 1, 'guest-me')");
  await db.runAsync("INSERT INTO household_members (id, household_id, user_id, display_name, role, updated_at, updated_by) VALUES ('guest-me', 'guest-hh', 'user-1', 'Me', 'owner', 1, 'guest-me')");
  await db.runAsync("INSERT INTO children (id, household_id, name, birth_date, colour, updated_at, updated_by) VALUES ('guest-child', 'guest-hh', 'Ava', '2026-11-01', 'feed', 1, 'guest-me')");
  await db.runAsync(ENTRY_SQL, entry('guest-log', 'guest-hh', 'guest-child', 'guest-me'));
  await db.runAsync("INSERT INTO sync_state (key, value) VALUES ('user_id', 'user-1')"); // as linkMember leaves it
  mockServer.household = 'family-hh';

  await syncNow(db);

  expect(mockServer.rows.entries?.map((e) => e.id)).toContain('guest-log');
});

// F10 (fixed): the owner makes this caregiver view-only while their own row waits to upload with the
// old role. The server refuses a role in a plain update (P0001), so the push leaves it out; the pull
// then brings the new role.
test('F10: a stale role waiting to upload does not stop sync', async () => {
  const db = testDb();
  await migrate(db);
  await db.runAsync("INSERT INTO households (id, owner_member_id, updated_at, updated_by, dirty) VALUES ('hh', 'maya', 1, 'maya', 0)");
  await db.runAsync("INSERT INTO household_members (id, household_id, user_id, display_name, role, updated_at, updated_by, dirty) VALUES ('rosa', 'hh', 'user-1', 'Rosa', 'coparent', 5, 'rosa', 1)");
  await db.runAsync("INSERT INTO sync_state (key, value) VALUES ('user_id', 'user-1'), ('household_id', 'hh')");
  mockServer.household = 'hh';
  mockServer.rows.household_members = [
    { id: 'rosa', household_id: 'hh', user_id: 'user-1', display_name: 'Rosa', role: 'viewer', updated_at: 10, updated_by: 'maya', deleted_at: null, server_updated_at: 't1' },
  ];

  await syncNow(db);

  expect(await db.getFirstAsync('SELECT role FROM household_members WHERE id = ?', ['rosa'])).toEqual({ role: 'viewer' });
});

// F10, households: ownership moved on the server while this phone's household row waited to upload.
test('a stale owner waiting to upload does not stop sync', async () => {
  const db = testDb();
  await migrate(db);
  await db.runAsync("INSERT INTO households (id, owner_member_id, updated_at, updated_by, dirty) VALUES ('hh', 'maya', 5, 'maya', 1)");
  await db.runAsync("INSERT INTO household_members (id, household_id, user_id, display_name, role, updated_at, updated_by, dirty) VALUES ('maya', 'hh', 'user-1', 'Maya', 'coparent', 1, 'maya', 0)");
  await db.runAsync("INSERT INTO sync_state (key, value) VALUES ('user_id', 'user-1'), ('household_id', 'hh')");
  mockServer.household = 'hh';
  mockServer.rows.households = [{ id: 'hh', owner_member_id: 'rosa', updated_at: 10, updated_by: 'maya', deleted_at: null, server_updated_at: 't1' }];

  await syncNow(db);

  expect(await db.getFirstAsync('SELECT owner_member_id FROM households WHERE id = ?', ['hh'])).toEqual({ owner_member_id: 'rosa' });
});
