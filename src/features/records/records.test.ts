import { growthFromInputs, growthInputs, growthLabel, parseDose, parseNumber, vaccineSuggestions, type GrowthInputs } from '@/features/records/records';
import { makeFormat, METRIC } from '@/lib/units';

test('numbers accept comma decimals; blank is null; junk is NaN', () => {
  expect(parseNumber('3,45')).toBe(3.45);
  expect(parseNumber(' 52 ')).toBe(52);
  expect(parseNumber('')).toBeNull();
  expect(parseNumber('3.4.5')).toBeNaN();
  expect(parseNumber('-2')).toBeNaN();
});

const IMPERIAL = makeFormat({ volume: 'oz', weight: 'lb', length: 'in', hour12: true });
const typed = (t: Partial<GrowthInputs>): GrowthInputs => ({ weight: '', weightOz: '', length: '', head: '', ...t });

test('growth stores grams and millimetres, needs one measurement and checks ranges', () => {
  expect(growthFromInputs(typed({ weight: '3,45', length: '52.5' }), METRIC)).toEqual({ values: { weightG: 3450, lengthMm: 525, headMm: null } });
  expect(growthFromInputs(typed({}), METRIC)).toEqual({ error: 'Enter at least one measurement.' });
  expect(growthFromInputs(typed({ weight: '345' }), METRIC)).toEqual({ error: 'Weight should be between 0.30 kg and 40.00 kg.' });
  expect(growthFromInputs(typed({ head: 'abc' }), METRIC)).toEqual({ error: 'Head circumference should be between 15 cm and 60 cm.' });
});

test('in pounds and ounces and inches, growth is still stored metric', () => {
  expect(growthFromInputs(typed({ weight: '7', weightOz: '10', length: '20.5' }), IMPERIAL)).toEqual({
    values: { weightG: 3459, lengthMm: 521, headMm: null },
  });
  expect(growthFromInputs(typed({ weightOz: '8' }), IMPERIAL)).toMatchObject({ error: expect.stringContaining('Weight should be between') });
  expect(growthFromInputs(typed({ weight: '7', weightOz: '16' }), IMPERIAL)).toMatchObject({ error: expect.stringContaining('Weight') });
});

test('growth round-trips to form text in either unit and reads as one line', () => {
  const d = { weightG: 3459, lengthMm: 521, headMm: null, source: 'clinic' } as const;
  expect(growthInputs(d, METRIC.units)).toEqual({ weight: '3.459', weightOz: '', length: '52.1', head: '' });
  expect(growthInputs(d, IMPERIAL.units)).toEqual({ weight: '7', weightOz: '10', length: '20.5', head: '' });
  expect(growthLabel({ weightG: 3450, lengthMm: 525, headMm: 350, source: 'clinic' }, METRIC)).toBe('3.45 kg · 52.5 cm · head 35 cm');
  expect(growthLabel({ weightG: 3450, lengthMm: null, headMm: null, source: 'home' }, IMPERIAL)).toBe('7 lb 10 oz');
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
