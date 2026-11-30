import { getCalendars, getLocales } from 'expo-localization';
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import type { StashLimits } from '@/features/logging/stash-alerts';
import { makeFormat, type Units } from '@/lib/units';

export type AppearancePref = 'system' | 'light' | 'dark';
export interface Preferences extends Units, StashLimits {
  appearance: AppearancePref;
}

/** What a new install starts with: the iPhone's region decides units and clock (UX step 2). */
export function regionDefaults(measurement: 'metric' | 'us' | 'uk' | null, uses24hourClock: boolean | null): Preferences {
  const us = measurement === 'us';
  return {
    volume: us ? 'oz' : 'ml',
    weight: us ? 'lb' : 'kg',
    length: us ? 'in' : 'cm',
    hour12: uses24hourClock === null ? us : !uses24hourClock,
    appearance: 'system',
    fridgeDays: null, // stash age alerts start off: the limits are the parent's, never ours
    freezerMonths: null,
  };
}

// Per device and never synced (architecture: preferences live in expo-sqlite/kv-store). Only the
// choices the parent changed are saved, so the rest keep following the phone's region.
const KEY = 'preferences';
const listeners = new Set<() => void>();

function load(): Preferences {
  const defaults = regionDefaults(getLocales()[0]?.measurementSystem ?? null, getCalendars()[0]?.uses24hourClock ?? null);
  try {
    return { ...defaults, ...JSON.parse(Storage.getItemSync(KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}

let current = load();

// shortcut: react-native-web has no setColorScheme, so on web appearance always follows the browser; the app ships on iOS.
function applyAppearance() {
  Appearance.setColorScheme?.(current.appearance === 'system' ? 'auto' : current.appearance);
}
applyAppearance();

export function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
  current = { ...current, [key]: value };
  try {
    const saved = JSON.parse(Storage.getItemSync(KEY) ?? '{}');
    Storage.setItemSync(KEY, JSON.stringify({ ...saved, [key]: value }));
  } catch {
    // Still applies for this session if storage fails.
  }
  applyAppearance();
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const usePreferences = () => useSyncExternalStore(subscribe, () => current);

/** Unit and clock formatting with the parent's current choices. */
export function useFormat() {
  return makeFormat(usePreferences());
}
