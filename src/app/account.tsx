import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useLiveQuery } from '@/db/use-live-query';
import { accountsAvailable, prepareSignOut, signOut, useSession } from '@/features/account/auth';
import { SignIn } from '@/features/account/sign-in';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel } from '@/lib/time';
import { countUnsynced, syncNow, useSyncStatus } from '@/sync/engine';

const BENEFITS = ['Back up your logs', 'Share with your partner', 'Move to a new phone without losing anything'];

/** Account: "Back up and share with your partner" (UX step 2, screen 5). Apple first, or an email code. */
export default function AccountScreen() {
  const theme = useTheme();
  const session = useSession();

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
      {!accountsAvailable ? (
        <ThemedText type="body" themeColor="textSecondary">
          Accounts aren&apos;t set up in this build yet. Everything you log is kept on this phone.
        </ThemedText>
      ) : session === undefined ? null : session ? (
        <SignedIn label={session.user.email ?? 'your Apple ID'} />
      ) : (
        <>
          <ThemedText type="title2" accessibilityRole="header">
            Back up and share with your partner
          </ThemedText>
          <View style={styles.benefits}>
            {BENEFITS.map((b) => (
              <ThemedText key={b} type="body">
                • {b}
              </ThemedText>
            ))}
          </View>
          <SignIn />
        </>
      )}
    </ScrollView>
  );
}

function SignedIn({ label }: { label: string }) {
  const db = useSQLiteContext();
  const now = useNow();
  const status = useSyncStatus();
  const waiting = useLiveQuery('entries', countUnsynced);
  const [busy, setBusy] = useState(false);

  const line =
    status.state === 'conflict'
      ? 'This account already has a family on another phone, and this phone has its own logs. Joining them comes in a coming update; nothing here has been changed.'
      : status.state === 'syncing'
        ? 'Backing up…'
        : status.state === 'error'
          ? "Couldn't back up just now. BabyTrack will try again."
          : status.lastSyncedAt
            ? `Backed up ${agoLabel(status.lastSyncedAt, now).toLowerCase()}.`
            : 'Waiting to back up.';

  async function finish() {
    setBusy(true);
    try {
      await signOut(db);
    } catch {
      Alert.alert("Couldn't sign out", 'Please try again.');
      setBusy(false);
    }
  }

  // Decision F5: sync first; warn if anything is still only on this phone; then remove it from this phone.
  async function onSignOut() {
    setBusy(true);
    const left = await prepareSignOut(db).catch(() => 1);
    setBusy(false);
    Alert.alert(
      'Sign out?',
      left > 0
        ? `${left} ${left === 1 ? "change hasn't" : "changes haven't"} been backed up yet and will be lost. Connect to the internet first to keep them.`
        : "Your logs are backed up. They'll be removed from this phone and come back when you sign in again.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: left > 0 ? 'Sign out anyway' : 'Sign out', style: left > 0 ? 'destructive' : 'default', onPress: finish },
      ],
    );
  }

  return (
    <>
      <ThemedText type="title2" accessibilityRole="header">
        Signed in
      </ThemedText>
      <ThemedText type="body">Signed in as {label}.</ThemedText>
      <ThemedText type="body" accessibilityLiveRegion="polite">
        {line}
      </ThemedText>
      {waiting !== undefined && waiting > 0 && status.state !== 'syncing' && (
        <ThemedText type="subhead" themeColor="textSecondary">
          {waiting} {waiting === 1 ? 'change' : 'changes'} waiting to back up.
        </ThemedText>
      )}
      <Button label="Back up now" variant="secondary" disabled={busy || status.state === 'syncing'} onPress={() => syncNow(db)} />
      <Button label="Sign out" variant="text" disabled={busy} onPress={onSignOut} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  benefits: { gap: Spacing[4] },
});
