import { useEffect } from 'react';

import { listStoredStash } from '@/db/repositories/stash';
import { useLiveQuery } from '@/db/use-live-query';
import { stashAlerts } from '@/features/logging/stash-alerts';
import { scheduleStashAlerts } from '@/features/logging/stash-notify';
import { usePreferences } from '@/features/settings/preferences';

/** Keeps this phone's stash age alerts in step with the stash (including the co-parent's changes) and the limits. */
export function StashAlertsRunner() {
  const stored = useLiveQuery('stash_items', listStoredStash);
  const { fridgeDays, freezerMonths } = usePreferences();

  useEffect(() => {
    if (!stored) return;
    // Date.now() here, not during render: it runs once per change of stash or limits.
    scheduleStashAlerts(stashAlerts(stored, { fridgeDays, freezerMonths }, Date.now())).catch(() => {});
  }, [stored, fridgeDays, freezerMonths]);

  return null;
}
