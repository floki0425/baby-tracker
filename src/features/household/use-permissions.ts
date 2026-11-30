import { useSession } from '@/features/account/auth';
import { useMembers } from '@/features/household/household';
import { canEditEntry, canLog, hasFullAccess, myMember } from '@/features/household/permissions';

/** What this phone's caregiver may do, for hiding actions the server would refuse. */
export function usePermissions() {
  const members = useMembers() ?? [];
  const { role, memberId } = myMember(members, useSession()?.user.id ?? null);
  return {
    role,
    canLog: canLog(role),
    fullAccess: hasFullAccess(role),
    canEdit: (entry: { createdBy: string }) => canEditEntry(role, entry, memberId),
  };
}
