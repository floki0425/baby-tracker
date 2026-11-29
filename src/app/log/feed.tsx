import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import { TextField } from '@/components/ui/text-field';
import { resolveLogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Size, Spacing } from '@/constants/theme';
import { lastEntry } from '@/db/repositories/entries';
import type { Child, Side } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { asBreastfeed, logPastFeed, runningFeed, startFeed, stopFeed } from '@/features/logging/breastfeed';
import { currentSide } from '@/features/logging/breastfeed-timer';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel } from '@/lib/time';

const SIDES: { side: Side; label: string }[] = [
  { side: 'left', label: 'Left' },
  { side: 'right', label: 'Right' },
];

const openTimer = (id: string) => router.replace({ pathname: '/timer/[id]', params: { id } });

/** Feed sheet, breast part: tap a side to start the timer, or log a past feed. Bottle comes in item 7. */
export default function FeedSheet() {
  const theme = useTheme();
  const child = useSelectedChild();
  const now = useNow();
  const [pastOpen, setPastOpen] = useState(false);
  const childId = child?.id;
  const last = asBreastfeed(
    useLiveQuery(
      'entries',
      useCallback((db: SQLiteDatabase) => (childId ? lastEntry(db, childId, ['breastfeed']) : Promise.resolve(null)), [childId]),
    ),
  );
  const db = useSQLiteContext();

  if (!child) return null;

  async function onSide(side: Side) {
    if (!child) return;
    const running = await runningFeed(db, child.id);
    if (!running) {
      const entry = await startFeed(db, child, side, resolveLogTime(null));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return openTimer(entry.id);
    }
    // One timer per type per child (PRD AC-4).
    Alert.alert('A feed is already running', `Started ${agoLabel(running.startedAt, resolveLogTime(null))}.`, [
      { text: 'Keep current', onPress: () => openTimer(running.id) },
      {
        text: 'Stop it and start new',
        onPress: async () => {
          await stopFeed(db, running, resolveLogTime(null));
          const entry = await startFeed(db, child, side, resolveLogTime(null));
          openTimer(entry.id);
        },
      },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ThemedText type="title2" accessibilityRole="header">
        Feed for {child.name}
      </ThemedText>
      {last && (
        <ThemedText type="body" themeColor="textSecondary">
          Last: {currentSide(last.details.segments) === 'left' ? 'Left' : 'Right'}, {agoLabel(last.startedAt, now)}
        </ThemedText>
      )}

      <View style={styles.sides}>
        {SIDES.map(({ side, label }) => (
          <Pressable
            key={side}
            accessibilityRole="button"
            accessibilityLabel={`Start feeding on the ${label.toLowerCase()} for ${child.name}`}
            onPress={() => onSide(side)}
            style={({ pressed }) => [styles.side, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.feed }]}>
            <ThemedText type="title1">{label.charAt(0)}</ThemedText>
            <ThemedText type="headline">{label}</ThemedText>
          </Pressable>
        ))}
      </View>

      {pastOpen ? (
        <PastFeedForm child={child} />
      ) : (
        <Button label="Log a past feed" variant="text" onPress={() => setPastOpen(true)} />
      )}
    </ScrollView>
  );
}

const minutes = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : text.trim() === '' ? 0 : NaN);

function PastFeedForm({ child }: { child: Child }) {
  const db = useSQLiteContext();
  const now = useNow();
  const showUndo = useUndoToast();
  const [startedAt, setStartedAt] = useState(now - 30 * 60_000);
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const l = minutes(left);
    const r = minutes(right);
    const problem =
      Number.isNaN(l) || Number.isNaN(r) || l > 240 || r > 240
        ? 'Enter whole minutes, up to 240 per side.'
        : l + r === 0
          ? 'Enter minutes for at least one side.'
          : startedAt + (l + r) * 60_000 > resolveLogTime(null)
            ? "That feed would end in the future. Choose an earlier start."
            : null;
    setError(problem);
    if (problem) return;
    const undo = await logPastFeed(db, child, startedAt, l, r);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
    showUndo(`Feed logged for ${child.name}`, undo);
  }

  return (
    <View style={styles.past}>
      <DateTimeField label="Started" value={new Date(startedAt)} maximumDate={new Date(now)} onChange={(d) => setStartedAt(d.getTime())} />
      <View style={styles.minutes}>
        <View style={styles.minute}>
          <TextField label="Minutes left" value={left} onChangeText={setLeft} keyboardType="number-pad" maxLength={3} />
        </View>
        <View style={styles.minute}>
          <TextField label="Minutes right" value={right} onChangeText={setRight} keyboardType="number-pad" maxLength={3} />
        </View>
      </View>
      {error && (
        <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <Button label="Save" onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  sides: { flexDirection: 'row', gap: Spacing[12] },
  side: {
    flex: 1,
    minHeight: Size.quickLog,
    borderRadius: Radius.lg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[4],
  },
  past: { gap: Spacing[12] },
  minutes: { flexDirection: 'row', gap: Spacing[12] },
  minute: { flex: 1 },
});
