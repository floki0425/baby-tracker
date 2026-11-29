import { useSQLiteContext } from 'expo-sqlite';

import { useUndoToast } from '@/components/undo-toast';
import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, restoreEntry } from '@/db/repositories/entries';
import type { Entry } from '@/db/types';
import { entryTitle } from '@/features/timeline/describe';

/** Deletes an entry and offers Undo for 5 seconds, which restores it in place (PRD AC-5, TL-3). */
export function useDeleteEntry() {
  const db = useSQLiteContext();
  const showUndo = useUndoToast();

  return async (entry: Entry) => {
    const { memberId } = await ensureHousehold(db);
    await deleteEntry(db, entry.id, memberId);
    showUndo(`${entryTitle(entry)} deleted`, () => restoreEntry(db, entry.id, memberId));
  };
}
