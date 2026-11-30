import type { Member } from '@/features/household/household';
import { canEditEntry, canLog, hasFullAccess, myMember } from '@/features/household/permissions';

const member = (id: string, role: Member['role'], userId: string | null): Member => ({ id, displayName: id, role, userId });

test('each role matches the server policies', () => {
  expect([canLog('owner'), canLog('coparent'), canLog('logger'), canLog('viewer')]).toEqual([true, true, true, false]);
  expect([hasFullAccess('owner'), hasFullAccess('coparent'), hasFullAccess('logger')]).toEqual([true, true, false]);
  expect(canEditEntry('logger', { createdBy: 'rosa' }, 'rosa')).toBe(true);
  expect(canEditEntry('logger', { createdBy: 'maya' }, 'rosa')).toBe(false);
  expect(canEditEntry('coparent', { createdBy: 'maya' }, 'dan')).toBe(true);
  expect(canEditEntry('viewer', { createdBy: 'rosa' }, 'rosa')).toBe(false);
});

test('this phone is the signed-in caregiver, or the owner before sign-in or first sync', () => {
  const members = [member('maya', 'owner', 'u1'), member('rosa', 'viewer', 'u2')];
  expect(myMember(members, 'u2')).toEqual({ role: 'viewer', memberId: 'rosa' });
  expect(myMember(members, null)).toEqual({ role: 'owner', memberId: 'maya' });
  expect(myMember([], 'u3')).toEqual({ role: 'owner', memberId: null });
});
