import { bottlePresets, clampAmount, lastContents, type Bottle, type BottleContents } from '@/features/logging/bottle';

const bottle = (amountMl: number, contents: BottleContents = 'formula') =>
  ({ type: 'bottle', details: { amountMl, contents, stashItemId: null } }) as Bottle;

test('presets are the last three different amounts, newest first', () => {
  expect(bottlePresets([bottle(100), bottle(100), bottle(80), bottle(150), bottle(60)])).toEqual([100, 80, 150]);
});

test('with few bottles logged, presets are topped up with common sizes', () => {
  expect(bottlePresets([])).toEqual([60, 90, 120]);
  expect(bottlePresets([bottle(90), bottle(75)])).toEqual([90, 75, 60]);
});

test('the sheet remembers the last contents, breast milk by default', () => {
  expect(lastContents([bottle(90, 'mixed'), bottle(90, 'formula')])).toBe('mixed');
  expect(lastContents([])).toBe('breast_milk');
});

test('amounts stay within 5 to 500 ml, in whole millilitres', () => {
  expect(clampAmount(0)).toBe(5);
  expect(clampAmount(900)).toBe(500);
  expect(clampAmount(92.4)).toBe(92);
});
