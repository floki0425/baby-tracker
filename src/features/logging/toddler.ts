import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, Eaten, Entry, EpochMs, MealKind, PottyResult } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';

// Meals, potty and routines (PRD section 5, R3). Open to every age: meals work for solids from
// about 6 months (decision D5). Worded as tools, never advice (D10).

// --- Meals -----------------------------------------------------------------------------------

export const MEAL_KINDS: { kind: MealKind; label: string }[] = [
  { kind: 'breakfast', label: 'Breakfast' },
  { kind: 'lunch', label: 'Lunch' },
  { kind: 'dinner', label: 'Dinner' },
  { kind: 'snack', label: 'Snack' },
];

export const EATEN: { eaten: Eaten; label: string }[] = [
  { eaten: 'none', label: 'None' },
  { eaten: 'some', label: 'Some' },
  { eaten: 'most', label: 'Most' },
  { eaten: 'all', label: 'All' },
];

const MAX_FOODS = 10;
const MAX_FOOD_LENGTH = 40;

/** The meal a time of day suggests; the parent can pick another. */
export function mealForTime(at: EpochMs): MealKind {
  const h = new Date(at).getHours();
  if (h >= 5 && h < 10) return 'breakfast';
  if (h >= 11 && h < 14) return 'lunch';
  if (h >= 17 && h < 20) return 'dinner';
  return 'snack';
}

/** "peas, Rice ,peas" as ["peas", "Rice"]: trimmed, no repeats (any case), at most 10. */
export function parseFoods(text: string): string[] {
  const seen = new Set<string>();
  const foods: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const food = raw.trim().slice(0, MAX_FOOD_LENGTH);
    if (!food || seen.has(food.toLowerCase())) continue;
    seen.add(food.toLowerCase());
    foods.push(food);
  }
  return foods.slice(0, MAX_FOODS);
}

/** The foods logged most often in `meals` (newest first), for one-tap chips; ties go to the most recent. */
export function favouriteFoods(meals: Entry[], limit = 8): string[] {
  const counts = new Map<string, { food: string; n: number; order: number }>();
  meals.forEach((e, order) => {
    if (e.type !== 'meal') return;
    for (const food of e.details.foods ?? []) {
      const key = food.toLowerCase();
      const c = counts.get(key);
      if (c) c.n++;
      else counts.set(key, { food, n: 1, order });
    }
  });
  return [...counts.values()]
    .sort((a, b) => b.n - a.n || a.order - b.order)
    .slice(0, limit)
    .map((c) => c.food);
}

export type MealDetails = Extract<Entry, { type: 'meal' }>['details'];

export async function logMeal(db: SQLiteDatabase, args: { child: Child; at: EpochMs; details: MealDetails; note: string }) {
  const { memberId } = await ensureHousehold(db);
  const entry: Entry = {
    ...entryBase({ child: args.child, memberId, startedAt: args.at, endedAt: args.at, note: args.note }),
    type: 'meal',
    details: args.details,
  };
  await saveEntry(db, entry, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}

// --- Potty -----------------------------------------------------------------------------------

export const POTTY_RESULTS: { result: PottyResult; label: string }[] = [
  { result: 'success', label: 'Success' },
  { result: 'accident', label: 'Accident' },
  { result: 'nothing', label: 'Nothing' },
];

export type PottyDetails = Extract<Entry, { type: 'potty' }>['details'];

/** Streak-free by design: each attempt is a fact on its own (PRD section 5). */
export async function logPotty(db: SQLiteDatabase, args: { child: Child; at: EpochMs; details: PottyDetails; note: string }) {
  const { memberId } = await ensureHousehold(db);
  const entry: Entry = {
    ...entryBase({ child: args.child, memberId, startedAt: args.at, endedAt: args.at, note: args.note }),
    type: 'potty',
    details: args.details,
  };
  await saveEntry(db, entry, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}

// --- Routine ---------------------------------------------------------------------------------

/** The PRD's example day; the parent edits it into their own. */
export const DEFAULT_ROUTINE = ['Wake up', 'Breakfast', 'Lunch', 'Nap', 'Dinner', 'Bath', 'Bedtime'];
const MAX_ITEMS = 15;
const MAX_ITEM_LENGTH = 40;

export const routineItems = (child: Child) => child.routine ?? DEFAULT_ROUTINE;

/** Items as edited: trimmed, no blanks or repeats, at most 15. */
export function cleanRoutine(items: string[]): string[] {
  const seen = new Set<string>();
  return items
    .map((i) => i.trim().slice(0, MAX_ITEM_LENGTH))
    .filter((i) => i && !seen.has(i.toLowerCase()) && seen.add(i.toLowerCase()))
    .slice(0, MAX_ITEMS);
}

/** Which items are ticked, from the day's routine entries: item to its entry (the first tick wins). */
export function ticked(dayEntries: Entry[]): Map<string, Entry> {
  const map = new Map<string, Entry>();
  for (const e of dayEntries) if (e.type === 'routine' && !map.has(e.details.item)) map.set(e.details.item, e);
  return map;
}

/** Ticks an item (a routine entry at that moment), or unticks it by deleting its entry. */
export async function toggleRoutineItem(db: SQLiteDatabase, child: Child, item: string, tick: Entry | undefined, at: EpochMs = Date.now()) {
  const { memberId } = await ensureHousehold(db);
  if (tick) return deleteEntry(db, tick.id, memberId);
  const entry: Entry = { ...entryBase({ child, memberId, startedAt: at, endedAt: at }), type: 'routine', details: { item } };
  await saveEntry(db, entry, memberId);
}
