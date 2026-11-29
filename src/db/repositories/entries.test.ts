import { entryToRow, rowToEntry } from '@/db/repositories/entries';
import type { Entry } from '@/db/types';

const feed: Entry = {
  id: 'e1', householdId: 'h1', childId: 'c1', type: 'breastfeed',
  startedAt: 1_000, endedAt: null, timeZone: 'Europe/London', note: null, createdBy: 'm1',
  updatedAt: 2_000, updatedBy: 'm1', deletedAt: null,
  details: { segments: [{ side: 'left', startedAt: 1_000, endedAt: null }] },
};

test('an entry survives the trip to a row and back', () => {
  expect(rowToEntry(entryToRow(feed))).toEqual(feed);
});

test('details are stored as JSON text in snake_case columns', () => {
  const row = entryToRow(feed);
  expect(row.child_id).toBe('c1');
  expect(JSON.parse(row.details)).toEqual(feed.details);
});
