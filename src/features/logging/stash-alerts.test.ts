import type { Entry, StashItem } from '@/db/types';
import { daysOfSupply, isPastLimit, limitReachedAt, stashAlerts, supplyLabel } from '@/features/logging/stash-alerts';

const at = (m: number, d: number, h: number, min = 0) => new Date(2026, m, d, h, min).getTime(); // local time
const now = at(11, 1, 12); // 1 Dec 2026, noon

let n = 0;
const item = (pumpedAt: number, location: StashItem['location'] = 'fridge', volumeMl = 100): StashItem => ({
  id: `s${n++}`, householdId: 'h', volumeMl, pumpedAt, location, status: 'stored', sourceEntryId: null,
  updatedAt: 0, updatedBy: 'm', deletedAt: null,
});
const bottle = (t: number, amountMl: number, contents: 'breast_milk' | 'formula' | 'mixed' = 'breast_milk') =>
  ({ id: `b${n++}`, type: 'bottle', startedAt: t, endedAt: t, details: { contents, amountMl, stashItemId: null } }) as Entry;

const limits = { fridgeDays: 4, freezerMonths: 6 };

test('fridge limits count days; freezer limits count calendar months; no limit, no alert', () => {
  expect(limitReachedAt(item(at(10, 28, 22)), limits)).toBe(at(11, 2, 22));
  expect(limitReachedAt(item(at(5, 30, 8), 'freezer'), limits)).toBe(at(11, 30, 8));
  expect(limitReachedAt(item(at(10, 28, 22)), { fridgeDays: null, freezerMonths: 6 })).toBeNull();
  expect(isPastLimit(item(at(10, 26, 9)), limits, now)).toBe(true);
  expect(isPastLimit(item(at(10, 28, 22)), limits, now)).toBe(false);
});

test('one alert per day at 9:00, counting every item that reaches its limit that day', () => {
  const stored = [item(at(10, 28, 22)), item(at(10, 28, 23)), item(at(10, 29, 7)), item(at(10, 20, 7))];
  expect(stashAlerts(stored, limits, now)).toEqual([
    { key: '2026-12-02', fireAt: at(11, 2, 9), count: 2 },
    { key: '2026-12-03', fireAt: at(11, 3, 9), count: 1 },
  ]); // the one already past its limit is left to the stash screen
});

test('a limit reached later today alerts at that moment, since 9:00 has passed', () => {
  expect(stashAlerts([item(at(10, 27, 18))], limits, now)).toEqual([{ key: '2026-12-01', fireAt: at(11, 1, 18), count: 1 }]);
});

test('days of supply from the last 7 whole days of breast-milk bottles', () => {
  const bottles = [
    bottle(at(10, 24, 10), 700), // 24 Nov: first whole day
    bottle(at(10, 30, 20), 700), // 30 Nov: last whole day
    bottle(at(11, 1, 9), 5000), // today: still going, not counted
    bottle(at(10, 23, 9), 5000), // before the window
    bottle(at(10, 26, 9), 5000, 'formula'),
    bottle(at(10, 26, 9), 5000, 'mixed'),
  ];
  expect(daysOfSupply(1000, bottles, now)).toBe(5); // 1400 ml / 7 = 200 ml a day
  expect(daysOfSupply(1000, [], now)).toBeNull();
  expect(supplyLabel(5.4)).toBe('About 5 days');
  expect(supplyLabel(1.2)).toBe('About 1 day');
  expect(supplyLabel(0.4)).toBe('Less than a day');
});
