import { ageLabel, agoLabel, fromDateKey, momentForDay, monthsOld, toDateKey } from '@/lib/time';

test.each([
  ['2026-11-29', 'Born today'],
  ['2026-11-28', '1 day'],
  ['2026-11-20', '9 days'],
  ['2026-11-15', '2 weeks'],
  ['2026-10-23', '5 weeks 2 days'],
  ['2026-08-29', '3 months'],
  ['2026-04-22', '7 months 1 week'],
  ['2024-11-29', '2 years'],
  ['2024-07-10', '2 years 4 months'],
])('born %s is "%s" on 2026-11-29', (birth, label) => {
  expect(ageLabel(birth, '2026-11-29')).toBe(label);
});

test('a month boundary counts only once the day of the month is reached', () => {
  expect(ageLabel('2026-01-31', '2026-05-30')).toBe('3 months 4 weeks');
  expect(monthsOld('2026-01-31', '2026-05-30')).toBe(3);
});

test('a baby born early shows corrected age once the due date has passed', () => {
  expect(ageLabel('2026-10-23', '2026-11-29', '2026-11-15')).toBe('5 weeks 2 days (corrected 2 weeks)');
});

test('corrected age is hidden before the due date and when the due date is not later than birth', () => {
  expect(ageLabel('2026-11-20', '2026-11-29', '2026-12-10')).toBe('9 days');
  expect(ageLabel('2026-11-20', '2026-11-29', '2026-11-10')).toBe('9 days');
});

test('date keys round-trip through a picker date', () => {
  expect(toDateKey(fromDateKey('2026-03-29'))).toBe('2026-03-29');
});

test.each([
  [0, 'Just now'],
  [59_000, 'Just now'],
  [45 * 60_000, '45m ago'],
  [65 * 60_000, '1h 05m ago'],
  [160 * 60_000, '2h 40m ago'],
  [27 * 3_600_000, '1d 3h ago'],
  [-5 * 60_000, 'Just now'], // a clock set back never shows a negative age
])('%i ms before now reads "%s"', (ago, label) => {
  const now = Date.UTC(2026, 10, 29, 12);
  expect(agoLabel(now - ago, now)).toBe(label);
});

test('a day-picked log is stored now if today, at midday otherwise, and keeps its time when the day is unchanged', () => {
  const now = new Date(2026, 10, 29, 9, 30).getTime();
  const kept = new Date(2026, 10, 20, 15, 0).getTime();
  expect(momentForDay('2026-11-29', now)).toBe(now);
  expect(momentForDay('2026-11-25', now)).toBe(new Date(2026, 10, 25, 12).getTime());
  expect(momentForDay('2026-11-20', now, kept)).toBe(kept);
  expect(momentForDay('2026-11-21', now, kept)).toBe(new Date(2026, 10, 21, 12).getTime());
});
