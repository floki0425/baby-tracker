import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { Alert, SectionList, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Stepper } from '@/components/ui/stepper';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Size, Spacing } from '@/constants/theme';
import { ensureHousehold } from '@/db/repositories/children';
import { householdBottlesSince } from '@/db/repositories/entries';
import { listStoredStash, setStashItem } from '@/db/repositories/stash';
import type { StashItem } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { stashTotals } from '@/features/logging/stash';
import { daysOfSupply, isPastLimit, supplyLabel, type StashLimits } from '@/features/logging/stash-alerts';
import { allowAlerts } from '@/features/logging/stash-notify';
import { setPreference, useFormat, usePreferences } from '@/features/settings/preferences';
import { summaryStart } from '@/features/summary/summary';
import { useNow } from '@/hooks/use-now';
import { usePermissions } from '@/features/household/use-permissions';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel } from '@/lib/time';

const PLACES: { location: StashItem['location']; title: string }[] = [
  { location: 'fridge', title: 'Fridge' },
  { location: 'freezer', title: 'Freezer' },
];

/** Milk stash: what is stored where, oldest first, to use or discard (the household's, not a child's). */
export default function MilkStashScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const now = useNow();
  const showUndo = useUndoToast();
  const fmt = useFormat();
  const prefs = usePreferences();
  const { canLog } = usePermissions();
  const limits: StashLimits = { fridgeDays: prefs.fridgeDays, freezerMonths: prefs.freezerMonths };
  const stored = useLiveQuery('stash_items', listStoredStash);
  const from = summaryStart(now, 8); // the last 7 whole days and today; changes only at midnight
  const bottles = useLiveQuery('entries', useCallback((d: SQLiteDatabase) => householdBottlesSince(d, from), [from]));

  if (!stored || !bottles) return null;
  const totals = stashTotals(stored);
  const supply = daysOfSupply(totals.fridge + totals.freezer, bottles, now);
  const sections = PLACES.map((p) => ({ ...p, data: stored.filter((s) => s.location === p.location) })).filter((s) => s.data.length);

  async function finish(item: StashItem, status: 'used' | 'discarded') {
    const { memberId } = await ensureHousehold(db);
    await setStashItem(db, item.id, { volumeMl: status === 'used' ? 0 : item.volumeMl, status }, memberId);
    showUndo(`${fmt.volume(item.volumeMl)} ${status}`, () => setStashItem(db, item.id, { volumeMl: item.volumeMl, status: 'stored' }, memberId));
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['left', 'right']}>
      <SectionList
        sections={sections}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <ThemedText type="headline">
              Fridge {fmt.volume(totals.fridge)} · Freezer {fmt.volume(totals.freezer)}
            </ThemedText>
            {stored.length > 0 && (
              <ThemedText type="subhead" themeColor="textSecondary">
                {supply === null
                  ? 'Log bottles of breast milk to see how long the stash lasts.'
                  : `${supplyLabel(supply)} of milk, at the last 7 days' breast-milk bottles.`}
              </ThemedText>
            )}
            <AgeAlerts limits={limits} />
          </View>
        }
        ListEmptyComponent={
          <ThemedText type="body" themeColor="textSecondary" style={styles.empty}>
            No milk stored. Pumps you add to the stash show here, oldest first.
          </ThemedText>
        }
        renderSectionHeader={({ section }) => (
          <ThemedText type="title3" accessibilityRole="header" style={[styles.section, { backgroundColor: theme.canvas }]}>
            {section.title}
          </ThemedText>
        )}
        renderItem={({ item }) => (
          <View style={[styles.row, { borderBottomColor: theme.border }]}>
            <View style={styles.rowText}>
              <ThemedText type="headline">{fmt.volume(item.volumeMl)}</ThemedText>
              <ThemedText type="subhead" themeColor="textSecondary">
                Pumped {agoLabel(item.pumpedAt, now)} ·{' '}
                {new Date(item.pumpedAt).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}
              </ThemedText>
              {isPastLimit(item, limits, now) && (
                <ThemedText type="subhead" themeColor="textSecondary">
                  Past your {item.location === 'fridge' ? `${limits.fridgeDays}-day` : `${limits.freezerMonths}-month`} limit
                </ThemedText>
              )}
            </View>
            {canLog && <Button label="Use" variant="secondary" onPress={() => finish(item, 'used')} />}
            {canLog && <Button label="Discard" variant="text" onPress={() => finish(item, 'discarded')} />}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const LIMITS = [
  { key: 'fridgeDays', label: 'Fridge', unit: 'days', max: 30 },
  { key: 'freezerMonths', label: 'Freezer', unit: 'months', max: 24 },
] as const;

/**
 * The parent's own age limits per place, off until they set one (PRD: no storage guidance from us).
 * Per phone, like other preferences: each phone schedules its own alerts.
 */
function AgeAlerts({ limits }: { limits: StashLimits }) {
  const theme = useTheme();

  async function toggle(key: keyof StashLimits, on: boolean) {
    if (!on) return setPreference(key, null);
    setPreference(key, 1); // starts at the smallest value, so it never reads as a recommendation
    if (!(await allowAlerts())) {
      Alert.alert('Notifications are off', 'Items past your limit are still marked here. To get an alert, allow notifications for BabyTrack in Settings.');
    }
  }

  return (
    <View style={[styles.alerts, { backgroundColor: theme.card }]}>
      <ThemedText type="headline" accessibilityRole="header">
        Age alerts
      </ThemedText>
      <ThemedText type="footnote" themeColor="textSecondary">
        Set your own limits; BabyTrack alerts you on the morning an item reaches one. Check storage guidance with your doctor.
      </ThemedText>
      {LIMITS.map((l) => {
        const value = limits[l.key];
        return (
          <View key={l.key}>
            <View style={styles.switchRow}>
              <ThemedText type="body" style={styles.label}>
                {l.label} limit
              </ThemedText>
              <Switch
                accessibilityLabel={`${l.label} age alert`}
                value={value !== null}
                onValueChange={(on) => toggle(l.key, on)}
                trackColor={{ true: theme.primary }}
              />
            </View>
            {value !== null && (
              <Stepper label={`${l.label} limit`} value={value} unit={value === 1 ? l.unit.slice(0, -1) : l.unit} step={1} min={1} max={l.max} onChange={(n) => setPreference(l.key, n)} />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingBottom: Spacing[64] },
  header: { padding: Spacing[16], gap: Spacing[8] },
  alerts: { padding: Spacing[16], borderRadius: Radius.lg, gap: Spacing[8] },
  switchRow: { minHeight: Size.input, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { flex: 1 },
  empty: { padding: Spacing[16] },
  section: { paddingHorizontal: Spacing[16], paddingTop: Spacing[16], paddingBottom: Spacing[8] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[8],
    paddingHorizontal: Spacing[16],
    paddingVertical: Spacing[8],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1 },
});
