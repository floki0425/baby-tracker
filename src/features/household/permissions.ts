import type { Member } from '@/features/household/household';

// The phone mirrors the server's write policies (migration caregiver_roles), so a caregiver is
// never offered an action the server would refuse.

export type Role = 'owner' | 'coparent' | 'logger' | 'viewer';
export const INVITE_ROLES = ['coparent', 'logger', 'viewer'] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = { owner: 'Owner', coparent: 'Co-parent', logger: 'Logger', viewer: 'View only' };
export const ROLE_DETAILS: Record<InviteRole, string> = {
  coparent: 'Logs, edits anything and manages children',
  logger: 'Logs and edits their own logs',
  viewer: 'Sees everything, changes nothing',
};

export const canLog = (role: Role) => role !== 'viewer';
export const hasFullAccess = (role: Role) => role === 'owner' || role === 'coparent';
export const canEditEntry = (role: Role, entry: { createdBy: string }, memberId: string | null) =>
  hasFullAccess(role) || (canLog(role) && entry.createdBy === memberId);

/**
 * This phone's caregiver. Before sign-in, or before the first sync brings the member rows, the
 * parent on this phone has full access: the household is theirs alone.
 */
export function myMember(members: Member[], userId: string | null): { role: Role; memberId: string | null } {
  const me = userId ? members.find((m) => m.userId === userId) : undefined;
  if (me) return { role: me.role, memberId: me.id };
  const local = members.find((m) => m.role === 'owner');
  return { role: 'owner', memberId: local?.id ?? null };
}
