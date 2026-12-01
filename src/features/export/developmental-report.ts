import type { Child, Entry, EpochMs } from '@/db/types';
import { day, escapeHtml, REPORT_CSS } from '@/features/export/doctor-summary';
import { INSIGHT_DAYS, insightDays } from '@/features/insights/insights';
import { summaryStart } from '@/features/summary/summary';
import { foodStats, newFoods, pottyWeeks, routineConsistency, routineDays } from '@/features/insights/toddler';
import { durationLabel } from '@/features/timeline/describe';
import { ageLabel, toDateKey } from '@/lib/time';
import type { Format } from '@/lib/units';

// The developmental report (PRD section 5, Toddler Plus): the last 30 days of milestones, growth,
// meals, potty, routine and sleep, to share with family or a doctor. Facts from the logs only (D10).

const dateKey = (ms: number) => toDateKey(new Date(ms));
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');

export function developmentalReportHtml({
  child,
  recent,
  records,
  routine,
  now,
  fmt,
}: {
  child: Child;
  recent: Entry[]; // the last 30 days, sorted by start, as Insights reads them
  records: Entry[]; // every milestone and growth entry, newest first
  routine: string[];
  now: EpochMs;
  fmt: Format;
}): string {
  const today = dateKey(now);
  const from = summaryStart(now, INSIGHT_DAYS); // the same first day as Insights and `recent`
  const row = (values: string[], tag = 'td') => `<tr>${values.map((v) => `<${tag}>${escapeHtml(v)}</${tag}>`).join('')}</tr>`;
  const table = (head: string[], rows: string[][]) => `<table>${row(head, 'th')}${rows.map((r) => row(r)).join('')}</table>`;
  const none = '<p class="muted">None logged.</p>';
  const section = (title: string, body: string) => `<h2>${escapeHtml(title)}</h2>${body}`;

  const milestones = records.filter((e) => e.type === 'milestone');
  const growth = records.filter((e) => e.type === 'growth').slice(0, 3);
  const foods = foodStats(recent);
  const tried = newFoods(recent);
  const weeks = pottyWeeks(recent, now);
  const potty = weeks.some((w) => w.success + w.accident + w.nothing > 0);
  const ticks = routineDays(recent, routine, now, INSIGHT_DAYS);
  const ticked = recent.some((e) => e.type === 'routine');
  const sleepDays = insightDays(recent, now).filter((d) => d.sleepMs > 0);

  const body = [
    section(
      'Milestones',
      milestones.length
        ? table(
            ['Date', 'Age', 'Milestone'],
            milestones.map((e) => [day(e.startedAt) + (e.startedAt >= from ? ' (new)' : ''), ageLabel(child.birthDate, dateKey(e.startedAt)), e.type === 'milestone' ? e.details.title : '']),
          )
        : none,
    ),
    section(
      'Latest growth',
      growth.length
        ? table(
            ['Date', 'Weight', 'Length', 'Head'],
            growth.map((e) =>
              e.type === 'growth'
                ? [
                    day(e.startedAt),
                    e.details.weightG === null ? '–' : fmt.weight(e.details.weightG),
                    e.details.lengthMm === null ? '–' : fmt.length(e.details.lengthMm),
                    e.details.headMm === null ? '–' : fmt.length(e.details.headMm),
                  ]
                : [],
            ),
          )
        : none,
    ),
    section(
      'Meals',
      foods.length
        ? `<p>${foods.length} different ${foods.length === 1 ? 'food' : 'foods'} offered.</p>` +
            table(
              ['Food', 'Offered', 'Ate most or all'],
              foods.slice(0, 15).map((f) => [f.food, String(f.offered), f.rated ? `${f.mostly} of ${f.rated}` : '–']),
            ) +
            (tried.length
              ? `<h3>New foods</h3>${table(
                  ['Date', 'Foods', 'Reaction'],
                  tried.map((m) => [day(m.startedAt), m.details.foods.join(', '), m.details.reaction ?? '–']),
                )}`
              : '')
        : none,
    ),
    potty
      ? section(
          'Potty',
          table(
            ['Week from', 'Success', 'Accident', 'Nothing', 'Success share'],
            weeks.map((w) => [w.label, String(w.success), String(w.accident), String(w.nothing), percent(w.success, w.success + w.accident + w.nothing)]),
          ),
        )
      : '',
    ticked ? section('Routine', `<p>${routineConsistency(ticks)}% of the daily routine ticked, from the first tick in these ${INSIGHT_DAYS} days.</p>`) : '',
    sleepDays.length
      ? section('Sleep', `<p>${durationLabel(sleepDays.reduce((s, d) => s + d.sleepMs, 0) / sleepDays.length)} a day on average, over ${sleepDays.length} days with sleep logged.</p>`)
      : '',
  ].join('\n');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>${REPORT_CSS} h3 { font-size: 12px; margin: 12px 0 4px; }</style></head><body>
<h1>${escapeHtml(child.name)}: developmental report</h1>
<p>Born ${escapeHtml(day(new Date(`${child.birthDate}T12:00:00`).getTime()))} · ${escapeHtml(ageLabel(child.birthDate, today, child.dueDate))}</p>
<p class="muted">${escapeHtml(`The last ${INSIGHT_DAYS} days, to ${day(now)}. Milestones and growth include earlier ones.`)}</p>
${body}
<footer>Made by BabyTrack on ${escapeHtml(day(now))} from the parents' own logs. It is a record, not medical advice or an assessment of development.</footer>
</body></html>`;
}

/** "Ava report 2026-12-01.pdf", safe as a file name. */
export const reportFileName = (childName: string, now: EpochMs) =>
  `${childName.replace(/[\\/:*?"<>|]/g, '').trim() || 'BabyTrack'} report ${toDateKey(new Date(now))}.pdf`;
