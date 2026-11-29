import { newSyncFields } from '@/db/repositories/entries';
import type { Child, EpochMs, Id } from '@/db/types';

/** The fields every new entry shares: its ID, child, household, author, times and the phone's zone. */
export function entryBase(args: { child: Child; memberId: Id; startedAt: EpochMs; endedAt: EpochMs | null; note?: string }) {
  const { child, memberId, startedAt, endedAt, note = '' } = args;
  return {
    ...newSyncFields(child.householdId, memberId),
    childId: child.id,
    startedAt,
    endedAt,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    note: note.trim() || null,
    createdBy: memberId,
  };
}
