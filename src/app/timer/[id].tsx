import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { resolveLogTime } from '@/components/ui/time-chip';
import { Spacing, Type } from '@/constants/theme';
import { getEntry } from '@/db/repositories/entries';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { asBreastfeed, discardFeed, updateSegments, type Breastfeed } from '@/features/logging/breastfeed';
import {
  clockLabel,
  currentSide,
  elapsedMs,
  isPaused,
  pause,
  resume,
  sideMs,
  switchSide,
} from '@/features/logging/breastfeed-timer';
import { useStopFeed } from '@/features/logging/use-stop-feed';
import { durationLabel } from '@/features/timeline/describe';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

/** Full-screen active timer. Swiping down hides it; the timer keeps running and stays on Today. */
export default function TimerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const feed = asBreastfeed(useLiveQuery('entries', useCallback((db: SQLiteDatabase) => getEntry(db, id), [id])));

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]}>
      {feed && feed.endedAt === null ? (
        <RunningFeed feed={feed} />
      ) : (
        <View style={styles.ended}>
          <ThemedText type="title2">This feed has ended</ThemedText>
          <Button label="Close" variant="secondary" onPress={() => router.back()} />
        </View>
      )}
    </SafeAreaView>
  );
}

function RunningFeed({ feed }: { feed: Breastfeed }) {
  const db = useSQLiteContext();
  const now = useNow(1000);
  const child = useSelectedChild();
  const stop = useStopFeed();
  const segments = feed.details.segments;
  const paused = isPaused(segments);
  const side = currentSide(segments) === 'left' ? 'Left' : 'Right';
  const perSide = sideMs(segments, now);
  const elapsed = elapsedMs(segments, now);

  const change = (next: typeof segments) => {
    Haptics.selectionAsync();
    updateSegments(db, feed, next);
  };

  async function discard() {
    await discardFeed(db, feed);
    router.back();
  }

  return (
    <View style={styles.running}>
      <View style={styles.top}>
        <ThemedText type="headline" themeColor="textSecondary">
          {child?.name} · Breastfeeding{paused ? ' · Paused' : ''}
        </ThemedText>
        <ThemedText
          style={[Type.timer, styles.clock]}
          accessibilityRole="timer"
          accessibilityLabel={`${durationLabel(elapsed)} elapsed`}
          maxFontSizeMultiplier={1.4}>
          {clockLabel(elapsed)}
        </ThemedText>
        <View style={styles.sideRow} accessible accessibilityLabel={`Current side: ${side}`}>
          <ThemedText style={[Type.timer, styles.sideLetter]} themeColor="feed">
            {side.charAt(0)}
          </ThemedText>
          <ThemedText type="title2">{side}</ThemedText>
        </View>
        <ThemedText type="body" themeColor="textSecondary">
          Left {durationLabel(perSide.left)} · Right {durationLabel(perSide.right)}
        </ThemedText>
      </View>

      <View style={styles.buttons}>
        <Button
          label="Discard"
          variant="text"
          onPress={() =>
            Alert.alert('Discard this feed?', 'It will not be saved.', [
              { text: 'Keep timing', style: 'cancel' },
              { text: 'Discard', style: 'destructive', onPress: discard },
            ])
          }
        />
        <Button
          label={paused ? 'Resume' : 'Pause'}
          variant="secondary"
          onPress={() => change(paused ? resume(segments, resolveLogTime(null)) : pause(segments, resolveLogTime(null)))}
        />
        <Button label="Switch side" variant="secondary" onPress={() => change(switchSide(segments, resolveLogTime(null)))} />
        <Button label="Stop and save" onPress={() => stop(feed, router.back)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  running: { flex: 1, padding: Spacing[20], justifyContent: 'space-between' },
  top: { alignItems: 'center', gap: Spacing[12], paddingTop: Spacing[32] },
  clock: { fontSize: 80, lineHeight: 88, fontVariant: ['tabular-nums'] },
  sideRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing[8] },
  sideLetter: { fontSize: 64, lineHeight: 72 },
  buttons: { gap: Spacing[12] },
  ended: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing[16], padding: Spacing[20] },
});
