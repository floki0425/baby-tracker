import type { SQLiteDatabase } from 'expo-sqlite';

// Numbered steps: MIGRATIONS[0] is migration 1. Only ever append; never edit a shipped step,
// because phones in the wild are on every version.
export const MIGRATIONS: readonly string[] = [
  `
CREATE TABLE households (
  id TEXT PRIMARY KEY, owner_member_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted_at INTEGER,
  dirty INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE household_members (
  id TEXT PRIMARY KEY, household_id TEXT NOT NULL REFERENCES households(id),
  user_id TEXT,
  display_name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('owner','coparent')),
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted_at INTEGER,
  dirty INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE children (
  id TEXT PRIMARY KEY, household_id TEXT NOT NULL REFERENCES households(id),
  name TEXT NOT NULL, birth_date TEXT NOT NULL, due_date TEXT,
  feeding_type TEXT, colour TEXT NOT NULL, archived_at INTEGER,
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted_at INTEGER,
  dirty INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE entries (
  id TEXT PRIMARY KEY, household_id TEXT NOT NULL, child_id TEXT NOT NULL REFERENCES children(id),
  type TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER,
  time_zone TEXT NOT NULL, details TEXT NOT NULL,
  note TEXT, created_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted_at INTEGER,
  dirty INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX entries_child_time ON entries (child_id, started_at DESC);
CREATE INDEX entries_running ON entries (child_id, type) WHERE ended_at IS NULL AND deleted_at IS NULL;
CREATE TABLE stash_items (
  id TEXT PRIMARY KEY, household_id TEXT NOT NULL,
  volume_ml INTEGER NOT NULL, pumped_at INTEGER NOT NULL,
  location TEXT NOT NULL, status TEXT NOT NULL, source_entry_id TEXT,
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted_at INTEGER,
  dirty INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`,
  // 2: caregiver roles (R2). SQLite can't change a CHECK, so the table is rebuilt; nothing references it.
  `
CREATE TABLE household_members_new (
  id TEXT PRIMARY KEY, household_id TEXT NOT NULL REFERENCES households(id),
  user_id TEXT,
  display_name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('owner','coparent','logger','viewer')),
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL, deleted_at INTEGER,
  dirty INTEGER NOT NULL DEFAULT 1
);
INSERT INTO household_members_new SELECT id, household_id, user_id, display_name, role, updated_at, updated_by, deleted_at, dirty FROM household_members;
DROP TABLE household_members;
ALTER TABLE household_members_new RENAME TO household_members;
`,
  // 3: a child's daily routine checklist (R3), as JSON text.
  `ALTER TABLE children ADD COLUMN routine TEXT;`,
];

type MigratableDb = Pick<SQLiteDatabase, 'execAsync' | 'getFirstAsync' | 'withTransactionAsync'>;

/** SQLiteProvider onInit: runs every step above PRAGMA user_version in one transaction. */
export async function migrate(db: MigratableDb, migrations: readonly string[] = MIGRATIONS) {
  const current = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (current >= migrations.length) return;

  await db.execAsync('PRAGMA journal_mode = WAL'); // can't change inside a transaction
  await db.withTransactionAsync(async () => {
    for (const step of migrations.slice(current)) await db.execAsync(step);
    await db.execAsync(`PRAGMA user_version = ${migrations.length}`);
  });
}
