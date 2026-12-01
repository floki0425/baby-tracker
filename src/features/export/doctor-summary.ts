import type { Child, Entry, EpochMs } from '@/db/types';
import { weekSummary } from '@/features/summary/summary';
import { durationLabel, entryTitle } from '@/features/timeline/describe';
import { dayBounds } from '@/features/timeline/group';
import { ageLabel, toDateKey } from '@/lib/time';
import type { Format } from '@/lib/units';

// The PDF summary for a doctor's visit (PRD J4, R2): the 7-day summary as a table, the latest
// growth, the vaccines logged and the week's notes. Facts from the parents' logs only (D10).

/** Parent-typed text goes into HTML, so it is always escaped. */
export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Shared by every PDF report. */
export const REPORT_CSS = `
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #222; font-size: 12px; margin: 32px; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 20px 0 6px; }
  p { margin: 0 0 4px; } .muted { color: #666; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border-bottom: 1px solid #ddd; padding: 4px 6px; text-align: left; }
  tr.total td { font-weight: bold; border-top: 2px solid #999; }
  footer { margin-top: 24px; font-size: 10px; color: #666; }
  h2, h3 { break-after: avoid; page-break-after: avoid; } /* keep a heading with what follows it */
  tr, p { break-inside: avoid; page-break-inside: avoid; }
`;

export const day = (ms: number) => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const GROWTH_ROWS = 3;

export function doctorSummaryHtml({
  child,
  week,
  growth,
  vaccinations,
  now,
  fmt,
}: {
  child: Child;
  week: Entry[]; // entries since the summary's first day, as the 7-day summary reads them
  growth: Entry[]; // newest first
  vaccinations: Entry[]; // newest first
  now: EpochMs;
  fmt: Format;
}): string {
  const days = weekSummary(week, now);
  const pumped = days.some((d) => d.pumps > 0);
  const sum = (pick: (d: (typeof days)[number]) => number) => days.reduce((s, d) => s + pick(d), 0);
  const avg = (pick: (d: (typeof days)[number]) => number) => sum(pick) / days.length;
  const name = escapeHtml(child.name);
  const today = toDateKey(new Date(now));

  const head = ['Day', 'Feeds', 'Bottle milk', 'Wet', 'Dirty', 'Sleep', ...(pumped ? ['Pumped'] : [])];
  const cells = (d: (typeof days)[number], label: string) => [
    label,
    String(d.feeds),
    d.bottleMl ? fmt.volume(d.bottleMl) : '–',
    String(d.wet),
    String(d.dirty),
    d.sleepMs ? durationLabel(d.sleepMs) : '–',
    ...(pumped ? [d.pumpMl ? fmt.volume(d.pumpMl) : '–'] : []),
  ];
  const row = (values: string[], tag = 'td') => `<tr>${values.map((v) => `<${tag}>${escapeHtml(v)}</${tag}>`).join('')}</tr>`;
  const average = {
    feeds: Math.round(avg((d) => d.feeds) * 10) / 10,
    bottleMl: Math.round(avg((d) => d.bottleMl)),
    wet: Math.round(avg((d) => d.wet) * 10) / 10,
    dirty: Math.round(avg((d) => d.dirty) * 10) / 10,
    sleepMs: avg((d) => d.sleepMs),
    pumpMl: Math.round(avg((d) => d.pumpMl)),
  };

  const growthRows = growth
    .filter((e) => e.type === 'growth')
    .slice(0, GROWTH_ROWS)
    .map((e) =>
      e.type === 'growth'
        ? row([
            day(e.startedAt),
            e.details.weightG === null ? '–' : fmt.weight(e.details.weightG),
            e.details.lengthMm === null ? '–' : fmt.length(e.details.lengthMm),
            e.details.headMm === null ? '–' : fmt.length(e.details.headMm),
            e.details.source === 'clinic' ? 'Clinic' : 'Home',
          ])
        : '',
    );
  const vaccineRows = vaccinations.map((e) =>
    e.type === 'vaccination'
      ? row([day(e.startedAt), e.details.name, e.details.dose === null ? '–' : `Dose ${e.details.dose}`, e.details.provider ?? '–'])
      : '',
  );
  const notes = week
    .filter((e) => e.note && e.startedAt >= dayBounds(days[0].key)[0])
    .map((e) => `<li><b>${escapeHtml(`${day(e.startedAt)} ${fmt.time(e.startedAt)} · ${entryTitle(e)}`)}</b>: ${escapeHtml(e.note!)}</li>`);

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>${REPORT_CSS}</style></head><body>
<h1>${name}: 7-day summary</h1>
<p>Born ${escapeHtml(day(new Date(`${child.birthDate}T12:00:00`).getTime()))} · ${escapeHtml(ageLabel(child.birthDate, today, child.dueDate))}</p>
<p class="muted">${escapeHtml(`${day(new Date(`${days[0].key}T12:00:00`).getTime())} to ${day(now)}. Today is so far. Feeds are breast and bottle.`)}</p>

<h2>Per day</h2>
<table>${row(head, 'th')}${days.map((d) => row(cells(d, d.label))).join('')}
<tr class="total">${cells({ ...days[0], ...average }, 'Average a day').map((v) => `<td>${escapeHtml(v)}</td>`).join('')}</tr></table>

<h2>Latest growth</h2>
${growthRows.length ? `<table>${row(['Date', 'Weight', 'Length', 'Head', 'Measured at'], 'th')}${growthRows.join('')}</table>` : '<p class="muted">None logged.</p>'}

<h2>Vaccinations logged</h2>
${vaccineRows.length ? `<table>${row(['Date', 'Vaccine', 'Dose', 'Given by'], 'th')}${vaccineRows.join('')}</table>` : '<p class="muted">None logged.</p>'}

${notes.length ? `<h2>Notes this week</h2><ul>${notes.join('')}</ul>` : ''}

<footer>Made by BabyTrack on ${escapeHtml(day(now))} from the parents' own logs. It is a record, not medical advice.</footer>
</body></html>`;
}

/** "Ava summary 2026-12-01.pdf", safe as a file name. */
export const summaryFileName = (childName: string, now: EpochMs) =>
  `${childName.replace(/[\\/:*?"<>|]/g, '').trim() || 'BabyTrack'} summary ${toDateKey(new Date(now))}.pdf`;
