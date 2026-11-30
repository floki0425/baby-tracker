import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { accountsAvailable, useSession } from '@/features/account/auth';
import { SignIn } from '@/features/account/sign-in';
import { useChildren } from '@/features/children/use-children';
import { joinHousehold, previewInvite, useMembers, type InvitePreview } from '@/features/household/household';
import { defaultChoices, inviteError, slotsLeft, type ChildChoice } from '@/features/household/join-plan';
import { ROLE_DETAILS, ROLE_LABELS } from '@/features/household/permissions';
import { useTheme } from '@/hooks/use-theme';
import { holdSync, syncNow } from '@/sync/engine';

const names = (list: { name: string }[]) =>
  list.length === 0 ? 'their' : list.length === 1 ? `${list[0].name}'s` : `${list.map((c) => c.name).join(' and ')}'s`;

/**
 * Join household, from an invite link (babytrack://join/CODE) or a typed code. Needs sign-in;
 * with logs already on this phone, the parent chooses per child what happens to them (O3).
 */
export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const session = useSession();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sync waits while this screen is open: signing in here must not upload this phone's own household first.
  useEffect(() => {
    holdSync(true);
    return () => {
      holdSync(false);
      syncNow(db);
    };
  }, [db]);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    previewInvite(code)
      .then(setPreview)
      .catch((e: Error) => setError(inviteError(e.message)));
  }, [code, userId]);

  let body;
  if (!accountsAvailable) body = <ThemedText type="body">Accounts aren&apos;t set up in this build yet, so invites can&apos;t be used.</ThemedText>;
  else if (session === undefined) body = null;
  else if (!session)
    body = (
      <>
        <ThemedText type="title2" accessibilityRole="header">
          Sign in to join
        </ThemedText>
        <ThemedText type="body">Joining a family shares its logs between your phones, so it needs an account.</ThemedText>
        <SignIn />
      </>
    );
  else if (error)
    body = (
      <>
        <ThemedText type="body" accessibilityRole="alert">
          {error}
        </ThemedText>
        {error.includes('expired') && (
          <Button label="Ask for a new invite" onPress={() => Share.share({ message: 'My BabyTrack invite has expired. Could you send me a new one?' })} />
        )}
        <Button label="Enter a different code" variant="secondary" onPress={() => router.replace('/join')} />
      </>
    );
  else if (!preview) body = <ThemedText type="body">Checking the invite…</ThemedText>;
  else if (preview.own) body = <ThemedText type="body">This is your own invite. Share it with your partner.</ThemedText>;
  else if (preview.full) body = <ThemedText type="body">This family has no caregiver slots left.</ThemedText>;
  else body = <Ready code={code} preview={preview} userId={session.user.id} />;

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
      {body}
    </ScrollView>
  );
}

function Ready({ code, preview, userId }: { code: string; preview: InvitePreview; userId: string }) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const mine = useChildren() ?? [];
  const me = useMembers()?.find((m) => m.userId === userId || m.role === 'owner');
  const [name, setName] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, ChildChoice>>({});
  const [busy, setBusy] = useState(false);

  const theirs = preview.children;
  const choices = { ...defaultChoices(mine, theirs, preview.role), ...overrides };
  const displayName = name ?? (me && me.displayName !== 'Me' ? me.displayName : '');
  const family = names(theirs);

  async function join() {
    setBusy(true);
    try {
      await joinHousehold(db, { code, preview, displayName, userId, choices });
      router.replace('/');
    } catch (e) {
      setBusy(false);
      Alert.alert("Couldn't join", inviteError((e as Error).message));
    }
  }

  const confirmJoin = () => {
    const leaving = mine.filter((c) => choices[c.id]?.kind === 'leave');
    if (leaving.length === 0) return join();
    Alert.alert(`Leave ${leaving.map((c) => c.name).join(' and ')} behind?`, "Their logs will be removed from this phone and won't be shared.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Join anyway', style: 'destructive', onPress: join },
    ]);
  };

  return (
    <>
      <ThemedText type="title2" accessibilityRole="header">
        {preview.inviter} invited you to {family} family
      </ThemedText>
      {preview.role !== 'coparent' && (
        <ThemedText type="body">
          You&apos;ll join as {ROLE_LABELS[preview.role]}: {ROLE_DETAILS[preview.role].toLowerCase()}.
        </ThemedText>
      )}
      <TextField label="Your name, as the family will see it" value={displayName} onChangeText={setName} maxLength={100} autoCapitalize="words" autoComplete="name" />

      {mine.length > 0 && preview.role === 'viewer' && (
        <ThemedText type="body" themeColor="textSecondary">
          View-only caregivers don&apos;t bring logs, so the logs on this phone will be removed. Export them first from Family, then Settings, if you want a copy.
        </ThemedText>
      )}
      {mine.length > 0 && preview.role !== 'viewer' && (
        <>
          <ThemedText type="headline">Logs already on this phone</ThemedText>
          {mine.map((child) => {
            const choice = choices[child.id];
            const set = (c: ChildChoice) => setOverrides((o) => ({ ...o, [child.id]: c }));
            const canSeparate = preview.role === 'coparent' && (choice?.kind === 'separate' || slotsLeft(theirs, choices) > 0);
            return (
              <View key={child.id} style={[styles.card, { backgroundColor: theme.card }]} accessibilityLabel={`What to do with ${child.name}'s logs`}>
                <ThemedText type="body">{child.name}</ThemedText>
                <View style={styles.chips}>
                  {theirs.map((t) => (
                    <Chip key={t.id} label={`Same as ${t.name}`} selected={choice?.kind === 'merge' && choice.into === t.id} onPress={() => set({ kind: 'merge', into: t.id })} />
                  ))}
                  {canSeparate && <Chip label="Add as a separate child" selected={choice?.kind === 'separate'} onPress={() => set({ kind: 'separate' })} />}
                  <Chip label="Don't bring" selected={choice?.kind === 'leave'} onPress={() => set({ kind: 'leave' })} />
                </View>
              </View>
            );
          })}
          <ThemedText type="footnote" themeColor="textSecondary">
            &quot;Same as&quot; moves every log onto that child, so there&apos;s no duplicate. A family can have 2 children.
          </ThemedText>
        </>
      )}

      <Button label={busy ? 'Joining…' : `Join ${family} family`} disabled={busy} onPress={confirmJoin} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  card: { padding: Spacing[12], borderRadius: Radius.lg, gap: Spacing[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
