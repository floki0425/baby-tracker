import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';

/**
 * Runs `query` and re-runs it whenever `table` changes, so SQLite stays the single source of truth.
 * Wrap `query` in useCallback, or it re-runs on every render. `undefined` means still loading.
 */
export function useLiveQuery<T>(table: string, query: (db: SQLiteDatabase) => Promise<T>): T | undefined {
  const db = useSQLiteContext();
  const [result, setResult] = useState<T>();

  useEffect(() => {
    let active = true;
    const run = () => query(db).then((value) => active && setResult(value));
    run();
    const subscription = addDatabaseChangeListener((event) => {
      if (event.tableName === table) run();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [db, table, query]);

  return result;
}
