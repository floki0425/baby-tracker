import type { Entry } from '@/db/types';
import { groupByDay } from '@/features/timeline/group';
import { lastDayKeys, summaryStart, weekSummary } from '@/features/summary/summary';

const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime(); // November 2026, local time
const now = at(29, 9);

let n = 0;
function entry(fields: Partial<Entry> & Pick<Entry, 'type' | 'details'>): Entry {
  return {
    id: `e${n++}`, householdId: 'h', childId: 'c', startedAt: now, endedAt: null, timeZone: 'UTC',
    note: null, createdBy: 'm', updatedAt: 0, updatedBy: 'm', deletedAt: null, ...fields,
  } as Entry;
}
const diaper = (t: number, kind: 'wet' | 'dirty' | 'both' | 'dry') =>
  entry({ type: 'diaper', startedAt: t, endedAt: t, details: { kind, colour: null, consistency: null } });
const bottle = (t: number, amountMl: number) =>
  entry({ type: 'bottle', startedAt: t, endedAt: t, details: { contents: 'formula', amountMl, stashItemId: null } });

test('seven local days, oldest first, ending today', () => {
  expect(lastDayKeys(now)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
  expect(summaryStart(now)).toBe(new Date(2026, 10, 23).getTime());
});

test('counts feeds, bottle millilitres, wet and dirty diapers per day ("both" is wet and dirty)', () => {
  const entries = [
    bottle(at(29, 6), 90),
    bottle(at(29, 8), 120),
    entry({ type: 'breastfeed', startedAt: at(29, 3), endedAt: at(29, 3, 20), details: { segments: [] } } as never),
    diaper(at(29, 7), 'wet'),
    diaper(at(29, 8), 'both'),
    diaper(at(29, 8, 30), 'dry'),
    diaper(at(25, 8), 'dirty'),
    diaper(at(20, 8), 'wet'), // older than the 7 days
  ];
  const days = weekSummary(entries, now);
  expect(days).toHaveLength(7);
  expect(days[6]).toMatchObject({ label: 'Today', feeds: 3, bottleMl: 210, diapers: 3, wet: 2, dirty: 1 });
  expect(days[2]).toMatchObject({ key: '2026-11-25', diapers: 1, wet: 0, dirty: 1 });
  expect(days.reduce((s, d) => s + d.diapers, 0)).toBe(4);
});

test('an overnight sleep splits across both days, and a running one counts up to now', () => {
  const night = entry({ type: 'sleep', startedAt: at(27, 21), endedAt: at(28, 6), details: { label: 'night' } });
  const nap = entry({ type: 'sleep', startedAt: at(29, 8), endedAt: null, details: { label: 'nap' } });
  const days = weekSummary([night, nap], now);
  const hours = (key: string) => days.find((d) => d.key === key)!.sleepMs / 3_600_000;
  expect([hours('2026-11-27'), hours('2026-11-28'), hours('2026-11-29')]).toEqual([3, 6, 1]);
});

test("each day matches the Timeline header's totals (TL-1)", () => {
  const entries = [diaper(at(28, 7), 'wet'), bottle(at(28, 9), 60), diaper(at(29, 7), 'dirty')];
  const header = groupByDay(entries, now).find((s) => s.key === '2026-11-28')!.totals;
  const day = weekSummary(entries, now)[5];
  expect(header).toBe(`${day.feeds} feed · ${day.diapers} diaper`);
});
