import type { RealtimeChannel } from '@supabase/supabase-js';
import { addDatabaseChangeListener, useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';

import { useSession } from '@/features/account/auth';
import { supabase } from '@/lib/supabase';
import { getState, syncNow, syncSoon, useSyncStatus } from '@/sync/engine';
import { SYNCED_TABLES } from '@/sync/rows';

const NUDGE_TABLES = ['household_members', 'children', 'entries', 'stash_items'];

/**
 * Decides when sync runs while signed in (architecture, sync rules): on open and return to the
 * foreground, 2 seconds after a local save, and when Realtime says the other phone changed something.
 */
export function SyncRunner() {
  const db = useSQLiteContext();
  const userId = useSession()?.user.id;
  const state = useSyncStatus().state;

  // CG-2: the owner removed this caregiver; the household has just been cleared from this phone.
  useEffect(() => {
    if (state === 'removed') Alert.alert("You're no longer in this family", 'The owner removed you, so its logs were removed from this phone. Your account still works.');
  }, [state]);

  useEffect(() => {
    if (!userId || !supabase) return;
    const sb = supabase;
    let channel: RealtimeChannel | null = null;
    let active = true;
    const run = () => syncNow(db);

    run().then(async () => {
      const household = await getState(db, 'household_id');
      if (!active || !household) return;
      // The message content is ignored: it only triggers a pull, and the data comes through sync.
      channel = sb.channel(`household-${household}`);
      for (const table of NUDGE_TABLES) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `household_id=eq.${household}` }, run);
      }
      channel.subscribe();
    });

    const app = AppState.addEventListener('change', (state) => state === 'active' && run());
    const soon = syncSoon(db);
    const saves = addDatabaseChangeListener((e) => (SYNCED_TABLES as readonly string[]).includes(e.tableName) && soon());

    return () => {
      active = false;
      app.remove();
      saves.remove();
      if (channel) sb.removeChannel(channel);
    };
  }, [db, userId]);

  return null;
}
