import { gToLbOz, inToMm, lbOzToG, lengthLabel, mmToIn, ozToMl, volumeLabel, weightLabel } from '@/lib/units';

test('90 ml shows as 3.0 oz (architecture test plan)', () => {
  expect(volumeLabel(90, 'oz')).toBe('3.0 oz');
  expect(volumeLabel(90, 'ml')).toBe('90 mL');
  expect(ozToMl(4)).toBe(118);
});

test('weight shows in kg, or whole pounds and ounces', () => {
  expect(weightLabel(3450, 'kg')).toBe('3.45 kg');
  expect(weightLabel(3450, 'lb')).toBe('7 lb 10 oz');
  expect(weightLabel(3629, 'lb')).toBe('8 lb 0 oz'); // 127.99 oz rounds up to a whole pound, not "7 lb 16 oz"
});

test('pounds and ounces round-trip through grams', () => {
  expect(lbOzToG(7, 10)).toBe(3459);
  expect(gToLbOz(3459)).toEqual({ lb: 7, oz: 10 });
});

test('length shows in cm or inches and round-trips', () => {
  expect(lengthLabel(525, 'cm')).toBe('52.5 cm');
  expect(lengthLabel(525, 'in')).toBe('20.7 in');
  expect(inToMm(20.5)).toBe(521);
  expect(mmToIn(521)).toBe(20.5);
});
