import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DateTimeField } from '@/components/ui/date-time-field';
import { resolveLogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Size, Spacing } from '@/constants/theme';
import { runningEntry } from '@/db/repositories/entries';
import type { Child } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { clockLabel } from '@/features/logging/breastfeed-timer';
import { asSleep, logPastSleep, pastSleepError, SLEEP_LABELS, sleepLabel, startSleep, type SleepLabel } from '@/features/logging/sleep';
import { timerElapsed } from '@/features/logging/timers';
import { useStopTimer } from '@/features/logging/use-stop-timer';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { needsOldTimeConfirm } from '@/lib/time';

/** Sleep sheet: one big Start sleep, or Stop while a sleep runs; or log a past sleep. */
export default function SleepSheet() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const child = useSelectedChild();
  const now = useNow(1000);
  const stop = useStopTimer();
  const [pastOpen, setPastOpen] = useState(false);
  const childId = child?.id;
  const running = asSleep(
    useLiveQuery(
      'entries',
      useCallback((d: SQLiteDatabase) => (childId ? runningEntry(d, childId, 'sleep') : Promise.resolve(null)), [childId]),
    ),
  );

  if (!child) return null;

  async function start() {
    if (!child) return;
    const entry = await startSleep(db, child, resolveLogTime(null));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace({ pathname: '/timer/[id]', params: { id: entry.id } });
  }

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ThemedText type="title2" accessibilityRole="header">
        Sleep for {child.name}
      </ThemedText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={running ? `Stop sleep for ${child.name}, asleep ${clockLabel(timerElapsed(running, now))}` : `Start sleep for ${child.name}`}
        onPress={running ? () => stop(running, { after: router.back }) : start}
        style={({ pressed }) => [styles.big, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
        <ThemedText type="title1">{running ? 'Stop' : 'Start sleep'}</ThemedText>
        {running && (
          <ThemedText type="headline" themeColor="textSecondary">
            Asleep {clockLabel(timerElapsed(running, now))}
          </ThemedText>
        )}
      </Pressable>

      {pastOpen ? (
        <PastSleepForm child={child} />
      ) : (
        <Button label="Log a past sleep" variant="text" onPress={() => setPastOpen(true)} />
      )}
    </ScrollView>
  );
}

function PastSleepForm({ child }: { child: Child }) {
  const db = useSQLiteContext();
  const now = useNow();
  const showUndo = useUndoToast();
  const [startedAt, setStartedAt] = useState(now - 90 * 60_000);
  const [endedAt, setEndedAt] = useState(now);
  // Follows the start time until the parent picks one (UX plan: labelled automatically, changeable).
  const [picked, setPicked] = useState<SleepLabel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const label = picked ?? sleepLabel(startedAt);

  async function save() {
    const problem = pastSleepError(startedAt, endedAt, resolveLogTime(null));
    setError(problem);
    if (problem) return;
    const undo = await logPastSleep(db, child, startedAt, endedAt, label);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
    showUndo(`Sleep logged for ${child.name}`, undo);
  }

  function onSave() {
    if (!needsOldTimeConfirm(startedAt, resolveLogTime(null))) return save();
    Alert.alert('Log for over a week ago?', 'Check the date before saving.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: save },
    ]);
  }

  return (
    <View style={styles.past}>
      <DateTimeField label="Fell asleep" value={new Date(startedAt)} maximumDate={new Date(now)} onChange={(d) => setStartedAt(d.getTime())} />
      <DateTimeField label="Woke up" value={new Date(endedAt)} maximumDate={new Date(now)} onChange={(d) => setEndedAt(d.getTime())} />
      <View style={styles.chips} accessibilityLabel="Nap or night">
        {SLEEP_LABELS.map((l) => (
          <Chip key={l.label} label={l.text} selected={label === l.label} onPress={() => setPicked(l.label)} />
        ))}
      </View>
      {error && (
        <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <Button label="Save" onPress={onSave} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  big: { minHeight: Size.quickLog, borderRadius: Radius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing[4] },
  past: { gap: Spacing[12] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
