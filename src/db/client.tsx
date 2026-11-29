import { SQLiteProvider } from 'expo-sqlite';
import type { ReactNode } from 'react';

import { migrate } from '@/db/migrations';

/** Opens the phone's database and migrates it before any screen renders. */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  return (
    <SQLiteProvider databaseName="babytrack.db" onInit={migrate} options={{ enableChangeListener: true }}>
      {children}
    </SQLiteProvider>
  );
}
