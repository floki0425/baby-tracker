import type { Child } from '@/db/types';
import { childNames, logTargets, pickSelected } from '@/features/children/selection';

const child = (id: string, name: string) => ({ id, name }) as Child;
const ava = child('a', 'Ava');
const ben = child('b', 'Ben');

test('the chosen child is selected; a missing choice falls back to the first child', () => {
  expect(pickSelected([ava, ben], 'b')).toBe(ben);
  expect(pickSelected([ava, ben], null)).toBe(ava);
  expect(pickSelected([ava, ben], 'gone')).toBe(ava);
  expect(pickSelected([], 'b')).toBeUndefined();
});

test('a log is for the selected child until the parent picks another child or Both', () => {
  expect(logTargets([ava, ben], ben, null)).toEqual([ben]);
  expect(logTargets([ava, ben], ben, 'a')).toEqual([ava]);
  expect(logTargets([ava, ben], ben, 'both')).toEqual([ava, ben]);
  expect(logTargets([ava], ava, 'both')).toEqual([ava]); // Both needs two children
  expect(childNames([ava, ben])).toBe('Ava and Ben');
});
