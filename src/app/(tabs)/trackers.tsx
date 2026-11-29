import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { listStoredStash } from '@/db/repositories/stash';
import { useLiveQuery } from '@/db/use-live-query';
import { stashTotals } from '@/features/logging/stash';
import { useTheme } from '@/hooks/use-theme';

export default function TrackersScreen() {
  const theme = useTheme();
  const stored = useLiveQuery('stash_items', listStoredStash);
  const totals = stashTotals(stored ?? []);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <ThemedText type="titleLarge" accessibilityRole="header">
          Trackers
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Milk stash, fridge ${totals.fridge} millilitres, freezer ${totals.freezer} millilitres`}
          onPress={() => router.push('/milk-stash')}
          style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.selected : theme.card }]}>
          <View style={[styles.badge, { backgroundColor: theme.pump }]} />
          <View style={styles.rowText}>
            <ThemedText type="headline">Milk stash</ThemedText>
            <ThemedText type="subhead" themeColor="textSecondary">
              Fridge {totals.fridge} ml · Freezer {totals.freezer} ml
            </ThemedText>
          </View>
        </Pressable>
        <ThemedText type="subhead" themeColor="textSecondary">
          Tracker history and the 7-day summary arrive in backlog items 10 and 11.
        </ThemedText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], gap: Spacing[12] },
  row: { minHeight: Size.input + Spacing[16], flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[12], borderRadius: Radius.lg },
  badge: { width: 36, height: 36, borderRadius: Radius.sm },
  rowText: { flex: 1 },
});
