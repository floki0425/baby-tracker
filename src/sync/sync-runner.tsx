import type { RealtimeChannel } from '@supabase/supabase-js';
import { addDatabaseChangeListener, useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/features/account/auth';
import { supabase } from '@/lib/supabase';
import { getState, syncNow, syncSoon } from '@/sync/engine';
import { SYNCED_TABLES } from '@/sync/rows';

const NUDGE_TABLES = ['household_members', 'children', 'entries', 'stash_items'];

/**
 * Decides when sync runs while signed in (architecture, sync rules): on open and return to the
 * foreground, 2 seconds after a local save, and when Realtime says the other phone changed something.
 */
export function SyncRunner() {
  const db = useSQLiteContext();
  const userId = useSession()?.user.id;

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
