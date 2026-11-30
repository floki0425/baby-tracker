import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { listChildren } from '@/db/repositories/children';
import { useLiveQuery } from '@/db/use-live-query';
import { pickSelected } from '@/features/children/selection';

/** The household's children, kept up to date; `undefined` while the first read runs. */
export function useChildren() {
  return useLiveQuery('children', listChildren);
}

// The one global choice (UX plan, rule 1): per phone, remembered after a restart, never synced.
const KEY = 'selectedChild';
const listeners = new Set<() => void>();
let selectedId: string | null = null;
try {
  selectedId = Storage.getItemSync(KEY);
} catch {}

/** Switches every tab to this child. */
export function selectChild(id: string) {
  selectedId = id;
  try {
    Storage.setItemSync(KEY, id);
  } catch {} // still applies until the app restarts
  listeners.forEach((l) => l());
}

/** The child that Today, Timeline, Trackers and the log sheets act on. */
export function useSelectedChild() {
  const children = useChildren();
  const id = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selectedId,
  );
  return children && pickSelected(children, id);
}
