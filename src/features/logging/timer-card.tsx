import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { clockLabel } from '@/features/logging/breastfeed-timer';
import { timerElapsed, timerLabel, type Timer } from '@/features/logging/timers';
import { useStopTimer } from '@/features/logging/use-stop-timer';
import { useNow } from '@/hooks/use-now';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';

/** Phase 3 timer card on Today: tinted so a running timer stands out; tap to open, Stop to finish. */
/** `canStop` is false for a caregiver who may not change this timer (caregiver roles). */
export function TimerCard({ timer, canStop = true }: { timer: Timer; canStop?: boolean }) {
  const theme = useTheme();
  const large = useLargeText();
  const now = useNow(1000); // ticks here only, so the rest of Today doesn't re-render every second
  const stop = useStopTimer();
  const label = timerLabel(timer);
  const clock = clockLabel(timerElapsed(timer, now));

  return (
    <View style={[styles.card, large && styles.stacked, { backgroundColor: theme.selected, borderColor: theme.primary }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${clock}. Open timer`}
        onPress={() => router.push({ pathname: '/timer/[id]', params: { id: timer.id } })}
        style={[styles.text, large && styles.fit]}>
        <ThemedText type="headline">{label}</ThemedText>
        <ThemedText type="title1" style={styles.clock}>
          {clock}
        </ThemedText>
      </Pressable>
      {canStop && <Button label="Stop" onPress={() => stop(timer)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[16], borderRadius: Radius.lg, borderWidth: 2 },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  text: { flex: 1, gap: Spacing[4] },
  fit: { flex: 0 },
  clock: { fontVariant: ['tabular-nums'] },
});
