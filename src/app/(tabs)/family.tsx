import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { Radius, Size, Spacing } from '@/constants/theme';
import { MAX_CHILDREN } from '@/db/repositories/children';
import { useSession } from '@/features/account/auth';
import { ChildAvatar } from '@/features/children/child-avatar';
import { useChildren } from '@/features/children/use-children';
import { Caregivers } from '@/features/household/caregivers';
import { usePermissions } from '@/features/household/use-permissions';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel, ageLabel, toDateKey } from '@/lib/time';
import { useSyncStatus } from '@/sync/engine';

export default function FamilyScreen() {
  const theme = useTheme();
  const { fullAccess } = usePermissions();
  const children = useChildren() ?? [];
  const session = useSession();
  const today = toDateKey(new Date());
  const sync = useSyncStatus();
  const now = useNow();
  // A status, as on the board ("Last synced 2 min ago"), rather than a pitch; Account explains the rest.
  const backup = !session
    ? { title: 'On this phone only', detail: 'Sign in to back up and share with family.' }
    : sync.state === 'error'
      ? { title: "Couldn't back up just now", detail: 'BabyTrack will try again.' }
      : sync.state === 'syncing'
        ? { title: 'Backing up…', detail: session.user.email ?? 'With your Apple ID' }
        : sync.lastSyncedAt
          ? { title: 'Backed up', detail: `Last synced ${agoLabel(sync.lastSyncedAt, now).toLowerCase()}` }
          : { title: 'Waiting to back up', detail: session.user.email ?? 'With your Apple ID' };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="titleLarge" accessibilityRole="header">
          Family
        </ThemedText>

        <ThemedText type="headline">Children</ThemedText>
        <View style={[styles.list, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {children.map((child) => {
            const age = ageLabel(child.birthDate, today, child.dueDate);
            return (
              <Pressable
                key={child.id}
                accessibilityRole="button"
                accessibilityLabel={`${child.name}, ${age}${fullAccess ? '. Edit' : ''}`}
                disabled={!fullAccess}
                onPress={() => router.push({ pathname: '/child/[id]', params: { id: child.id } })}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.selected }]}>
                <ChildAvatar child={child} size={44} />
                <View style={styles.rowText}>
                  <ThemedText type="headline">{child.name}</ThemedText>
                  <ThemedText type="subhead" themeColor="textSecondary">
                    {age}
                  </ThemedText>
                </View>
                {fullAccess && <Icon name="caretRight" size={16} color="textSecondary" />}
              </Pressable>
            );
          })}
          {/* A row in the list, not a full-width button: adding a child happens once or twice ever. */}
          {fullAccess && children.length < MAX_CHILDREN && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add child"
              onPress={() => router.push('/add-child')}
              style={({ pressed }) => [styles.row, styles.divider, { borderTopColor: theme.border }, pressed && { backgroundColor: theme.selected }]}>
              <View style={[styles.addIcon, { backgroundColor: theme.selected }]}>
                <Icon name="plus" size={20} color="link" />
              </View>
              <ThemedText type="headline" themeColor="link" style={styles.rowText}>
                Add child
              </ThemedText>
            </Pressable>
          )}
        </View>

        <ThemedText type="headline">Caregivers</ThemedText>
        <Caregivers />

        <ThemedText type="headline">Backup and sync</ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${backup.title}. ${backup.detail}. Open account`}
          onPress={() => router.push('/account')}
          style={({ pressed }) => [styles.list, styles.row, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
          <View style={[styles.addIcon, { backgroundColor: theme.selected }]}>
            <Icon name={session && sync.state === 'ok' ? 'cloudCheck' : 'cloud'} size={22} color={session && sync.state === 'ok' ? 'diaper' : 'textSecondary'} />
          </View>
          <View style={styles.rowText}>
            <ThemedText type="headline">{backup.title}</ThemedText>
            <ThemedText type="subhead" themeColor="textSecondary">
              {backup.detail}
            </ThemedText>
          </View>
          <Icon name="caretRight" size={16} color="textSecondary" />
        </Pressable>

        <ThemedText type="headline">Settings</ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings: units, time format and appearance"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [styles.list, styles.row, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
          <View style={styles.rowText}>
            <ThemedText type="headline">Units, time and appearance</ThemedText>
            <ThemedText type="subhead" themeColor="textSecondary">
              For this phone only
            </ThemedText>
          </View>
          <Icon name="caretRight" size={16} color="textSecondary" />
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[20], paddingTop: Spacing[8], paddingBottom: Spacing[32], gap: Spacing[12] },
  list: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  row: { minHeight: Size.input + Spacing[16], flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[12] },
  rowText: { flex: 1 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  addIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
