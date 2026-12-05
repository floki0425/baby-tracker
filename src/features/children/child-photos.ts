import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { deletePhoto } from '@/features/records/photo';

// Per device, like the Today layout (kv-store, never synced): the photo stays on the phone that picked it.
// shortcut: a co-parent sees the monogram; upload to Supabase Storage if parents ask to share it.
const KEY = 'child-photos';
const listeners = new Set<() => void>();

function load(): Record<string, string> {
  try {
    return JSON.parse(Storage.getItemSync(KEY) ?? '{}');
  } catch {
    return {};
  }
}

let current = load();

function save(next: Record<string, string>) {
  current = next;
  try {
    Storage.setItemSync(KEY, JSON.stringify(current));
  } catch {
    // Still applies for this session if storage fails.
  }
  listeners.forEach((l) => l());
}

/** Sets or removes a child's photo (a stored name from pickPhoto); the replaced file is deleted. */
export function setChildPhoto(childId: string, photo: string | null) {
  const old = current[childId];
  if (old === photo || (!old && !photo)) return;
  if (old) deletePhoto(old);
  const { [childId]: _, ...rest } = current;
  save(photo ? { ...rest, [childId]: photo } : rest);
}

/** For account deletion: the files go with deleteAllPhotos, this forgets which child had which. */
export const forgetChildPhotos = () => save({});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** A child's photo on this phone, or null; kept live. */
export function useChildPhoto(childId: string | undefined): string | null {
  const photos = useSyncExternalStore(subscribe, () => current);
  return (childId && photos[childId]) || null;
}
