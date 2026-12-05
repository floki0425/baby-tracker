import type { Tracker } from '@/components/ui/tracker-badge';
import type { Child, EpochMs } from '@/db/types';
import { monthsOld } from '@/lib/time';

// Today's adaptive layout (UX step 3 and step 5, PRD J6): age reorders and picks the buttons, but nothing
// becomes unreachable (everything stays in More, Trackers and Settings), and a parent's own choice always wins.
// Decided 2026-12-06: under 6 months, Meal and Potty leave Today's buttons for newborn logs.

export type QuickLog = 'feed' | 'diaper' | 'sleep' | 'pump' | 'growth' | 'milestone' | 'vaccination' | 'meal' | 'potty' | 'routine';

export const QUICK_LOGS: Record<QuickLog, { label: string; tracker: Tracker; href: string }> = {
  feed: { label: 'Feed', tracker: 'feed', href: '/log/feed' },
  diaper: { label: 'Diaper', tracker: 'diaper', href: '/log/diaper' },
  sleep: { label: 'Sleep', tracker: 'sleep', href: '/log/sleep' },
  pump: { label: 'Pump', tracker: 'pump', href: '/log/pump' },
  growth: { label: 'Growth', tracker: 'growth', href: '/log/growth' },
  milestone: { label: 'Milestone', tracker: 'milestone', href: '/log/milestone' },
  vaccination: { label: 'Vaccine', tracker: 'health', href: '/log/vaccination' },
  meal: { label: 'Meal', tracker: 'meal', href: '/log/meal' },
  potty: { label: 'Potty', tracker: 'potty', href: '/log/potty' },
  routine: { label: 'Routine', tracker: 'routine', href: '/routine' },
};
export const ALL_QUICK_LOGS = Object.keys(QUICK_LOGS) as QuickLog[];
// Two rows of four (reference board): seven buttons and a fixed More, so each keeps its place for muscle memory.
export const MAX_BUTTONS = 7;

/** Per child and per device (like other preferences). Absent fields mean "not decided yet". */
export interface ChildLayout {
  toddler?: boolean; // the parent accepted (or chose in Settings) the toddler layout
  meal?: boolean; // the 6-month answer: add Meal to Today (P7)
  buttons?: QuickLog[]; // the parent's own buttons, in order; wins over every default
  snoozes?: number; // "Not now" on the toddler card, so far
  snoozedUntil?: EpochMs;
  dismissed?: boolean; // "Don't show again"
}

const DAY = 86_400_000;
export const SNOOZE_MS = 14 * DAY; // P6
export const MAX_SNOOZES = 3; // shown once, then at most 2 more times

/** The first row by age (UX step 3 table), before any choice of the parent's own. */
function firstRow(child: Pick<Child, 'birthDate' | 'feedingType'>, layout: ChildLayout, today: string): QuickLog[] {
  if (layout.toddler) return ['meal', 'diaper', 'sleep', 'potty'];
  if (layout.meal && monthsOld(child.birthDate, today) >= 6) return ['feed', 'diaper', 'sleep', 'meal'];
  return child.feedingType === 'bottle' ? ['feed', 'diaper', 'sleep', 'growth'] : ['feed', 'diaper', 'sleep', 'pump'];
}

/** The age-based buttons: the first row, then the second row filled in this order (from 6 months, the board's Meal, Potty, Growth). */
export function defaultButtons(child: Pick<Child, 'birthDate' | 'feedingType'>, layout: ChildLayout, today: string): QuickLog[] {
  const first = firstRow(child, layout, today);
  const fill: QuickLog[] = layout.toddler
    ? ['routine', 'growth', 'feed', 'pump']
    : monthsOld(child.birthDate, today) < 6
      ? ['pump', 'growth', 'milestone', 'vaccination']
      : ['pump', 'meal', 'potty', 'growth', 'routine'];
  return [...first, ...fill.filter((l) => !first.includes(l))].slice(0, MAX_BUTTONS);
}

export const quickLogs = (child: Pick<Child, 'birthDate' | 'feedingType'>, layout: ChildLayout, today: string) =>
  layout.buttons?.length ? layout.buttons : defaultButtons(child, layout, today);

/** The 12-month card (P5, P6): actual age, not toddler yet, not dismissed, not snoozed. */
export function transitionDue(child: Pick<Child, 'birthDate'>, layout: ChildLayout, today: string, now: EpochMs): boolean {
  if (layout.toddler || layout.dismissed || (layout.snoozes ?? 0) >= MAX_SNOOZES) return false;
  if ((layout.snoozedUntil ?? 0) > now) return false;
  return monthsOld(child.birthDate, today) >= 12;
}

/** "Not now": hidden for 14 days; the third time it stops appearing (it stays in Settings). */
export const snooze = (layout: ChildLayout, now: EpochMs): ChildLayout => ({
  ...layout,
  snoozes: (layout.snoozes ?? 0) + 1,
  snoozedUntil: now + SNOOZE_MS,
});

/** The 6-month card (P7): asked once, between 6 and 12 months. */
export const mealCardDue = (child: Pick<Child, 'birthDate'>, layout: ChildLayout, today: string) => {
  const months = monthsOld(child.birthDate, today);
  // Own buttons win over defaults, so the question would change nothing for them.
  return layout.meal === undefined && !layout.toddler && !layout.buttons?.length && months >= 6 && months < 12;
};

/** Toggles a button on or off, keeping the order and at most MAX_BUTTONS; never empties the grid. */
export function toggleButton(current: QuickLog[], log: QuickLog): QuickLog[] {
  if (current.includes(log)) return current.length > 1 ? current.filter((l) => l !== log) : current;
  return current.length < MAX_BUTTONS ? [...current, log] : current;
}

/** Moves a button one place earlier (-1) or later (+1). */
export function moveButton(current: QuickLog[], log: QuickLog, by: -1 | 1): QuickLog[] {
  const i = current.indexOf(log);
  const j = i + by;
  if (i < 0 || j < 0 || j >= current.length) return current;
  const next = [...current];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
