import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { ensureHousehold } from '@/db/repositories/children';
import { cleanCode } from '@/features/account/email';
import { supabase } from '@/lib/supabase';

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

// shortcut: signing out keeps this phone's data; decision F5 (final sync, warn, then clear) needs sync, item 14.
export async function signOut() {
  const { error } = await client().auth.signOut();
  if (error) throw error;
}

export const accountsAvailable = supabase !== null;

/** The current session, kept live; undefined while loading, null when signed out. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}
