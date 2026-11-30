import type { Entry } from '@/db/types';
import { cleanRoutine, favouriteFoods, mealForTime, parseFoods, ticked } from '@/features/logging/toddler';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid-1' })); // native module, stubbed by jest-expo

const at = (h: number) => new Date(2026, 11, 1, h).getTime();
const meal = (foods: string[]) => ({ type: 'meal', details: { meal: 'lunch', foods, eaten: null, newFood: false, reaction: null } }) as unknown as Entry;
const tick = (id: string, item: string) => ({ id, type: 'routine', details: { item } }) as unknown as Entry;

test('the time of day suggests the meal', () => {
  expect([mealForTime(at(7)), mealForTime(at(12)), mealForTime(at(18)), mealForTime(at(15)), mealForTime(at(2))]).toEqual([
    'breakfast', 'lunch', 'dinner', 'snack', 'snack',
  ]);
});

test('typed foods are trimmed, split on commas and lines, without repeats', () => {
  expect(parseFoods(' peas, Rice ,peas\n\nbanana, ')).toEqual(['peas', 'Rice', 'banana']);
  expect(parseFoods('x'.repeat(50))).toEqual(['x'.repeat(40)]);
});

test('favourite foods: most logged first, ties to the most recent', () => {
  const meals = [meal(['banana', 'yoghurt']), meal(['Peas']), meal(['peas', 'rice']), meal(['banana'])];
  expect(favouriteFoods(meals)).toEqual(['banana', 'Peas', 'yoghurt', 'rice']);
  expect(favouriteFoods(meals, 2)).toEqual(['banana', 'Peas']);
});

test('a routine is cleaned of blanks and repeats', () => {
  expect(cleanRoutine([' Wake up ', '', 'Bath', 'bath', 'Bedtime'])).toEqual(['Wake up', 'Bath', 'Bedtime']);
});

test("a day's ticks, the first per item", () => {
  const map = ticked([tick('a', 'Bath'), tick('b', 'Bath'), tick('c', 'Nap')]);
  expect([...map.entries()].map(([item, e]) => [item, e.id])).toEqual([['Bath', 'a'], ['Nap', 'c']]);
});
