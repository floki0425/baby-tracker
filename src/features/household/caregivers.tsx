import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useSession } from '@/features/account/auth';
import { shareCsv } from '@/features/export/export';
import {
  createAndShareInvite,
  initials,
  leaveHousehold,
  pendingInvite,
  removeMember,
  revokeInvite,
  setMemberRole,
  shareInviteAgain,
  transferOwnership,
  useMembers,
  type Member,
  type PendingInvite,
} from '@/features/household/household';
import { INVITE_ROLES, ROLE_DETAILS, ROLE_LABELS, type InviteRole } from '@/features/household/permissions';
import { useFormat } from '@/features/settings/preferences';
import { useTheme } from '@/hooks/use-theme';

const expiry = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });

/**
 * Family > Caregivers (UX step 4): members with Owner, Co-parent and You; the owner invites,
 * revokes, removes and transfers; a co-parent can leave. Every change goes through the server.
 */
export function Caregivers() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const session = useSession();
  const members = useMembers() ?? [];
  const fmt = useFormat();
  const [invite, setInvite] = useState<PendingInvite | null>(null);
  const [busy, setBusy] = useState(false);

  const userId = session?.user.id;
  const me = members.find((m) => m.userId === userId) ?? null;
  const isOwner = !session || me?.role === 'owner'; // before sign-in, this phone's parent is the owner
  const others = members.filter((m) => m !== me && !(m.role === 'owner' && !session));
  const canInvite = isOwner; // the server decides whether a slot is left (household_full)

  const refresh = useCallback(() => {
    if (userId && canInvite) pendingInvite().then(setInvite, () => setInvite(null));
  }, [userId, canInvite]);
  useEffect(refresh, [refresh]);

  async function act(task: () => Promise<unknown>, failure: string) {
    setBusy(true);
    try {
      await task();
    } catch {
      Alert.alert(failure, 'Check your connection and try again.');
    } finally {
      setBusy(false);
      refresh();
    }
  }

  // One question: what they can do. The invite carries it, so they join with it (caregiver roles, R2).
  const pickRole = (title: string, onPick: (role: InviteRole) => void) =>
    Alert.alert(title, INVITE_ROLES.map((r) => `${ROLE_LABELS[r]}: ${ROLE_DETAILS[r]}`).join('\n'), [
      ...INVITE_ROLES.map((r) => ({ text: ROLE_LABELS[r], onPress: () => onPick(r) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const invitePress = () => {
    if (!session) return router.push('/account'); // sharing needs an account (UX step 2)
    pickRole('Invite as', (role) => act(() => createAndShareInvite(db, role), "Couldn't create an invite"));
  };

  const changeAccess = (m: Member) =>
    pickRole(`What can ${m.displayName} do?`, (role) => act(() => setMemberRole(db, m.id, role), "Couldn't change their access"));

  const remove = (m: Member) =>
    Alert.alert(`Remove ${m.displayName}?`, `Their logs stay in the family. ${m.displayName} will no longer see the family on their phone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => act(() => removeMember(db, m.id), "Couldn't remove them") },
    ]);

  const transfer = (m: Member) =>
    Alert.alert(`Make ${m.displayName} the owner?`, 'You become a co-parent. Only the owner can invite, remove caregivers and delete the family.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Transfer', onPress: () => act(() => transferOwnership(db, m.id), "Couldn't transfer ownership") },
    ]);

  // CG-3: an export first, since the family's logs leave this phone.
  const leave = () =>
    Alert.alert('Leave this family?', "Your logs stay with the family. Its logs will be removed from this phone, and you'll start fresh.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Export first', onPress: () => act(() => shareCsv(db, fmt), "Couldn't export") },
      { text: 'Leave', style: 'destructive', onPress: () => act(() => leaveHousehold(db), "Couldn't leave the family") },
    ]);

  // The board's People list: initials, name, and the role on the right.
  const person = (key: string, name: string, role: string, you: boolean) => (
    <View key={key} style={styles.person} accessible accessibilityLabel={`${name}, ${role}${you ? ', you' : ''}`}>
      <View style={[styles.initials, { backgroundColor: theme.selected }]}>
        <ThemedText type="subhead" style={styles.bold}>
          {initials(name) || 'Y'}
        </ThemedText>
      </View>
      <ThemedText type="headline" style={styles.grow} numberOfLines={1}>
        {name}
        {you && name !== 'You' ? ' (you)' : ''}
      </ThemedText>
      <ThemedText type="subhead" themeColor="textSecondary">
        {role}
      </ThemedText>
    </View>
  );
  const row = (m: Member, you: boolean) => person(m.id, m.displayName, ROLE_LABELS[m.role], you);

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      {me ? row(me, true) : person('you', 'You', isOwner ? ROLE_LABELS.owner : '', true)}
      {others.map((m) => (
        <View key={m.id} style={styles.member}>
          {row(m, false)}
          {isOwner && session && (
            <View style={styles.actions}>
              <Button label="Change access" variant="text" disabled={busy} onPress={() => changeAccess(m)} />
              <Button label="Make owner" variant="text" disabled={busy} onPress={() => transfer(m)} />
              <Button label="Remove" variant="text" disabled={busy} onPress={() => remove(m)} />
            </View>
          )}
        </View>
      ))}

      {canInvite &&
        (invite ? (
          <View style={styles.member}>
            <ThemedText type="body">Invite sent, expires {expiry(invite.expiresAt)}</ThemedText>
            <View style={styles.actions}>
              <Button label="Share again" variant="text" disabled={busy} onPress={() => act(() => shareInviteAgain(db, invite), "Couldn't share the invite")} />
              <Button label="Revoke" variant="text" disabled={busy} onPress={() => act(() => revokeInvite(invite.id), "Couldn't revoke the invite")} />
            </View>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Invite someone"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={invitePress}
            style={({ pressed }) => [styles.person, styles.invite, pressed && { opacity: 0.6 }]}>
            <View style={[styles.initials, { backgroundColor: theme.selected }]}>
              <Icon name="plus" size={18} color="link" />
            </View>
            <ThemedText type="headline" themeColor="link" style={styles.grow}>
              Invite someone
            </ThemedText>
            <Icon name="caretRight" size={16} color="textSecondary" />
          </Pressable>
        ))}

      {session && me && me.role !== 'owner' && <Button label="Leave family" variant="text" disabled={busy} onPress={leave} />}
      {members.length < 2 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="I have an invite code"
          onPress={() => router.push('/join')}
          style={({ pressed }) => [styles.person, styles.invite, pressed && { opacity: 0.6 }]}>
          <View style={[styles.initials, { backgroundColor: theme.selected }]}>
            <Icon name="users" size={18} color="link" />
          </View>
          <ThemedText type="headline" themeColor="link" style={styles.grow}>
            I have an invite code
          </ThemedText>
          <Icon name="caretRight" size={16} color="textSecondary" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing[16], borderRadius: Radius.lg, borderWidth: 1, gap: Spacing[12] },
  member: { gap: Spacing[4] },
  person: { flexDirection: 'row', alignItems: 'center', gap: Spacing[12] },
  invite: { minHeight: Size.touchMin },
  initials: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bold: { fontWeight: '600' },
  grow: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
