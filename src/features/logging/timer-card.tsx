import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import type { Breastfeed } from '@/features/logging/breastfeed';
import { clockLabel, currentSide, elapsedMs, isPaused } from '@/features/logging/breastfeed-timer';
import { useStopFeed } from '@/features/logging/use-stop-feed';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

/** Phase 3 timer card on Today: tinted so a running timer stands out; tap to open, Stop to finish. */
export function FeedTimerCard({ feed }: { feed: Breastfeed }) {
  const theme = useTheme();
  const now = useNow(1000); // ticks here only, so the rest of Today doesn't re-render every second
  const segments = feed.details.segments;
  const label = `Feeding (${currentSide(segments) === 'left' ? 'Left' : 'Right'})${isPaused(segments) ? ', paused' : ''}`;
  const open = () => router.push({ pathname: '/timer/[id]', params: { id: feed.id } });
  const stop = useStopFeed();

  return (
    <View style={[styles.card, { backgroundColor: theme.selected, borderColor: theme.primary }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${clockLabel(elapsedMs(segments, now))}. Open timer`}
        onPress={open}
        style={styles.text}>
        <ThemedText type="headline">{label}</ThemedText>
        <ThemedText type="title1" style={styles.clock}>
          {clockLabel(elapsedMs(segments, now))}
        </ThemedText>
      </Pressable>
      <Button label="Stop" onPress={() => stop(feed)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[16], borderRadius: Radius.lg, borderWidth: 2 },
  text: { flex: 1, gap: Spacing[4] },
  clock: { fontVariant: ['tabular-nums'] },
});
