import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Size, Spacing, type ThemeColor } from '@/constants/theme';
import { MAX_CHILDREN } from '@/db/repositories/children';
import { useSession } from '@/features/account/auth';
import { useChildren } from '@/features/children/use-children';
import { Caregivers } from '@/features/household/caregivers';
import { usePermissions } from '@/features/household/use-permissions';
import { useTheme } from '@/hooks/use-theme';
import { ageLabel, toDateKey } from '@/lib/time';

export default function FamilyScreen() {
  const theme = useTheme();
  const { fullAccess } = usePermissions();
  const children = useChildren() ?? [];
  const session = useSession();
  const today = toDateKey(new Date());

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
                <View style={[styles.avatar, { backgroundColor: `${theme[child.colour as ThemeColor] ?? theme.primary}24` }]}>
                  <ThemedText type="headline" style={{ color: theme[child.colour as ThemeColor] ?? theme.primary }}>
                    {child.name.charAt(0).toUpperCase()}
                  </ThemedText>
                </View>
                <View style={styles.rowText}>
                  <ThemedText type="headline">{child.name}</ThemedText>
                  <ThemedText type="subhead" themeColor="textSecondary">
                    {age}
                  </ThemedText>
                </View>
                {fullAccess && (
                  <ThemedText type="body" themeColor="textSecondary">
                    Edit
                  </ThemedText>
                )}
              </Pressable>
            );
          })}
        </View>
        {fullAccess && children.length < MAX_CHILDREN && (
          <Button label="Add child" variant="secondary" onPress={() => router.push('/add-child')} />
        )}

        <ThemedText type="headline">Caregivers</ThemedText>
        <Caregivers />

        <ThemedText type="headline">Account</ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={session ? `Account: signed in as ${session.user.email ?? 'your Apple ID'}` : 'Back up and share with your partner'}
          onPress={() => router.push('/account')}
          style={({ pressed }) => [styles.list, styles.row, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
          <View style={styles.rowText}>
            <ThemedText type="headline">{session ? 'Signed in' : 'Back up and share with your partner'}</ThemedText>
            <ThemedText type="subhead" themeColor="textSecondary">
              {session ? (session.user.email ?? 'With your Apple ID') : 'Sign in with Apple or email'}
            </ThemedText>
          </View>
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
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], paddingBottom: Spacing[32], gap: Spacing[12] },
  list: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  row: { minHeight: Size.input + Spacing[16], flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[12] },
  avatar: { width: 40, height: 40, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1 },
});
