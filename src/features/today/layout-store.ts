import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { ChildLayout } from '@/features/today/layout';

// Per device, like other preferences (architecture: kv-store, never synced): each caregiver
// arranges Today on their own phone. Keyed by child id.
// shortcut: per phone, so the co-parent answers the 12-month card too; sync it if parents ask for one shared layout.
const KEY = 'today-layout';
const listeners = new Set<() => void>();

function load(): Record<string, ChildLayout> {
  try {
    return JSON.parse(Storage.getItemSync(KEY) ?? '{}');
  } catch {
    return {};
  }
}

let current = load();

export function setChildLayout(childId: string, change: (layout: ChildLayout) => ChildLayout) {
  current = { ...current, [childId]: change(current[childId] ?? {}) };
  try {
    Storage.setItemSync(KEY, JSON.stringify(current));
  } catch {
    // Still applies for this session if storage fails.
  }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Every child's layout on this phone, kept live. */
export const useLayouts = () => useSyncExternalStore(subscribe, () => current);
