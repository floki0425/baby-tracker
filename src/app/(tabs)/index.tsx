import { Redirect, router } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { QuickLogButton } from '@/components/ui/quick-log-button';
import { StatusCard } from '@/components/ui/status-card';
import { Spacing } from '@/constants/theme';
import { lastEntry } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useChildren, useSelectedChild } from '@/features/children/use-children';
import { diaperLabel } from '@/features/logging/diaper';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { ageLabel, agoLabel, toDateKey } from '@/lib/time';

export default function TodayScreen() {
  const theme = useTheme();
  const children = useChildren();
  const child = useSelectedChild();
  const now = useNow();
  const childId = child?.id;
  const lastDiaper = useLiveQuery(
    'entries',
    useCallback((db: SQLiteDatabase) => (childId ? lastEntry(db, childId, 'diaper') : Promise.resolve(null)), [childId]),
  );

  if (!children) return null;
  if (!child) return <Redirect href="/add-child" />;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <ThemedText type="titleLarge" accessibilityRole="header">
            {child.name}
          </ThemedText>
          <ThemedText type="headline" themeColor="textSecondary">
            {ageLabel(child.birthDate, toDateKey(new Date(now)), child.dueDate)}
          </ThemedText>
        </View>

        <View style={styles.row}>
          <StatusCard
            title="Diaper"
            tracker="diaper"
            value={lastDiaper ? agoLabel(lastDiaper.startedAt, now) : 'No diapers yet'}
            detail={lastDiaper?.type === 'diaper' ? diaperLabel(lastDiaper.details.kind) : undefined}
          />
        </View>

        <View style={styles.grid}>
          <QuickLogButton
            label="Diaper"
            tracker="diaper"
            a11y={`Log a diaper for ${child.name}`}
            onPress={() => router.push('/log/diaper')}
          />
        </View>

        <ThemedText type="subhead" themeColor="textSecondary">
          Feed, sleep and pump arrive in backlog items 6 to 9.
        </ThemedText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], paddingBottom: Spacing[32], gap: Spacing[16] },
  row: { flexDirection: 'row', gap: Spacing[12] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
});
