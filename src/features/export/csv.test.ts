import type { Entry } from '@/db/types';
import { csvCell, localTime, toCsv } from '@/features/export/csv';
import { makeFormat, METRIC } from '@/lib/units';

const base = { householdId: 'h', childId: 'c', note: null, createdBy: 'm', updatedAt: 0, updatedBy: 'm', deletedAt: null };
const at = Date.UTC(2026, 10, 30, 14, 5); // 30 Nov 2026 14:05 UTC

test('cells are quoted for commas, quotes and line breaks, and formulas are defused', () => {
  expect(csvCell('Ava')).toBe('Ava');
  expect(csvCell('wet, a lot')).toBe('"wet, a lot"');
  expect(csvCell('said "hi"\nthen slept')).toBe('"said ""hi""\nthen slept"');
  expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  expect(csvCell('-5')).toBe("'-5");
  expect(csvCell(12)).toBe('12');
  expect(csvCell(null)).toBe('');
});

test('times are local to the zone the log was made in', () => {
  expect(localTime(at, 'UTC')).toBe('2026-11-30 14:05');
  expect(localTime(at, 'America/New_York')).toBe('2026-11-30 09:05');
  expect(localTime(Date.UTC(2026, 10, 30, 23, 30), 'Europe/Berlin')).toBe('2026-12-01 00:30');
  expect(localTime(at, 'Not/AZone')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test('every log becomes one row, with units and who logged it (AC-15)', () => {
  const entries: Entry[] = [
    { ...base, id: '1', type: 'bottle', startedAt: at, endedAt: at, timeZone: 'UTC', details: { contents: 'formula', amountMl: 90, stashItemId: null } },
    { ...base, id: '2', type: 'sleep', startedAt: at, endedAt: at + 95 * 60_000, timeZone: 'UTC', note: 'Café nap, finally', details: { label: 'nap' } },
    { ...base, id: '3', type: 'sleep', startedAt: at, endedAt: null, timeZone: 'UTC', details: { label: 'night' } },
  ];
  const csv = toCsv(
    entries.map((entry) => ({ entry, child: 'Zoë', loggedBy: entry.id === '1' ? 'Maya' : null })),
    METRIC,
  );
  expect(csv.startsWith('﻿Child,Type,Started,Ended,Time zone,Duration (min),Details,Note,Logged by\r\n')).toBe(true);
  expect(csv.split('\r\n')).toEqual([
    '﻿Child,Type,Started,Ended,Time zone,Duration (min),Details,Note,Logged by',
    'Zoë,Bottle,2026-11-30 14:05,,UTC,,90 mL,,Maya',
    'Zoë,Sleep,2026-11-30 14:05,2026-11-30 15:40,UTC,95,1h 35m,"Café nap, finally",',
    'Zoë,Sleep,2026-11-30 14:05,In progress,UTC,,Asleep,,',
    '',
  ]);
  expect(toCsv(entries.slice(0, 1).map((entry) => ({ entry, child: 'Zoë', loggedBy: null })), makeFormat({ ...METRIC.units, volume: 'oz' }))).toContain('3.0 oz');
});
