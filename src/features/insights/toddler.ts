import type { Entry, EpochMs } from '@/db/types';
import { PUMP_PERIODS } from '@/features/insights/insights';
import { lastDayKeys } from '@/features/summary/summary';
import { dayBounds } from '@/features/timeline/group';
import { fromDateKey } from '@/lib/time';

// Toddler Plus insights (PRD section 5, R3): meals, potty and routine, as facts about the child's
// own logs. No norms, targets or streaks (D10, and potty is streak-free by design).

type Meal = Extract<Entry, { type: 'meal' }>;
type Potty = Extract<Entry, { type: 'potty' }>;
const meals = (entries: Entry[]) => entries.filter((e): e is Meal => e.type === 'meal');
const potties = (entries: Entry[]) => entries.filter((e): e is Potty => e.type === 'potty');

export interface FoodStat {
  food: string; // as first written
  offered: number;
  rated: number; // meals with an amount eaten logged
  mostly: number; // of those, "most" or "all"
}

/** Every food offered, most offered first (ties: A to Z). Foods match whatever their case. */
export function foodStats(entries: Entry[]): FoodStat[] {
  const stats = new Map<string, FoodStat>();
  for (const m of meals(entries)) {
    for (const food of m.details.foods) {
      const s = stats.get(food.toLowerCase()) ?? { food, offered: 0, rated: 0, mostly: 0 };
      s.offered++;
      if (m.details.eaten) {
        s.rated++;
        if (m.details.eaten === 'most' || m.details.eaten === 'all') s.mostly++;
      }
      stats.set(food.toLowerCase(), s);
    }
  }
  return [...stats.values()].sort((a, b) => b.offered - a.offered || a.food.localeCompare(b.food));
}

/** Meals flagged as a new food, newest first. */
export const newFoods = (entries: Entry[]): Meal[] => meals(entries).sort((a, b) => b.startedAt - a.startedAt).filter((m) => m.details.newFood);

export interface PottyWeek {
  key: string; // the week's first day
  label: string; // "24 Nov"
  success: number;
  accident: number;
  nothing: number;
}

/** Potty results in 7-day weeks ending today, oldest first; `weeks` of them. */
export function pottyWeeks(entries: Entry[], now: EpochMs, weeks = 4): PottyWeek[] {
  const keys = lastDayKeys(now, weeks * 7);
  return Array.from({ length: weeks }, (_, w) => {
    const first = keys[w * 7];
    const [from] = dayBounds(first);
    const [, to] = dayBounds(keys[w * 7 + 6]);
    const week: PottyWeek = {
      key: first,
      label: fromDateKey(first).toLocaleDateString([], { day: 'numeric', month: 'short' }),
      success: 0,
      accident: 0,
      nothing: 0,
    };
    for (const p of potties(entries)) if (p.startedAt >= from && p.startedAt < to) week[p.details.result]++;
    return week;
  });
}

/** Potty successes in each part of the local day (the same parts as pumping). */
export const pottyByTimeOfDay = (entries: Entry[]) =>
  PUMP_PERIODS.map((p, i) => {
    const until = PUMP_PERIODS[i + 1]?.from ?? 24;
    const inPart = potties(entries).filter((e) => {
      const hour = new Date(e.startedAt).getHours();
      return hour >= p.from && hour < until;
    });
    return { key: p.label, label: p.label, tries: inPart.length, successes: inPart.filter((e) => e.details.result === 'success').length };
  });

export interface RoutineDay {
  key: string;
  label: string; // weekday, "Mon"
  done: number; // items of today's routine ticked that day
  total: number;
}

/** How much of the routine was ticked on each of the last `days` days, oldest first. */
export function routineDays(entries: Entry[], items: string[], now: EpochMs, days = 7): RoutineDay[] {
  const wanted = new Set(items);
  return lastDayKeys(now, days).map((key) => {
    const [from, to] = dayBounds(key);
    const ticked = new Set(entries.flatMap((e) => (e.type === 'routine' && e.startedAt >= from && e.startedAt < to && wanted.has(e.details.item) ? [e.details.item] : [])));
    return { key, label: fromDateKey(key).toLocaleDateString([], { weekday: 'short' }), done: ticked.size, total: items.length };
  });
}

/**
 * Share of the routine ticked, 0 to 100, from the first day anything was ticked: days before the
 * parent started using the routine are not misses.
 */
export function routineConsistency(days: RoutineDay[]): number {
  const used = days.slice(Math.max(0, days.findIndex((d) => d.done > 0)));
  const total = used.reduce((s, d) => s + d.total, 0);
  return total ? Math.round((used.reduce((s, d) => s + d.done, 0) / total) * 100) : 0;
}
