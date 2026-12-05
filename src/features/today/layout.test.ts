import {
  defaultButtons,
  mealCardDue,
  moveButton,
  quickLogs,
  snooze,
  toggleButton,
  transitionDue,
  SNOOZE_MS,
} from '@/features/today/layout';

const today = '2026-12-01';
const now = new Date(2026, 11, 1, 12).getTime();
const baby = { birthDate: '2026-09-01', feedingType: 'both' as const }; // 3 months
const older = { birthDate: '2026-05-15', feedingType: 'both' as const }; // 6 months
const one = { birthDate: '2025-12-01', feedingType: 'both' as const }; // 12 months today

test('buttons follow age and feeding, and the parent own choice wins', () => {
  // Under 6 months: no Meal or Potty button; they stay reachable in More, Trackers and Settings.
  expect(defaultButtons(baby, {}, today)).toEqual(['feed', 'diaper', 'sleep', 'pump', 'growth', 'milestone', 'vaccination']);
  expect(defaultButtons({ ...baby, feedingType: 'bottle' }, {}, today)).toEqual(['feed', 'diaper', 'sleep', 'growth', 'pump', 'milestone', 'vaccination']);
  expect(defaultButtons(older, { meal: true }, today)).toEqual(['feed', 'diaper', 'sleep', 'meal', 'pump', 'potty', 'growth']);
  expect(defaultButtons(older, { meal: false }, today)).toEqual(['feed', 'diaper', 'sleep', 'pump', 'meal', 'potty', 'growth']);
  expect(defaultButtons(one, { toddler: true }, today)).toEqual(['meal', 'diaper', 'sleep', 'potty', 'routine', 'growth', 'feed']);
  expect(quickLogs(one, { toddler: true, buttons: ['feed', 'potty'] }, today)).toEqual(['feed', 'potty']);
});

test('the toddler card: at 12 months, until accepted, dismissed, or snoozed 3 times', () => {
  expect(transitionDue(older, {}, today, now)).toBe(false);
  expect(transitionDue(one, {}, today, now)).toBe(true);
  expect(transitionDue(one, { toddler: true }, today, now)).toBe(false);
  expect(transitionDue(one, { dismissed: true }, today, now)).toBe(false);

  let layout = snooze({}, now);
  expect(transitionDue(one, layout, today, now + SNOOZE_MS - 1)).toBe(false);
  expect(transitionDue(one, layout, today, now + SNOOZE_MS)).toBe(true);
  layout = snooze(snooze(layout, now), now);
  expect(layout.snoozes).toBe(3);
  expect(transitionDue(one, layout, today, now + 10 * SNOOZE_MS)).toBe(false);
});

test('the meal card: once, between 6 and 12 months', () => {
  expect(mealCardDue(baby, {}, today)).toBe(false);
  expect(mealCardDue(older, {}, today)).toBe(true);
  expect(mealCardDue(older, { meal: false }, today)).toBe(false);
  expect(mealCardDue(one, {}, today)).toBe(false);
  expect(mealCardDue(older, { buttons: ['feed', 'sleep'] }, today)).toBe(false);
});

test('editing buttons keeps order, at most 7, never none', () => {
  expect(toggleButton(['feed', 'diaper'], 'meal')).toEqual(['feed', 'diaper', 'meal']);
  const full = ['feed', 'diaper', 'sleep', 'pump', 'growth', 'potty', 'routine'] as const;
  expect(toggleButton([...full], 'meal')).toEqual(full);
  expect(toggleButton(['feed', 'diaper'], 'feed')).toEqual(['diaper']);
  expect(toggleButton(['feed'], 'feed')).toEqual(['feed']);
  expect(moveButton(['feed', 'diaper', 'sleep'], 'sleep', -1)).toEqual(['feed', 'sleep', 'diaper']);
  expect(moveButton(['feed', 'diaper'], 'feed', -1)).toEqual(['feed', 'diaper']);
});
