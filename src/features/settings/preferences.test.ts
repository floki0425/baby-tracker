import { regionDefaults } from '@/features/settings/preferences';

jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => {} }));

test('a US phone starts in oz, lb, inches and 12-hour time; others in metric', () => {
  expect(regionDefaults('us', false)).toEqual({ volume: 'oz', weight: 'lb', length: 'in', hour12: true, appearance: 'system', fridgeDays: null, freezerMonths: null });
  expect(regionDefaults('metric', true)).toEqual({ volume: 'ml', weight: 'kg', length: 'cm', hour12: false, appearance: 'system', fridgeDays: null, freezerMonths: null });
  expect(regionDefaults('uk', false)).toMatchObject({ volume: 'ml', hour12: true });
  expect(regionDefaults(null, null)).toMatchObject({ volume: 'ml', hour12: false });
});
