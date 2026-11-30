import { growthFromInputs, growthInput, growthLabel, parseDose, parseNumber, vaccineSuggestions } from '@/features/records/records';

test('numbers accept comma decimals; blank is null; junk is NaN', () => {
  expect(parseNumber('3,45')).toBe(3.45);
  expect(parseNumber(' 52 ')).toBe(52);
  expect(parseNumber('')).toBeNull();
  expect(parseNumber('3.4.5')).toBeNaN();
  expect(parseNumber('-2')).toBeNaN();
});

test('growth stores grams and millimetres, needs one measurement and checks ranges', () => {
  expect(growthFromInputs({ weightG: '3,45', lengthMm: '52.5', headMm: '' })).toEqual({ values: { weightG: 3450, lengthMm: 525, headMm: null } });
  expect(growthFromInputs({ weightG: '', lengthMm: '', headMm: '' })).toEqual({ error: 'Enter at least one measurement.' });
  expect(growthFromInputs({ weightG: '345', lengthMm: '', headMm: '' })).toEqual({ error: 'Weight should be between 0.3 and 40 kg.' });
  expect(growthFromInputs({ weightG: '', lengthMm: '', headMm: 'abc' })).toEqual({ error: 'Head circumference should be between 15 and 60 cm.' });
});

test('growth round-trips to form text and reads as one line', () => {
  expect(growthInput(3450, 1000)).toBe('3.45');
  expect(growthInput(null, 10)).toBe('');
  expect(growthLabel({ weightG: 3450, lengthMm: 525, headMm: 350, source: 'clinic' })).toBe('3.45 kg · 52.5 cm · head 35 cm');
  expect(growthLabel({ weightG: null, lengthMm: 500, headMm: null, source: 'home' })).toBe('50 cm');
});

test('vaccine suggestions are earlier names, newest first, without repeats or the exact typed name', () => {
  const previous = ['Hep B', 'Rotavirus', 'hep b', 'DTaP', 'Rotavirus'];
  expect(vaccineSuggestions(previous, '')).toEqual(['Hep B', 'Rotavirus', 'DTaP']);
  expect(vaccineSuggestions(previous, 'ro')).toEqual(['Rotavirus']);
  expect(vaccineSuggestions(previous, 'Hep B')).toEqual([]);
});

test('dose is optional and a whole number from 1 to 10', () => {
  expect(parseDose('')).toBeNull();
  expect(parseDose('2')).toBe(2);
  expect(parseDose('0')).toBe('invalid');
  expect(parseDose('1.5')).toBe('invalid');
});
