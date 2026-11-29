import { ageLabel, fromDateKey, monthsOld, toDateKey } from '@/lib/time';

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
