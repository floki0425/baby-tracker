import * as AppleAuthentication from 'expo-apple-authentication';
import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useLiveQuery } from '@/db/use-live-query';
import { accountsAvailable, prepareSignOut, sendEmailCode, signInWithApple, signOut, useSession, verifyEmailCode } from '@/features/account/auth';
import { isCode, isEmail, resendWait } from '@/features/account/email';
import { useColorScheme } from '@/hooks/use-color-scheme';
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
        <SignIn />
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

function SignIn() {
  const db = useSQLiteContext();
  const dark = useColorScheme() === 'dark';
  const now = useNow(1000);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [step, setStep] = useState<'choose' | 'email' | 'code'>('choose');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  async function run(task: () => Promise<unknown>, failure: string) {
    setError(null);
    setBusy(true);
    try {
      await task();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const apple = () =>
    run(async () => {
      if ((await signInWithApple(db)) === 'ok') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, "Couldn't sign in with Apple. Please try again.");

  const send = () => {
    if (!isEmail(email)) return setError('Check the email address.');
    run(async () => {
      await sendEmailCode(email);
      setSentAt(Date.now());
      setStep('code');
    }, "Couldn't send the code. Check the address, or wait a minute and try again.");
  };

  const verify = () => {
    if (!isCode(code)) return setError('Enter the 6-digit code from the email.');
    run(async () => {
      await verifyEmailCode(db, email, code);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, "That code didn't work. Check it, or send a new one.");
  };

  const wait = resendWait(sentAt, now);

  return (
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

      {step === 'choose' && (
        <>
          {appleAvailable && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={Radius.lg}
              style={styles.apple}
              onPress={apple}
            />
          )}
          <Button label="Continue with email" variant={appleAvailable ? 'secondary' : 'primary'} disabled={busy} onPress={() => setStep('email')} />
        </>
      )}

      {step === 'email' && (
        <>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={send}
            autoFocus
          />
          <Button label="Send code" disabled={busy} onPress={send} />
          <Button label="Back" variant="text" onPress={() => setStep('choose')} />
        </>
      )}

      {step === 'code' && (
        <>
          <ThemedText type="body">We sent a 6-digit code to {email.trim()}. It works for 10 minutes.</ThemedText>
          <TextField
            label="Code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={7}
            returnKeyType="done"
            onSubmitEditing={verify}
            autoFocus
          />
          <Button label="Sign in" disabled={busy} onPress={verify} />
          <Button label={wait ? `Send a new code in ${wait}s` : 'Send a new code'} variant="text" disabled={busy || wait > 0} onPress={send} />
          <Button label="Use a different email" variant="text" onPress={() => setStep('email')} />
        </>
      )}

      {error && (
        <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <ThemedText type="footnote" themeColor="textSecondary">
        Signing in never deletes what&apos;s on this phone.
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  benefits: { gap: Spacing[4] },
  apple: { height: Size.button },
});
