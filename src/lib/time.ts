// Calendar dates are 'YYYY-MM-DD' strings: a birthday is a day, not a moment, so no time zone applies.

const DAY_MS = 86_400_000;

/** The phone's local calendar day for a moment, as 'YYYY-MM-DD'. */
export function toDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Midday local time on that day, for date pickers (midday can't slip a day across DST). */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

function parts(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d, utc: Date.UTC(y, m - 1, d) };
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const join = (big: string, small: number, unit: string) => (small ? `${big} ${plural(small, unit)}` : big);

/** Age between two calendar days, worded as in the UX plan ("9 days", "5 weeks 2 days", "7 months 1 week"). */
function ageBetween(fromKey: string, toKey: string): string {
  const from = parts(fromKey);
  const to = parts(toKey);
  const days = Math.round((to.utc - from.utc) / DAY_MS);
  const months = monthsOld(fromKey, toKey);

  if (days === 0) return 'Born today';
  if (days < 14) return plural(days, 'day');
  if (months < 3) return join(plural(Math.floor(days / 7), 'week'), days % 7, 'day');
  if (months < 24) {
    // Date.UTC rolls overflowing days forward, e.g. 31 Jan + 1 month lands on 3 Mar.
    const monthDay = Date.UTC(from.y, from.m - 1 + months, from.d);
    return join(plural(months, 'month'), Math.floor((to.utc - monthDay) / DAY_MS / 7), 'week');
  }
  return join(plural(Math.floor(months / 12), 'year'), months % 12, 'month');
}

/** The child's age today, with corrected age for babies born before their due date. */
export function ageLabel(birthDate: string, today: string, dueDate: string | null = null): string {
  const age = ageBetween(birthDate, today);
  // Before the due date a corrected age would be negative, so only the real age shows.
  if (!dueDate || dueDate <= birthDate || today < dueDate) return age;
  return `${age} (corrected ${ageBetween(dueDate, today).replace('Born today', '0 days')})`;
}

/** Whole months from birth to today, for the 0 to 3 years range check. */
export function monthsOld(birthDate: string, today: string): number {
  const from = parts(birthDate);
  const to = parts(today);
  return (to.y - from.y) * 12 + (to.m - from.m) - (to.d < from.d ? 1 : 0);
}
