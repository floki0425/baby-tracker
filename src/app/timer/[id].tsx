import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { resolveLogTime } from '@/components/ui/time-chip';
import { Spacing, Type } from '@/constants/theme';
import { getEntry } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { updateSegments, type Breastfeed } from '@/features/logging/breastfeed';
import { clockLabel, currentSide, isPaused, pause, resume, sideMs, switchSide } from '@/features/logging/breastfeed-timer';
import { asTimer, discardTimer, timerElapsed, timerNoun, type Timer } from '@/features/logging/timers';
import { useStopTimer } from '@/features/logging/use-stop-timer';
import { Wimi } from '@/features/mascot/wimi';
import { durationLabel } from '@/features/timeline/describe';
import { useNow } from '@/hooks/use-now';
import { usePermissions } from '@/features/household/use-permissions';
import { useTheme } from '@/hooks/use-theme';

/** Full-screen active timer. Swiping down hides it; the timer keeps running and stays on Today. */
export default function TimerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const entry = useLiveQuery('entries', useCallback((db: SQLiteDatabase) => getEntry(db, id), [id]));
  const timer = asTimer(entry);
  const { canEdit } = usePermissions();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]}>
      {timer ? (
        <RunningTimer timer={timer} canChange={canEdit(timer)} />
      ) : entry !== undefined ? (
        <View style={styles.ended}>
          <ThemedText type="title2">This timer has ended</ThemedText>
          <Button label="Close" variant="secondary" onPress={() => router.back()} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** `canChange` is false for a caregiver who may not change this timer: it is shown, not controlled. */
function RunningTimer({ timer, canChange }: { timer: Timer; canChange: boolean }) {
  const db = useSQLiteContext();
  const now = useNow(1000);
  const child = useSelectedChild();
  const stop = useStopTimer();
  const elapsed = timerElapsed(timer, now);
  const noun = timerNoun(timer);
  const paused = timer.type === 'breastfeed' && isPaused(timer.details.segments);
  const kind = timer.type === 'breastfeed' ? 'Breastfeeding' : timer.type === 'pump' ? 'Pumping' : timer.details.label === 'night' ? 'Night sleep' : 'Nap';

  async function discard() {
    await discardTimer(db, timer);
    router.back();
  }

  return (
    <ScrollView contentContainerStyle={styles.running}>
      <View style={styles.top}>
        {timer.type !== 'pump' && <Wimi mood={timer.type === 'sleep' ? 'sleepy' : 'feeding'} size={88} />}
        <ThemedText type="headline" themeColor="textSecondary">
          {child?.name} · {kind}
          {paused ? ' · Paused' : ''}
        </ThemedText>
        <ThemedText
          style={[Type.timer, styles.clock]}
          accessibilityRole="timer"
          accessibilityLabel={`${durationLabel(elapsed)} elapsed`}
          maxFontSizeMultiplier={1.4}>
          {clockLabel(elapsed)}
        </ThemedText>
        {timer.type === 'breastfeed' && <FeedSides feed={timer} now={now} />}
      </View>

      {canChange && (
      <View style={styles.buttons}>
        <Button
          label="Discard"
          variant="text"
          onPress={() =>
            Alert.alert(`Discard this ${noun}?`, 'It will not be saved.', [
              { text: 'Keep timing', style: 'cancel' },
              { text: 'Discard', style: 'destructive', onPress: discard },
            ])
          }
        />
        {timer.type === 'breastfeed' && <FeedButtons feed={timer} />}
        <Button label="Stop and save" onPress={() => stop(timer, { after: router.back })} />
      </View>
      )}
    </ScrollView>
  );
}

function FeedSides({ feed, now }: { feed: Breastfeed; now: number }) {
  const side = currentSide(feed.details.segments) === 'left' ? 'Left' : 'Right';
  const perSide = sideMs(feed.details.segments, now);
  return (
    <>
      <View style={styles.sideRow} accessible accessibilityLabel={`Current side: ${side}`}>
        <ThemedText style={[Type.timer, styles.sideLetter]} themeColor="feed" maxFontSizeMultiplier={1.4}>
          {side.charAt(0)}
        </ThemedText>
        <ThemedText type="title2">{side}</ThemedText>
      </View>
      <ThemedText type="body" themeColor="textSecondary">
        Left {durationLabel(perSide.left)} · Right {durationLabel(perSide.right)}
      </ThemedText>
    </>
  );
}

function FeedButtons({ feed }: { feed: Breastfeed }) {
  const db = useSQLiteContext();
  const segments = feed.details.segments;
  const paused = isPaused(segments);
  const change = (next: typeof segments) => {
    Haptics.selectionAsync();
    updateSegments(db, feed, next);
  };
  return (
    <>
      <Button
        label={paused ? 'Resume' : 'Pause'}
        variant="secondary"
        onPress={() => change(paused ? resume(segments, resolveLogTime(null)) : pause(segments, resolveLogTime(null)))}
      />
      <Button label="Switch side" variant="secondary" onPress={() => change(switchSide(segments, resolveLogTime(null)))} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  running: { flexGrow: 1, padding: Spacing[20], justifyContent: 'space-between' },
  top: { alignItems: 'center', gap: Spacing[12], paddingTop: Spacing[32] },
  clock: { fontSize: 80, lineHeight: 88, fontVariant: ['tabular-nums'] },
  sideRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing[8] },
  sideLetter: { fontSize: 64, lineHeight: 72 },
  buttons: { gap: Spacing[12] },
  ended: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing[16], padding: Spacing[20] },
});
