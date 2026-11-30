// Pure sync decisions: rows in, decisions out, no database or network (architecture, step 4).

export type Row = Record<string, unknown>;

/** Synced tables, parents first: a child must reach the server before its entries. */
export const SYNCED_TABLES = ['households', 'household_members', 'children', 'stash_items', 'entries'] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

const ENTRY_TYPES = ['breastfeed', 'bottle', 'pump', 'diaper', 'sleep', 'growth', 'vaccination', 'milestone', 'meal', 'potty', 'routine'];

/** Last edit wins: the later phone time, ties broken by member id so both sides agree. */
export function isNewer(a: Row, b: Row): boolean {
  const [au, bu] = [Number(a.updated_at), Number(b.updated_at)];
  return au > bu || (au === bu && String(a.updated_by) > String(b.updated_by));
}

export type PullDecision = 'insert' | 'update' | 'skip';

/**
 * What a pulled row does to the phone. A local row that is dirty and newer wins (it goes up on the
 * next push); an identical row is skipped, so the 5-second overlap doesn't rewrite and re-render.
 */
export function pullDecision(local: Row | null, remote: Row): PullDecision {
  if (!local) return 'insert';
  if (Number(local.dirty) === 1 && isNewer(local, remote)) return 'skip';
  if (Number(local.dirty) !== 1 && local.updated_at === remote.updated_at && local.updated_by === remote.updated_by) return 'skip';
  return 'update';
}

const str = (v: unknown) => typeof v === 'string' && v.length > 0;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown) => v === null || num(v);
const strOrNull = (v: unknown) => v === null || typeof v === 'string';

/** Per-table checks for rows from the server: the app is the trust boundary for JSON details (D1). */
const VALID: Record<SyncedTable, (r: Row) => boolean> = {
  households: (r) => str(r.owner_member_id),
  household_members: (r) => str(r.household_id) && strOrNull(r.user_id) && str(r.display_name) && ['owner', 'coparent', 'logger', 'viewer'].includes(r.role as string),
  children: (r) =>
    str(r.household_id) && str(r.name) && /^\d{4}-\d{2}-\d{2}$/.test(String(r.birth_date)) && strOrNull(r.due_date) && str(r.colour) && numOrNull(r.archived_at) && strOrNull(r.routine ?? null),
  stash_items: (r) =>
    str(r.household_id) && num(r.volume_ml) && num(r.pumped_at) && (r.location === 'fridge' || r.location === 'freezer') && ['stored', 'used', 'discarded'].includes(String(r.status)),
  entries: (r) =>
    str(r.household_id) && str(r.child_id) && ENTRY_TYPES.includes(String(r.type)) && num(r.started_at) && numOrNull(r.ended_at) &&
    str(r.time_zone) && typeof r.details === 'object' && r.details !== null && !Array.isArray(r.details) && strOrNull(r.note) && str(r.created_by),
};

/** A server row as a phone row (details as JSON text, no server stamp), or null if it fails checks. */
export function fromServer(table: SyncedTable, row: Row): Row | null {
  if (!str(row.id) || !num(row.updated_at) || !str(row.updated_by) || !numOrNull(row.deleted_at) || !VALID[table](row)) return null;
  const { server_updated_at: _stamp, ...rest } = row;
  return table === 'entries' ? { ...rest, details: JSON.stringify(row.details) } : rest;
}

/** A phone row as a server row: without the phone-only dirty flag, details as JSON. */
export function toServer(table: SyncedTable, row: Row): Row {
  const { dirty: _dirty, ...rest } = row;
  return table === 'entries' ? { ...rest, details: JSON.parse(String(row.details)) } : rest;
}

/** Pull from 5 seconds before the cursor, to catch rows committed slightly out of order. */
export const OVERLAP_MS = 5_000;
export const pullFrom = (cursor: string | null) => (cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : null);

/** The newest server stamp seen; never moves backwards. */
export function nextCursor(cursor: string | null, rows: Row[]): string | null {
  let best = cursor;
  for (const r of rows) {
    const s = r.server_updated_at;
    if (typeof s === 'string' && (best === null || Date.parse(s) > Date.parse(best))) best = s;
  }
  return best;
}

/** Waits after consecutive failures (5 s, 30 s, 2 min), so a dead network doesn't drain the battery. */
export const retryDelayMs = (failures: number) => [5_000, 30_000, 120_000][Math.min(failures, 3) - 1] ?? 0;
