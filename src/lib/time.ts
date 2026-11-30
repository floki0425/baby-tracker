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

/** How long ago a moment was, for status cards: "Just now", "45m ago", "2h 05m ago", "1d 3h ago". */
export function agoLabel(thenMs: number, nowMs: number): string {
  const mins = Math.max(0, Math.floor((nowMs - thenMs) / 60_000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${String(mins % 60).padStart(2, '0')}m ago`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h ago`;
}

/** A time of day in the phone's zone, "14:05" or "2:05 PM" as the parent chose in Settings. */
export const timeOfDay = (ms: number, hour12: boolean) =>
  new Date(ms).toLocaleTimeString([], hour12 ? { hour: 'numeric', minute: '2-digit', hour12 } : { hour: '2-digit', minute: '2-digit', hour12 });

/** A logged moment in the phone's zone: "14:05" today, otherwise with the date. */
export function momentLabel(ms: number, nowMs: number, hour12: boolean): string {
  const date = new Date(ms);
  const time = timeOfDay(ms, hour12);
  return toDateKey(date) === toDateKey(new Date(nowMs)) ? time : `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`;
}

/** Times over 7 days old ask first, to catch a wrong-day slip (UX plan, Time adjust). */
export const needsOldTimeConfirm = (at: number, now: number) => now - at > 7 * DAY_MS;

/**
 * The moment to store for a log chosen by calendar day (growth, vaccine, milestone): now if it is
 * today, midday otherwise. Editing keeps the original moment while the day is unchanged.
 */
export function momentForDay(key: string, now: number, keep: number | null = null): number {
  if (keep !== null && toDateKey(new Date(keep)) === key) return keep;
  return key === toDateKey(new Date(now)) ? now : fromDateKey(key).getTime();
}
