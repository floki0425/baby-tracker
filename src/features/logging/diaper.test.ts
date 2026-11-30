import type { Child } from '@/db/types';
import { buildDiaperEntry } from '@/features/logging/diaper';
import { needsOldTimeConfirm } from '@/lib/time';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid-1' })); // native module, stubbed by jest-expo

const child: Child = {
  id: 'c1', householdId: 'h1', name: 'Ava', birthDate: '2026-11-01', dueDate: null, feedingType: null,
  colour: 'sleep', archivedAt: null, routine: null, updatedAt: 0, updatedBy: 'm1', deletedAt: null,
};

test('a diaper is a moment for the child, in the household, by the member', () => {
  const entry = buildDiaperEntry({ child, memberId: 'm1', kind: 'wet', at: 1_000, note: '  ' });
  expect(entry).toMatchObject({
    type: 'diaper', childId: 'c1', householdId: 'h1', createdBy: 'm1', updatedBy: 'm1',
    startedAt: 1_000, endedAt: 1_000, note: null, deletedAt: null,
    details: { kind: 'wet', colour: null, consistency: null },
  });
  expect(entry.id).toBe('uuid-1');
});

test('times over 7 days old need confirming, a week or less do not', () => {
  const now = 100 * 86_400_000;
  expect(needsOldTimeConfirm(now - 7 * 86_400_000, now)).toBe(false);
  expect(needsOldTimeConfirm(now - 7 * 86_400_000 - 1, now)).toBe(true);
});
