import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TrackerBadge } from '@/components/ui/tracker-badge';
import { Radius, Spacing } from '@/constants/theme';
import { clockLabel } from '@/features/logging/breastfeed-timer';
import { timerElapsed, timerLabel, type Timer } from '@/features/logging/timers';
import { useStopTimer } from '@/features/logging/use-stop-timer';
import { useFormat } from '@/features/settings/preferences';
import { TRACKER } from '@/features/timeline/describe';
import { useNow } from '@/hooks/use-now';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/time';

/** Timer card on Today: the peach tint makes a running timer stand out; tap to open, Stop to finish. */
/** `canStop` is false for a caregiver who may not change this timer (caregiver roles). */
export function TimerCard({ timer, canStop = true }: { timer: Timer; canStop?: boolean }) {
  const theme = useTheme();
  const large = useLargeText();
  const now = useNow(1000); // ticks here only, so the rest of Today doesn't re-render every second
  const stop = useStopTimer();
  const label = timerLabel(timer);
  const clock = clockLabel(timerElapsed(timer, now));
  const fmt = useFormat();
  // After midnight, say which day it started ("Started Sat 19:08").
  const day = toDateKey(new Date(timer.startedAt)) === toDateKey(new Date(now)) ? '' : `${new Date(timer.startedAt).toLocaleDateString([], { weekday: 'short' })} `;
  const started = `Started ${day}${fmt.time(timer.startedAt)}`;

  return (
    <View style={[styles.card, large && styles.stacked, { backgroundColor: theme.activity }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${clock}, ${started.toLowerCase()}. Open timer`}
        onPress={() => router.push({ pathname: '/timer/[id]', params: { id: timer.id } })}
        style={[styles.text, large && styles.fit]}>
        <View style={styles.label}>
          <TrackerBadge tracker={TRACKER[timer.type]} size={28} round />
          <ThemedText type="headline">{label}</ThemedText>
        </View>
        <ThemedText type="title1" style={styles.clock}>
          {clock}
        </ThemedText>
        <ThemedText type="subhead" themeColor="textSecondary">
          {started}
        </ThemedText>
      </Pressable>
      {canStop && <Button label="Stop" onPress={() => stop(timer)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[16], borderRadius: Radius.lg },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  text: { flex: 1, gap: Spacing[4] },
  label: { flexDirection: 'row', alignItems: 'center', gap: Spacing[8] },
  fit: { flex: 0 },
  clock: { fontVariant: ['tabular-nums'] },
});
