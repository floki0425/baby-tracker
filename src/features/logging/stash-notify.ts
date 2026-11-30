import * as Notifications from 'expo-notifications';

import type { StashAlert } from '@/features/logging/stash-alerts';

const PREFIX = 'stash-';
const MAX_SCHEDULED = 50; // iOS keeps at most 64 pending local notifications per app

// Shown as a banner even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Asks once, when the parent turns an alert on. Returns whether alerts can be shown. */
export async function allowAlerts(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Replaces this phone's stash alerts with `alerts`. Each phone schedules its own from the synced stash. */
export async function scheduleStashAlerts(alerts: StashAlert[]) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled.filter((s) => s.identifier.startsWith(PREFIX)).map((s) => Notifications.cancelScheduledNotificationAsync(s.identifier)),
  );
  if (!alerts.length || !(await Notifications.getPermissionsAsync()).granted) return;
  for (const a of alerts.slice(0, MAX_SCHEDULED)) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${a.key}`,
      content: {
        title: 'Milk stash',
        // A fact about the parent's own limit, not storage advice.
        body: `${a.count === 1 ? '1 item reaches' : `${a.count} items reach`} the age limit you set today.`,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: a.fireAt },
    });
  }
}
