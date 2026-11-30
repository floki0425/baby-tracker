import type { StashAlert } from '@/features/logging/stash-alerts';

// shortcut: no stash alerts on web (scheduled local notifications are native only); the app ships on iOS.
export const allowAlerts = async () => false;

export async function scheduleStashAlerts(_alerts: StashAlert[]) {}
