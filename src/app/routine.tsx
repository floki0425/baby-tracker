import * as Haptics from 'expo-haptics';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/ui/text-field';
import { Radius, Size, Spacing } from '@/constants/theme';
import { setRoutine } from '@/db/repositories/children';
import { entriesSince } from '@/db/repositories/entries';
import type { Child } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { usePermissions } from '@/features/household/use-permissions';
import { cleanRoutine, DEFAULT_ROUTINE, routineItems, ticked, toggleRoutineItem } from '@/features/logging/toddler';
import { useFormat } from '@/features/settings/preferences';
import { dayBounds } from '@/features/timeline/group';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/time';

/**
 * A child's daily routine (PRD section 5, R3): today's checklist, ticked off as the day goes.
 * Each tick is a routine entry, so it shows on the Timeline and syncs like any log. One routine
 * per child is free; more routines are Toddler Plus (later).
 */
export default function RoutineScreen() {
  const child = useSelectedChild();
  const [editing, setEditing] = useState(false);
  if (!child) return null;
  return editing ? <EditRoutine child={child} done={() => setEditing(false)} /> : <Today child={child} edit={() => setEditing(true)} />;
}

function Today({ child, edit }: { child: Child; edit: () => void }) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const fmt = useFormat();
  const now = useNow();
  const { canLog, fullAccess } = usePermissions();
  const [from, to] = dayBounds(toDateKey(new Date(now))); // changes only at midnight
  const entries = useLiveQuery(
    'entries',
    useCallback((d: SQLiteDatabase) => entriesSince(d, child.id, from), [child.id, from]),
  );
  if (!entries) return null;
  const ticks = ticked(entries.filter((e) => e.startedAt >= from && e.startedAt < to));
  const items = routineItems(child);

  async function toggle(item: string) {
    Haptics.selectionAsync();
    try {
      await toggleRoutineItem(db, child, item, ticks.get(item));
    } catch {
      Alert.alert("Couldn't save", 'Please try again.');
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <ThemedText type="subhead" themeColor="textSecondary">
        {child.name}&apos;s day. {ticks.size} of {items.length} done. It starts fresh tomorrow.
      </ThemedText>
      <View style={[styles.list, { backgroundColor: theme.card }]}>
        {items.map((item) => {
          const tick = ticks.get(item);
          return (
            <Pressable
              key={item}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!tick, disabled: !canLog }}
              accessibilityLabel={tick ? `${item}, done at ${fmt.time(tick.startedAt)}` : item}
              disabled={!canLog}
              onPress={() => toggle(item)}
              style={({ pressed }) => [styles.row, { borderBottomColor: theme.border }, pressed && { backgroundColor: theme.selected }]}>
              <View style={[styles.box, { borderColor: theme.routine, backgroundColor: tick ? theme.routine : 'transparent' }]}>
                {tick && <Icon name="check" size={18} color="textOnPrimary" />}
              </View>
              <ThemedText type="body" style={styles.item}>
                {item}
              </ThemedText>
              {tick && (
                <ThemedText type="subhead" themeColor="textSecondary">
                  {fmt.time(tick.startedAt)}
                </ThemedText>
              )}
            </Pressable>
          );
        })}
      </View>
      {fullAccess && <Button label="Edit routine" variant="secondary" onPress={edit} />}
    </ScrollView>
  );
}

function EditRoutine({ child, done }: { child: Child; done: () => void }) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [items, setItems] = useState(() => [...routineItems(child)]);
  const set = (i: number, text: string) => setItems((list) => list.map((x, j) => (j === i ? text : x)));

  async function save(next: string[] | null) {
    try {
      await setRoutine(db, child.id, next);
      done();
    } catch {
      Alert.alert("Couldn't save the routine", 'Please try again.');
    }
  }

  const cleaned = cleanRoutine(items);
  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
      <ThemedText type="subhead" themeColor="textSecondary">
        Today&apos;s ticks stay as they are. Renamed items start unticked.
      </ThemedText>
      {items.map((item, i) => (
        <View key={i} style={styles.editRow}>
          <View style={styles.item}>
            <TextField label={`Item ${i + 1}`} value={item} onChangeText={(t) => set(i, t)} maxLength={40} />
          </View>
          <Button label="Remove" variant="text" onPress={() => setItems((list) => list.filter((_, j) => j !== i))} />
        </View>
      ))}
      {items.length < 15 && <Button label="Add item" variant="secondary" onPress={() => setItems((list) => [...list, ''])} />}
      <Button label="Save" disabled={cleaned.length === 0} onPress={() => save(cleaned)} />
      <Button label="Use the example routine" variant="text" onPress={() => save(null)} />
      <Button label="Cancel" variant="text" onPress={done} />
      <ThemedText type="footnote" themeColor="textSecondary">
        The example is {DEFAULT_ROUTINE.join(', ').toLowerCase()}.
      </ThemedText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[16], gap: Spacing[12] },
  list: { borderRadius: Radius.lg, overflow: 'hidden' },
  row: {
    minHeight: Size.input,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[12],
    paddingHorizontal: Spacing[16],
    paddingVertical: Spacing[8],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  box: { width: 28, height: 28, borderRadius: Radius.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  item: { flex: 1 },
  editRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing[8] },
});
