import type { Entry } from '@/db/types';
import { entryDetail, entryTitle } from '@/features/timeline/describe';
import type { Format } from '@/lib/units';

/** One log with the names the CSV shows instead of ids. */
export interface ExportRow {
  entry: Entry;
  child: string;
  loggedBy: string | null;
}

const HEADER = ['Child', 'Type', 'Started', 'Ended', 'Time zone', 'Duration (min)', 'Details', 'Note', 'Logged by'];

/**
 * A cell as Excel and Numbers read it: quoted when it holds a comma, quote or line break. Text that
 * starts like a formula gets a leading apostrophe, so a note such as "=HYPERLINK(...)" written by
 * another caregiver is shown, never run.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** "2026-11-30 14:05" in the zone the log was made in, a form spreadsheets read as a date and time. */
export function localTime(ms: number, timeZone: string): string {
  const parts = (zone: string | undefined) =>
    new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(ms)
      .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  let p;
  try {
    p = parts(timeZone);
  } catch {
    p = parts(undefined); // an unknown zone name: the phone's own zone beats losing the row
  }
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/** Every log as CSV: a byte-order mark so Excel reads accents as UTF-8, and CRLF line ends. */
export function toCsv(rows: ExportRow[], fmt: Format): string {
  const lines = rows.map(({ entry, child, loggedBy }) => {
    const timed = entry.endedAt !== null && entry.endedAt !== entry.startedAt;
    return [
      child,
      entryTitle(entry),
      localTime(entry.startedAt, entry.timeZone),
      entry.endedAt === null ? 'In progress' : timed ? localTime(entry.endedAt, entry.timeZone) : '',
      entry.timeZone,
      timed ? Math.round((entry.endedAt! - entry.startedAt) / 60_000) : null,
      entryDetail(entry, fmt),
      entry.note,
      loggedBy,
    ]
      .map(csvCell)
      .join(',');
  });
  return '﻿' + [HEADER.join(','), ...lines].join('\r\n') + '\r\n';
}
