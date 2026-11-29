import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useMemo } from 'react';

import { runningEntries } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { asTimer, type Timer } from '@/features/logging/timers';

/** Every timer running for the child, kept live; empty while loading. */
export function useRunningTimers(childId: string | undefined): Timer[] {
  const query = useCallback((db: SQLiteDatabase) => (childId ? runningEntries(db, childId) : Promise.resolve([])), [childId]);
  const entries = useLiveQuery('entries', query);
  return useMemo(() => (entries ?? []).map(asTimer).filter((t): t is Timer => t !== null), [entries]);
}
