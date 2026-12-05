import type { Child, Entry } from '@/db/types';
import { doctorSummaryHtml, escapeHtml, summaryFileName } from '@/features/export/doctor-summary';
import { METRIC } from '@/lib/units';

const at = (d: number, h: number) => new Date(2026, 10, d, h).getTime(); // November 2026, local time
const now = at(29, 12);
const child = { id: 'c', name: 'Ava <3', birthDate: '2026-11-01', dueDate: null } as Child;

let n = 0;
const entry = (fields: Partial<Entry> & Pick<Entry, 'type' | 'details'>) =>
  ({ id: `e${n++}`, childId: 'c', startedAt: now, endedAt: now, note: null, createdBy: 'm', ...fields }) as Entry;

test('parent-typed text is escaped', () => {
  expect(escapeHtml(`<script>"x" & 'y'</script>`)).toBe('&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;');
});

test('the summary has the week per day with an average, growth, vaccines and notes', () => {
  const html = doctorSummaryHtml({
    child,
    week: [
      entry({ type: 'bottle', startedAt: at(29, 8), endedAt: at(29, 8), note: 'Spat up <a lot>', details: { contents: 'formula', amountMl: 140, stashItemId: null } }),
      entry({ type: 'diaper', startedAt: at(28, 8), endedAt: at(28, 8), details: { kind: 'both', colour: null, consistency: null } }),
    ],
    growth: [entry({ type: 'growth', startedAt: at(20, 10), details: { weightG: 4200, lengthMm: 540, headMm: null, source: 'clinic' } })],
    vaccinations: [],
    now,
    fmt: METRIC,
  });
  expect(html).toContain('Ava &lt;3: 7-day summary');
  expect(html).toContain('<td>Today</td><td>1</td><td>140 mL</td>');
  expect(html).toContain('<td>Average a day</td><td>0.1</td><td>20 mL</td><td>0.1</td><td>0.1</td>');
  expect(html).toContain('<td>4.20 kg</td><td>54 cm</td><td>–</td><td>Clinic</td>');
  expect(html).toContain('Vaccinations logged</h2>\n<p class="muted">None logged.</p>');
  expect(html).toContain('Spat up &lt;a lot&gt;');
  expect(html).not.toContain('Pumped');
});

test('file names drop characters iOS or a mail client would refuse', () => {
  expect(summaryFileName('Ava/Bea', now)).toBe('AvaBea summary 2026-11-29.pdf');
});
