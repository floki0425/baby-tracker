import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';

import { ensureHousehold } from '@/db/repositories/children';
import { cleanCode } from '@/features/account/email';
import { forgetChildPhotos } from '@/features/children/child-photos';
import { deleteAllPhotos } from '@/features/records/photo';
import { supabase } from '@/lib/supabase';
import { countUnsynced, setState, stopSync, syncNow, wipeLocal } from '@/sync/engine';

export type SignInResult = 'ok' | 'cancelled';

function client() {
  if (!supabase) throw new Error('Accounts are not set up in this build.');
  return supabase;
}

/**
 * Links this phone's caregiver row to the account, keeping every local log (signing in never
 * deletes data). The name is saved only when given: Apple sends it on the first sign-in only.
 */
async function linkMember(db: SQLiteDatabase, userId: string, displayName: string | null) {
  const { memberId } = await ensureHousehold(db);
  await db.runAsync(
    'UPDATE household_members SET user_id = ?, display_name = COALESCE(?, display_name), updated_at = ?, updated_by = ?, dirty = 1 WHERE id = ?',
    [userId, displayName, Date.now(), memberId, memberId],
  );
  await setState(db, 'user_id', userId);
}

/**
 * Sign in with Apple: a one-time nonce, hashed for Apple and raw for Supabase, so a stolen
 * identity token can't be replayed (decision F3).
 */
export async function signInWithApple(db: SQLiteDatabase): Promise<SignInResult> {
  const rawNonce = randomUUID();
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: await digestStringAsync(CryptoDigestAlgorithm.SHA256, rawNonce),
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw e;
  }
  if (!credential.identityToken) throw new Error('Apple did not return an identity token.');
  const { data, error } = await client().auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce: rawNonce });
  if (error) throw error;

  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ') || null;
  if (name) await client().auth.updateUser({ data: { full_name: name } });
  await linkMember(db, data.user.id, name);
  return 'ok';
}

/** Emails a 6-digit code (the template shows {{ .Token }}, so no deep link is needed). */
export async function sendEmailCode(email: string) {
  const { error } = await client().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyEmailCode(db: SQLiteDatabase, email: string, code: string) {
  const { data, error } = await client().auth.verifyOtp({ email: email.trim(), token: cleanCode(code), type: 'email' });
  if (error) throw error;
  if (data.user) await linkMember(db, data.user.id, null);
}

/**
 * Signing out (decision F5), step 1: a final sync. Returns how many changes are still not backed
 * up (offline), so the screen can warn before anything is removed.
 */
export async function prepareSignOut(db: SQLiteDatabase): Promise<number> {
  await syncNow(db);
  return countUnsynced(db);
}

/** Step 2: sign out, then remove the household from this phone; it is on the server, and the phone may be shared. */
export async function signOut(db: SQLiteDatabase) {
  const { error } = await client().auth.signOut();
  if (error) throw error;
  stopSync();
  // shortcut: milestone photo files stay in app storage after sign-out; remove them when photos sync.
  await wipeLocal(db);
}

/**
 * Deletes the account (AC-16). The server keeps the family's logs for a co-parent and makes them
 * owner, or deletes the household when no one else is in it; then this phone is cleared.
 */
export async function deleteAccount(db: SQLiteDatabase) {
  await syncNow(db); // a co-parent's last logs reach the family they stay with
  const { error } = await client().functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await client().auth.signOut({ scope: 'local' }); // the account is gone, so there is no server session to end
  stopSync();
  await wipeLocal(db);
  deleteAllPhotos();
  forgetChildPhotos();
}

export const accountsAvailable = supabase !== null;

// One app-wide session listener, so every timeline row can ask "signed in?" cheaply.
let session: Session | null | undefined = supabase ? undefined : null;
const listeners = new Set<() => void>();
const setSession = (next: Session | null) => {
  session = next;
  listeners.forEach((l) => l());
};
supabase?.auth.getSession().then(({ data }) => setSession(data.session));
supabase?.auth.onAuthStateChange((_event, next) => setSession(next));

/** The current session, kept live; undefined while loading, null when signed out. */
export const useSession = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => session,
  );
