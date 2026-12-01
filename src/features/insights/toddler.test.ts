import type { Child, Entry } from '@/db/types';
import { developmentalReportHtml } from '@/features/export/developmental-report';
import { foodStats, newFoods, pottyByTimeOfDay, pottyWeeks, routineConsistency, routineDays } from '@/features/insights/toddler';
import { METRIC } from '@/lib/units';

const at = (d: number, h: number) => new Date(2026, 10, d, h).getTime(); // November 2026, local time
const now = at(28, 20);

let n = 0;
const entry = (startedAt: number, e: Pick<Entry, 'type' | 'details'>) =>
  ({ id: `e${n++}`, childId: 'c', startedAt, endedAt: startedAt, note: null, createdBy: 'm', ...e }) as Entry;
const meal = (d: number, foods: string[], eaten: 'none' | 'some' | 'most' | 'all' | null, newFood = false, reaction: string | null = null) =>
  entry(at(d, 12), { type: 'meal', details: { meal: 'lunch', foods, eaten, newFood, reaction } });
const potty = (d: number, h: number, result: 'success' | 'accident' | 'nothing') =>
  entry(at(d, h), { type: 'potty', details: { result, output: 'pee', prompted: null } });
const tick = (d: number, item: string) => entry(at(d, 9), { type: 'routine', details: { item } });

test('foods: offered counts match any case, acceptance only from rated meals', () => {
  const stats = foodStats([meal(20, ['Peas', 'rice'], 'all'), meal(21, ['peas'], 'some'), meal(22, ['PEAS'], null)]);
  expect(stats[0]).toEqual({ food: 'Peas', offered: 3, rated: 2, mostly: 1 });
  expect(stats[1]).toEqual({ food: 'rice', offered: 1, rated: 1, mostly: 1 });
});

test('new foods, newest first', () => {
  const list = newFoods([meal(20, ['egg'], 'some', true, 'rash'), meal(21, ['peas'], 'all'), meal(25, ['fish'], 'most', true)]);
  expect(list.map((m) => (m.type === 'meal' ? m.details.foods[0] : ''))).toEqual(['fish', 'egg']);
});

test('potty: 4 weeks ending today, and successes by time of day', () => {
  const logs = [potty(28, 8, 'success'), potty(27, 15, 'accident'), potty(22, 8, 'nothing'), potty(21, 8, 'success'), potty(0, 8, 'success')]; // day 0 is 31 Oct
  const weeks = pottyWeeks(logs, now);
  expect(weeks).toHaveLength(4);
  expect(weeks[3]).toMatchObject({ success: 1, accident: 1, nothing: 1 }); // 22 to 28 Nov
  expect(weeks[2]).toMatchObject({ success: 1, accident: 0, nothing: 0 }); // 15 to 21 Nov
  expect(weeks.reduce((s, w) => s + w.success, 0)).toBe(2); // 31 Oct is before the 4 weeks (1 to 28 Nov)
  const parts = pottyByTimeOfDay(logs);
  expect(parts.find((p) => p.label === 'Morning')).toMatchObject({ tries: 4, successes: 3 });
});

test('routine: only current items, each counted once a day', () => {
  const days = routineDays([tick(28, 'Bath'), tick(28, 'Bath'), tick(28, 'Old item'), tick(27, 'Nap'), tick(27, 'Bath')], ['Nap', 'Bath'], now);
  expect(days.map((d) => d.done)).toEqual([0, 0, 0, 0, 0, 2, 1]);
  expect(routineConsistency(days)).toBe(75); // 3 of 4: the 5 days before the first tick don't count
  expect(routineConsistency([])).toBe(0);
});

test('the developmental report escapes parent text and marks new milestones', () => {
  const child = { id: 'c', name: 'Ava <3', birthDate: '2025-10-01', dueDate: null } as Child;
  const html = developmentalReportHtml({
    child,
    recent: [meal(20, ['<b>egg</b>'], 'some', true, 'rash'), potty(28, 8, 'success')],
    records: [
      entry(at(25, 10), { type: 'milestone', details: { title: 'First steps', photoPath: null } }),
      entry(new Date(2026, 5, 1).getTime(), { type: 'milestone', details: { title: 'Sat up', photoPath: null } }),
    ],
    routine: ['Nap'],
    now,
    fmt: METRIC,
  });
  expect(html).toContain('Ava &lt;3: developmental report');
  expect(html).toContain('&lt;b&gt;egg&lt;/b&gt;');
  expect(html).not.toContain('<b>egg');
  expect(html).toMatch(/2026 \(new\)<\/td><td>13 months/); // First steps only; date format follows the locale
  expect(html).not.toMatch(/2026 \(new\)<\/td><td>8 months/);
  expect(html).toContain('Sat up');
  expect(html).toContain('Potty');
  expect(html).not.toContain('<h2>Routine'); // nothing ticked
});
