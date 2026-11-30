import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

// Both values are public by design (Expo's Supabase guide); never put a secret key in the app.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * The Supabase client, or null in a build without a project configured: the app still works fully
 * on the phone, it just can't sign in. The session lives in the app's private storage (decision A5).
 */
// No storage during web static rendering (Node), so no client there either.
export const supabase =
  url && key && typeof localStorage !== 'undefined'
    ? createClient(url, key, {
        auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
      })
    : null;

// Refresh the session only while the app is in the foreground (Expo's Supabase guide).
if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
