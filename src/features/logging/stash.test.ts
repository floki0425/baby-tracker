import type { StashItem } from '@/db/types';
import { planStashUse, stashTotals } from '@/features/logging/stash';

const item = (id: string, volumeMl: number, location: StashItem['location'] = 'freezer') =>
  ({ id, volumeMl, location, status: 'stored', pumpedAt: 0 }) as StashItem;

const stored = [item('a', 100), item('b', 120, 'fridge'), item('c', 80)];

test('a bottle comes off the chosen item, which stays stored while milk is left', () => {
  expect(planStashUse(stored, 'a', 60, false)).toEqual({ changes: [{ id: 'a', volumeMl: 40, status: 'stored' }], shortMl: 0 });
});

test('an item reaching zero is marked used (QL-8)', () => {
  expect(planStashUse(stored, 'a', 100, false).changes).toEqual([{ id: 'a', volumeMl: 0, status: 'used' }]);
});

test('a bigger bottle uses the whole item and, if asked, takes the rest from the next oldest', () => {
  expect(planStashUse(stored, 'a', 150, false)).toEqual({ changes: [{ id: 'a', volumeMl: 0, status: 'used' }], shortMl: 50 });
  expect(planStashUse(stored, 'a', 150, true)).toEqual({
    changes: [
      { id: 'a', volumeMl: 0, status: 'used' },
      { id: 'b', volumeMl: 70, status: 'stored' },
    ],
    shortMl: 0,
  });
});

test('more than the whole stash takes everything and reports what is short', () => {
  expect(planStashUse(stored, 'b', 400, true).shortMl).toBe(100);
});

test('totals add up each location', () => {
  expect(stashTotals(stored)).toEqual({ fridge: 120, freezer: 180 });
});
