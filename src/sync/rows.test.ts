import { fromServer, isNewer, nextCursor, pullDecision, pullFrom, retryDelayMs, toServer } from '@/sync/rows';

const row = (updated_at: number, updated_by = 'm1', extra = {}) => ({ id: 'e1', updated_at, updated_by, deleted_at: null, ...extra });

test('last edit wins, ties broken by member id so both phones agree', () => {
  expect(isNewer(row(2), row(1))).toBe(true);
  expect(isNewer(row(1), row(2))).toBe(false);
  expect(isNewer(row(1, 'm2'), row(1, 'm1'))).toBe(true);
  expect(isNewer(row(1, 'm1'), row(1, 'm1'))).toBe(false);
});

test('a dirty newer local row is not overwritten by a pull (architecture test plan)', () => {
  expect(pullDecision({ ...row(5), dirty: 1 }, row(4))).toBe('skip');
});

test('an older dirty local row loses to the server; a missing row is inserted', () => {
  expect(pullDecision({ ...row(3), dirty: 1 }, row(4))).toBe('update');
  expect(pullDecision(null, row(4))).toBe('insert');
});

test('a row already applied is skipped, so the overlap never rewrites it', () => {
  expect(pullDecision({ ...row(4), dirty: 0 }, row(4))).toBe('skip');
  expect(pullDecision({ ...row(3), dirty: 0 }, row(4))).toBe('update');
});

const serverEntry = {
  id: 'e1', household_id: 'h', child_id: 'c', type: 'diaper', started_at: 1, ended_at: 1, time_zone: 'Europe/London',
  details: { kind: 'wet', colour: null, consistency: null }, note: null, created_by: 'm1',
  updated_at: 1, updated_by: 'm1', deleted_at: null, server_updated_at: '2026-11-30T10:00:00.123456+00:00',
};

test('server rows are validated and converted; bad ones are refused, not crashed on', () => {
  const local = fromServer('entries', serverEntry)!;
  expect(local.details).toBe('{"kind":"wet","colour":null,"consistency":null}');
  expect(local).not.toHaveProperty('server_updated_at');
  expect(fromServer('entries', { ...serverEntry, type: 'bath' })).toBeNull(); // a type this version doesn't know
  expect(fromServer('entries', { ...serverEntry, details: '[]' })).toBeNull();
  expect(fromServer('entries', { ...serverEntry, updated_at: '1' })).toBeNull();
  expect(fromServer('children', { id: 'c', household_id: 'h', name: 'Ava', birth_date: '2026-11', due_date: null, colour: 'feed', archived_at: null, updated_at: 1, updated_by: 'm', deleted_at: null })).toBeNull();
});

test('phone rows go up without the dirty flag, with details as JSON', () => {
  const local = { ...fromServer('entries', serverEntry)!, dirty: 1 };
  const up = toServer('entries', local);
  expect(up).not.toHaveProperty('dirty');
  expect(up.details).toEqual(serverEntry.details);
});

test('the pull starts 5 seconds before the cursor, and the cursor only moves forward', () => {
  expect(pullFrom(null)).toBeNull();
  expect(pullFrom('2026-11-30T10:00:05.000Z')).toBe('2026-11-30T10:00:00.000Z');
  const rows = [{ server_updated_at: '2026-11-30T10:00:03Z' }, { server_updated_at: '2026-11-30T10:00:09Z' }];
  expect(nextCursor('2026-11-30T10:00:05Z', rows)).toBe('2026-11-30T10:00:09Z');
  expect(nextCursor('2026-11-30T10:00:10Z', rows)).toBe('2026-11-30T10:00:10Z');
});

test('retries wait 5 s, 30 s, then 2 minutes', () => {
  expect([0, 1, 2, 3, 9].map(retryDelayMs)).toEqual([0, 5_000, 30_000, 120_000, 120_000]);
});
