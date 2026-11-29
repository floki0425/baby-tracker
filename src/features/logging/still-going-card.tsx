import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { resolveLogTime } from '@/components/ui/time-chip';
import { Radius, Spacing } from '@/constants/theme';
import { timerNoun, type Timer } from '@/features/logging/timers';
import { useStopTimer } from '@/features/logging/use-stop-timer';
import { useTheme } from '@/hooks/use-theme';
import { agoLabel } from '@/lib/time';

const OFFSETS = [5, 15, 30, 60];

// "Still going" hides the card until the app restarts, which is the next open the UX plan asks about.
const dismissed = new Set<string>();

/** QL-7: a timer past its threshold asks, in plain words, whether it's still running. */
export function StillGoingCard({ timer, now }: { timer: Timer; now: number }) {
  const theme = useTheme();
  const stop = useStopTimer();
  const [hidden, setHidden] = useState(dismissed.has(timer.id));
  const [pastOpen, setPastOpen] = useState(false);
  if (hidden) return null;

  const noun = timerNoun(timer);
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <ThemedText type="headline" accessibilityRole="header">
        Still going?
      </ThemedText>
      <ThemedText type="body" themeColor="textSecondary">
        This {noun} timer started {agoLabel(timer.startedAt, now)}.
      </ThemedText>
      <View style={styles.actions}>
        <Button
          label="Still going"
          variant="secondary"
          onPress={() => {
            dismissed.add(timer.id);
            setHidden(true);
          }}
        />
        <Button label="Stop now" variant="secondary" onPress={() => stop(timer)} />
        {pastOpen ? (
          <View style={styles.offsets}>
            {OFFSETS.filter((m) => now - m * 60_000 > timer.startedAt).map((m) => (
              <Chip
                key={m}
                label={m === 60 ? '1h ago' : `${m}m ago`}
                selected={false}
                a11y={`Stop ${m === 60 ? 'an hour' : `${m} minutes`} ago`}
                onPress={() => stop(timer, { at: resolveLogTime(null) - m * 60_000 })}
              />
            ))}
          </View>
        ) : (
          <Button label="Stop at a past time" variant="text" onPress={() => setPastOpen(true)} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing[16], gap: Spacing[8] },
  actions: { gap: Spacing[8] },
  offsets: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
