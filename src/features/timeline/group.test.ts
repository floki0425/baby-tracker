import type { Entry } from '@/db/types';
import { entryDetail } from '@/features/timeline/describe';
import { groupByDay } from '@/features/timeline/group';
import { METRIC } from '@/lib/units';

const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime(); // November 2026, local time
const now = at(29, 9);

let n = 0;
function entry(fields: Partial<Entry> & Pick<Entry, 'type' | 'details'>): Entry {
  return {
    id: `e${n++}`, householdId: 'h', childId: 'c', startedAt: now, endedAt: null, timeZone: 'UTC',
    note: null, createdBy: 'm', updatedAt: 0, updatedBy: 'm', deletedAt: null, ...fields,
  } as Entry;
}

const wet = (t: number) => entry({ type: 'diaper', startedAt: t, endedAt: t, details: { kind: 'wet', colour: null, consistency: null } });

test('entries group by local day, newest first, with Today and Yesterday named', () => {
  const sections = groupByDay([wet(at(29, 8)), wet(at(28, 23)), wet(at(24, 10))], now);
  expect(sections.map((s) => [s.key, s.title.split(' · ')[0].replace(/^(?!Today|Yesterday).*/, 'date'), s.data.length])).toEqual([
    ['2026-11-29', 'Today', 1],
    ['2026-11-28', 'Yesterday', 1],
    ['2026-11-24', 'date', 1],
  ]);
});

test('Today is shown even with nothing logged', () => {
  expect(groupByDay([wet(at(27, 8))], now).map((s) => s.title)[0]).toMatch(/^Today · /);
});

test('an overnight sleep shows once but its time splits across both days (AC-7)', () => {
  const sleep = entry({ type: 'sleep', startedAt: at(27, 21), endedAt: at(28, 6), details: { label: 'night' } });
  const sections = groupByDay([wet(at(28, 7)), sleep], now);
  const day = (key: string) => sections.find((s) => s.key === key)!;
  expect(day('2026-11-28')).toMatchObject({ totals: '1 diaper · 6h 00m sleep (since midnight)', data: [expect.objectContaining({ type: 'diaper' })] });
  expect(day('2026-11-27')).toMatchObject({ totals: '3h 00m sleep (to midnight)', data: [sleep] });
});

test('a running sleep from last night sits under Today, where it is happening', () => {
  const asleep = entry({ type: 'sleep', startedAt: at(28, 21), endedAt: null, details: { label: 'night' } });
  const sections = groupByDay([asleep], now);
  expect(sections.find((s) => s.key === '2026-11-29')!.data).toEqual([asleep]);
  expect(sections.find((s) => s.key === '2026-11-28')).toBeUndefined();
  expect(sections[0].totals).toBe('9h 00m sleep (since midnight)');
});

test('day totals count only what was loaded, so a filter changes them too', () => {
  const sections = groupByDay([wet(at(29, 8)), wet(at(29, 7))], now);
  expect(sections[0].totals).toBe('2 diapers');
});

test('row details show the fact parents scan for', () => {
  expect(entryDetail(wet(now), METRIC)).toBe('Wet');
  const feed = entry({
    type: 'breastfeed',
    details: { segments: [
      { side: 'left', startedAt: 0, endedAt: 12 * 60_000 },
      { side: 'right', startedAt: 0, endedAt: 9 * 60_000 },
    ] },
  });
  expect(entryDetail(feed, METRIC)).toBe('L 12m · R 9m');
});
