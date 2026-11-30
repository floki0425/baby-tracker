import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Chip } from '@/components/ui/chip';
import { DateField } from '@/components/ui/date-field';
import { Icon, type IconName } from '@/components/ui/icon';
import { Size, Spacing } from '@/constants/theme';
import { listEntries } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useSession } from '@/features/account/auth';
import { ChildHeader } from '@/features/children/child-header';
import { useSelectedChild } from '@/features/children/use-children';
import { initials, useMembers } from '@/features/household/household';
import { dayBounds, FILTERS, groupByDay } from '@/features/timeline/group';
import { TimelineRow } from '@/features/timeline/timeline-row';
import { useDeleteEntry } from '@/features/timeline/use-delete-entry';
import { usePermissions } from '@/features/household/use-permissions';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/time';
import { syncNow } from '@/sync/engine';

const PAGE = 200;

// The "+" menu: every log sheet, in the order of the Trackers screen.
const SHEETS = [
  { label: 'Feed', href: '/log/feed' },
  { label: 'Diaper', href: '/log/diaper' },
  { label: 'Sleep', href: '/log/sleep' },
  { label: 'Pump', href: '/log/pump' },
  { label: 'Growth', href: '/log/growth' },
  { label: 'Vaccination', href: '/log/vaccination' },
  { label: 'Milestone', href: '/log/milestone' },
  { label: 'Meal', href: '/log/meal' },
  { label: 'Potty', href: '/log/potty' },
] as const;

function openLogMenu() {
  const go = (i: number) => SHEETS[i] && router.push(SHEETS[i].href);
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Log', options: [...SHEETS.map((s) => s.label), 'Cancel'], cancelButtonIndex: SHEETS.length },
      go,
    );
  } else {
    // shortcut: Android alerts show 3 buttons at most; use a menu component for the Android release (item 30).
    Alert.alert('Log', undefined, [...SHEETS.map((s, i) => ({ text: s.label, onPress: () => go(i) })), { text: 'Cancel', style: 'cancel' as const }]);
  }
}

function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={24} color="link" />
    </Pressable>
  );
}

export default function TimelineScreen() {
  const theme = useTheme();
  const child = useSelectedChild();
  const now = useNow();
  const onDelete = useDeleteEntry();
  const { canLog, canEdit } = usePermissions();
  const members = useMembers() ?? [];
  const by = (id: string) => (members.length >= 2 ? initials(members.find((m) => m.id === id)?.displayName ?? '?') : undefined);
  const db = useSQLiteContext();
  const signedIn = !!useSession();
  const [refreshing, setRefreshing] = useState(false);
  // Kept in this screen's state, so the filter is remembered until the app restarts.
  const [filter, setFilter] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  // Jump to a date: entries up to the end of the chosen day, until "Back to today".
  const [picking, setPicking] = useState(false);
  const [until, setUntil] = useState<string | null>(null);
  const before = until ? dayBounds(until)[1] : null;
  const childId = child?.id;
  const types = FILTERS[filter].types;

  // A status card on Today opens this tracker's history: the Timeline with its filter on.
  // `at` changes on every tap, so the same card reapplies its filter; applied while rendering, once per tap.
  const { filter: asked, at } = useLocalSearchParams<{ filter?: string; at?: string }>();
  const [appliedAt, setAppliedAt] = useState<string>();
  if (at !== appliedAt) {
    setAppliedAt(at);
    const i = FILTERS.findIndex((f) => f.label === asked);
    if (i >= 0) {
      setFilter(i);
      setLimit(PAGE);
      setUntil(null);
    }
  }

  const entries = useLiveQuery(
    'entries',
    useCallback(
      (db: SQLiteDatabase) => (childId ? listEntries(db, childId, { limit, types, before }) : Promise.resolve([])),
      [childId, limit, types, before],
    ),
  );
  // shortcut: the oldest loaded day can be partial, so its totals may undercount until more loads.
  // After a jump, the always-present Today section would sit empty above the chosen day, so it goes.
  const sections = useMemo(() => groupByDay(entries ?? [], now).filter((s) => !until || s.data.length > 0), [entries, now, until]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <SectionList
        sections={sections}
        keyExtractor={(entry) => entry.id}
        stickySectionHeadersEnabled
        refreshControl={
          signedIn ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await syncNow(db);
                setRefreshing(false);
              }}
            />
          ) : undefined
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.topRow}>
              <View style={styles.grow}>
                <ChildHeader compact />
              </View>
              <HeaderButton icon="calendar" label="Jump to a date" onPress={() => setPicking((p) => !p)} />
              {canLog && <HeaderButton icon="plus" label="Log something" onPress={openLogMenu} />}
            </View>
            <ThemedText type="titleLarge" accessibilityRole="header">
              Timeline
            </ThemedText>
            {picking && (
              <DateField
                label="Show up to"
                value={until ?? toDateKey(new Date(now))}
                maximumDate={new Date(now)}
                onChange={(key) => {
                  setUntil(key === toDateKey(new Date(now)) ? null : key);
                  setLimit(PAGE);
                }}
              />
            )}
            {until && (
              <View style={styles.jumped}>
                <Chip
                  label="Back to today"
                  selected={false}
                  onPress={() => {
                    setUntil(null);
                    setPicking(false);
                  }}
                />
              </View>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              {FILTERS.map((f, i) => (
                <Chip
                  key={f.label}
                  label={f.label}
                  selected={i === filter}
                  a11y={`Show ${f.label.toLowerCase()}`}
                  onPress={() => {
                    setFilter(i);
                    setLimit(PAGE);
                  }}
                />
              ))}
            </ScrollView>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={[styles.dayHeader, { backgroundColor: theme.canvas, borderBottomColor: theme.border }]} accessibilityRole="header">
            <ThemedText type="headline">{section.title}</ThemedText>
            {section.totals ? (
              <ThemedText type="footnote" themeColor="textSecondary">
                {section.totals}
              </ThemedText>
            ) : null}
          </View>
        )}
        renderSectionFooter={({ section }) =>
          section.data.length === 0 ? (
            <ThemedText type="subhead" themeColor="textSecondary" style={styles.empty}>
              {filter === 0 ? 'Nothing logged yet today' : `No ${FILTERS[filter].label.toLowerCase()} logged yet today`}
            </ThemedText>
          ) : null
        }
        renderItem={({ item }) => <TimelineRow entry={item} onDelete={canEdit(item) ? onDelete : undefined} by={by(item.createdBy)} />}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (entries && entries.length >= limit) setLimit((l) => l + PAGE);
        }}
        contentContainerStyle={styles.list}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingBottom: Spacing[64] },
  header: { paddingHorizontal: Spacing[16], paddingTop: Spacing[8], gap: Spacing[12] },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  iconButton: { width: Size.touchMin, height: Size.touchMin, alignItems: 'center', justifyContent: 'center' },
  jumped: { flexDirection: 'row' },
  filters: { gap: Spacing[8], paddingBottom: Spacing[8] },
  dayHeader: { paddingHorizontal: Spacing[16], paddingTop: Spacing[16], paddingBottom: Spacing[8], borderBottomWidth: StyleSheet.hairlineWidth },
  empty: { paddingHorizontal: Spacing[16], paddingVertical: Spacing[16] },
});
