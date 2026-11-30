import type { Entry } from '@/db/types';
import { feedClusters, growthVelocity, insightDays, pumpByTimeOfDay, sideBalance } from '@/features/insights/insights';

const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime(); // November 2026, local time
const now = at(29, 12);

let n = 0;
function entry(fields: Partial<Entry> & Pick<Entry, 'type' | 'details'>): Entry {
  return {
    id: `e${n++}`, householdId: 'h', childId: 'c', startedAt: now, endedAt: null, timeZone: 'UTC',
    note: null, createdBy: 'm', updatedAt: 0, updatedBy: 'm', deletedAt: null, ...fields,
  } as Entry;
}
const bottle = (t: number, amountMl = 90) =>
  entry({ type: 'bottle', startedAt: t, endedAt: t, details: { contents: 'formula', amountMl, stashItemId: null } });
const sleep = (from: number, to: number | null) => entry({ type: 'sleep', startedAt: from, endedAt: to, details: { label: 'nap' } });
const growth = (t: number, weightG: number | null) =>
  entry({ type: 'growth', startedAt: t, endedAt: t, details: { weightG, lengthMm: null, headMm: null, source: 'home' } });
const byStart = (es: Entry[]) => [...es].sort((a, b) => a.startedAt - b.startedAt);

test('30 days, oldest first, labelled by day of the month', () => {
  const days = insightDays([], now);
  expect(days).toHaveLength(30);
  expect(days[29]).toMatchObject({ key: '2026-11-29', label: '29', feedGapMs: 0, longestSleepMs: 0 });
});

test('feed gaps average per day, and the first feed after midnight counts from the last one before it', () => {
  const entries = byStart([bottle(at(27, 22)), bottle(at(28, 1)), bottle(at(28, 4)), bottle(at(28, 10))]);
  const day = insightDays(entries, now).find((d) => d.key === '2026-11-28')!;
  expect(day.feedGapMs).toBe(4 * 3_600_000); // (3h + 3h + 6h) / 3
  expect(day.bottleMl).toBe(270);
});

test('longest sleep and average wake window; a running sleep counts to now', () => {
  const entries = byStart([sleep(at(29, 1), at(29, 5)), sleep(at(29, 7), at(29, 8)), sleep(at(29, 11), null)]);
  const day = insightDays(entries, now).find((d) => d.key === '2026-11-29')!;
  expect(day.longestSleepMs).toBe(4 * 3_600_000);
  expect(day.wakeWindowMs).toBe(2.5 * 3_600_000); // 2h and 3h awake
});

test('a cluster is 3+ feeds each within an hour of the last one ending', () => {
  const entries = byStart([bottle(at(28, 17)), bottle(at(28, 17, 50)), bottle(at(28, 18, 40)), bottle(at(28, 22)), bottle(at(29, 2))]);
  expect(feedClusters(entries, now)).toEqual([{ startedAt: at(28, 17), feeds: 3 }]);
  expect(feedClusters(entries.slice(0, 2), now)).toEqual([]);
});

test('side balance adds each side, a running segment up to now', () => {
  const feed = entry({
    type: 'breastfeed',
    startedAt: at(29, 11),
    details: { segments: [{ side: 'left', startedAt: at(29, 11), endedAt: at(29, 11, 10) }, { side: 'right', startedAt: at(29, 11, 50), endedAt: null }] },
  });
  expect(sideBalance([feed], now)).toEqual({ leftMs: 10 * 60_000, rightMs: 10 * 60_000 });
});

test('pumping output averages per session within each part of the day', () => {
  const pump = (t: number, totalMl: number) => entry({ type: 'pump', startedAt: t, endedAt: t, details: { leftMl: null, rightMl: null, totalMl } });
  const periods = pumpByTimeOfDay([pump(at(28, 6), 100), pump(at(29, 9), 150), pump(at(28, 23), 80)]);
  expect(periods.map((p) => [p.label, p.sessions, p.averageMl])).toEqual([
    ['Night', 0, 0],
    ['Morning', 2, 125],
    ['Afternoon', 0, 0],
    ['Evening', 1, 80],
  ]);
});

test('growth velocity uses the newest measurement at least a week before the latest', () => {
  // Nov 25 has no weight; Nov 12 is too close to Nov 15; Nov 5 is newer than Nov 1.
  const entries = [growth(at(1, 9), 3900), growth(at(5, 9), 4100), growth(at(12, 9), 4300), growth(at(15, 9), 4400), growth(at(25, 9), null)];
  expect(growthVelocity(entries, 'weightG')).toEqual({ perWeek: 210, days: 10 });
  expect(growthVelocity(entries.slice(2, 4), 'weightG')).toBeNull();
  expect(growthVelocity([], 'weightG')).toBeNull();
});
