import { childError, childNote, nextChildColour } from '@/db/repositories/children';

const today = '2026-11-29';

test('a name and a past or present birth date are accepted', () => {
  expect(childError({ name: ' Maya ', birthDate: today }, today)).toBeNull();
});

test('a blank name, a long name and a future birth date are refused with a reason', () => {
  expect(childError({ name: '   ', birthDate: today }, today)).toMatch(/name/);
  expect(childError({ name: 'x'.repeat(31), birthDate: today }, today)).toMatch(/30/);
  expect(childError({ name: 'Maya', birthDate: '2026-11-30' }, today)).toMatch(/future/);
});

test('children 3 and older get a gentle note, younger ones none', () => {
  expect(childNote('2023-11-29', today)).toMatch(/0 to 3/);
  expect(childNote('2023-11-30', today)).toBeNull();
});

test('a new child gets the first colour no other child wears, so twins differ', () => {
  expect(nextChildColour([])).toBe('sleep');
  expect(nextChildColour(['sleep'])).toBe('diaper');
});
