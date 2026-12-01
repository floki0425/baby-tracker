import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Segmented } from '@/components/ui/segmented';
import { VolumeStepper } from '@/components/ui/volume-stepper';
import { resolveLogTime, TimeChip, TimeChoices, type LogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Size, Spacing } from '@/constants/theme';
import { getEntry, lastEntry, runningEntry } from '@/db/repositories/entries';
import type { Child, StashItem } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { clockLabel } from '@/features/logging/breastfeed-timer';
import { asPump, PUMP_AMOUNT, savePump, startPump, type Pump } from '@/features/logging/pump';
import { timerElapsed } from '@/features/logging/timers';
import { useFormat } from '@/features/settings/preferences';
import { durationLabel } from '@/features/timeline/describe';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { needsOldTimeConfirm } from '@/lib/time';

type Mode = 'timer' | 'amounts';
const MODES = [
  { value: 'timer', label: 'Start timer' },
  { value: 'amounts', label: 'Enter amounts' },
] as const;

/**
 * Pump sheet: start a timer, or enter amounts now. Opened with `finish` and `end`, it is the
 * amounts form that ends a running pump timer at that moment.
 */
export default function PumpSheet() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const child = useSelectedChild();
  const now = useNow(1000);
  const params = useLocalSearchParams<{ finish?: string; end?: string }>();
  const [stopping, setStopping] = useState<{ id: string; end: number } | null>(null);
  const finish = stopping ?? (params.finish ? { id: params.finish, end: Number(params.end) } : null);
  const childId = child?.id;
  const last = asPump(
    useLiveQuery('entries', useCallback((d: SQLiteDatabase) => (childId ? lastEntry(d, childId, ['pump']) : Promise.resolve(null)), [childId])),
  );
  const running = asPump(
    useLiveQuery('entries', useCallback((d: SQLiteDatabase) => (childId ? runningEntry(d, childId, 'pump') : Promise.resolve(null)), [childId])),
  );
  const finishId = finish?.id;
  const finishing = asPump(
    useLiveQuery('entries', useCallback((d: SQLiteDatabase) => (finishId ? getEntry(d, finishId) : Promise.resolve(null)), [finishId])),
  );
  const [chosen, setChosen] = useState<Mode | null>(null);
  const [time, setTime] = useState<LogTime>(null);
  const [timeOpen, setTimeOpen] = useState(false);

  if (!child) return null;
  // Remembers the last choice: a timed last session means the timer (UX plan, Pump sheet).
  const mode: Mode = chosen ?? (last && last.endedAt !== last.startedAt ? 'timer' : 'amounts');

  if (finish && finishing) {
    return (
      <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ThemedText type="title2" accessibilityRole="header">
          Pump for {child.name} · {durationLabel(Math.max(0, finish.end - finishing.startedAt))}
        </ThemedText>
        <AmountsForm child={child} last={last} running={finishing} at={() => finish.end} />
      </ScrollView>
    );
  }

  async function start() {
    if (!child) return;
    const entry = await startPump(db, child, resolveLogTime(null));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace({ pathname: '/timer/[id]', params: { id: entry.id } });
  }

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <ThemedText type="title2" accessibilityRole="header" style={styles.title}>
          Pump for {child.name}
        </ThemedText>
        {mode === 'amounts' && <TimeChip value={time} open={timeOpen} onToggle={() => setTimeOpen((o) => !o)} />}
      </View>
      {mode === 'amounts' && timeOpen && <TimeChoices value={time} onChange={setTime} />}
      <Segmented options={MODES} value={mode} onChange={setChosen} />

      {mode === 'timer' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={running ? `Stop pumping, ${clockLabel(timerElapsed(running, now))}` : 'Start pumping timer'}
          onPress={running ? () => setStopping({ id: running.id, end: resolveLogTime(null) }) : start}
          style={({ pressed }) => [styles.big, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
          <ThemedText type="title1">{running ? 'Stop' : 'Start pumping'}</ThemedText>
          {running && (
            <ThemedText type="headline" themeColor="textSecondary">
              Pumping {clockLabel(timerElapsed(running, now))}
            </ThemedText>
          )}
        </Pressable>
      ) : (
        <AmountsForm child={child} last={last} running={null} at={() => resolveLogTime(time)} />
      )}
    </ScrollView>
  );
}

function AmountsForm({ child, last, running, at }: { child: Child; last: Pump | null; running: Pump | null; at: () => number }) {
  const db = useSQLiteContext();
  const showUndo = useUndoToast();
  const fmt = useFormat();
  // Starts from the last session's amounts, so a usual pump is a tap on Save.
  const prev = last && last.endedAt !== null ? last.details : null;
  const [split, setSplit] = useState<'sides' | 'total'>(prev && prev.leftMl === null ? 'total' : 'sides');
  const [leftMl, setLeft] = useState(prev?.leftMl ?? 60);
  const [rightMl, setRight] = useState(prev?.rightMl ?? 60);
  const [totalMl, setTotal] = useState(prev?.totalMl || 120);
  const [toStash, setToStash] = useState(true);
  const [location, setLocation] = useState<StashItem['location']>('fridge');
  const [saving, setSaving] = useState(false);
  const theme = useTheme();

  async function save(when: number) {
    setSaving(true);
    try {
      const amounts = split === 'total' ? { totalMl } : { leftMl, rightMl };
      const undo = await savePump(db, { child, running, at: when, amounts, stash: toStash ? location : null });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.back();
      const ml = split === 'total' ? totalMl : leftMl + rightMl;
      showUndo(`Pump ${fmt.volume(ml)} saved${toStash && ml > 0 ? ` to the ${location}` : ''}`, undo);
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save the pump", 'Please try again.');
    }
  }

  function onSave() {
    const when = at();
    if (running || !needsOldTimeConfirm(when, resolveLogTime(null))) return save(when);
    Alert.alert('Log for over a week ago?', 'Check the date before saving.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: () => save(when) },
    ]);
  }

  const stepper = (label: string, value: number, onChange: (n: number) => void) => (
    <View style={styles.amount}>
      <ThemedText type="subhead" themeColor="textSecondary">
        {label}
      </ThemedText>
      <VolumeStepper label={label} ml={value} step={PUMP_AMOUNT.step} min={PUMP_AMOUNT.min} max={PUMP_AMOUNT.max} onChange={onChange} />
    </View>
  );

  return (
    <View style={styles.form}>
      <Segmented
        options={[
          { value: 'sides', label: 'Each side' },
          { value: 'total', label: 'Total' },
        ]}
        value={split}
        onChange={setSplit}
      />
      {split === 'sides' ? (
        <>
          {stepper('Left', leftMl, setLeft)}
          {stepper('Right', rightMl, setRight)}
        </>
      ) : (
        stepper('Total', totalMl, setTotal)
      )}

      <View style={[styles.switchRow, { borderColor: theme.border }]}>
        <ThemedText type="body" style={styles.label}>
          Add to stash
        </ThemedText>
        <Switch accessibilityLabel="Add to stash" value={toStash} onValueChange={setToStash} trackColor={{ true: theme.primary }} />
      </View>
      {toStash && (
        <View style={styles.chips} accessibilityLabel="Where it's stored">
          <Chip label="Fridge" selected={location === 'fridge'} onPress={() => setLocation('fridge')} />
          <Chip label="Freezer" selected={location === 'freezer'} onPress={() => setLocation('freezer')} />
        </View>
      )}
      <Button label="Save" onPress={onSave} disabled={saving} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[8] },
  title: { flex: 1, minWidth: '60%' },
  big: { minHeight: Size.quickLog, borderRadius: Radius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing[4] },
  form: { gap: Spacing[16] },
  amount: { gap: Spacing[4] },
  switchRow: { minHeight: Size.input, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
  label: { flexShrink: 1 },
});
