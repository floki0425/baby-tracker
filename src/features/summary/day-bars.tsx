import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const CHART_HEIGHT = 96;

/**
 * A titled 7-day bar chart. The bars are drawn with Views; screen readers get the same numbers
 * as one label ("Mon 8, Tue 7, …"), since a bar's height means nothing read aloud.
 * `compact` fits 30 bars: no values above them, and a label on every 7th day counted back from today.
 */
export function DayBars<T extends { key: string; label: string }>({
  title,
  days,
  value,
  short,
  spoken,
  colour,
  note,
  compact = false,
}: {
  title: string;
  days: T[];
  value: (d: T) => number;
  short: (n: number) => string; // fits above a bar
  spoken: (n: number) => string;
  colour: string;
  note?: string;
  compact?: boolean;
}) {
  const theme = useTheme();
  const values = days.map(value);
  const max = Math.max(...values, 1);

  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <ThemedText type="headline" accessibilityRole="header">
        {title}
      </ThemedText>
      {note && (
        <ThemedText type="footnote" themeColor="textSecondary">
          {note}
        </ThemedText>
      )}
      <View
        style={[styles.chart, compact && styles.compact]}
        accessible
        accessibilityLabel={`${title}: ${days.map((d, i) => `${d.label} ${spoken(values[i])}`).join(', ')}`}>
        {days.map((d, i) => (
          <View key={d.key} style={styles.column}>
            {!compact && (
              <ThemedText type="caption" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
                {values[i] ? short(values[i]) : ''}
              </ThemedText>
            )}
            <View style={[styles.track, compact && styles.compactTrack]}>
              <View
                style={[
                  styles.bar,
                  { height: Math.max(values[i] ? 4 : 0, (values[i] / max) * CHART_HEIGHT), backgroundColor: colour },
                ]}
              />
            </View>
            <ThemedText
              type="caption"
              themeColor="textSecondary"
              // Not when compact: on web one line caps the label at its ~9px column, so "23" read "2…".
              numberOfLines={compact ? undefined : 1}
              maxFontSizeMultiplier={1.3}
              style={compact && styles.compactLabel}>
              {!compact || (days.length - 1 - i) % 7 === 0 ? d.label : ' '}
            </ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing[16], borderRadius: Radius.lg, gap: Spacing[8] },
  chart: { flexDirection: 'row', gap: Spacing[4], paddingTop: Spacing[4] },
  column: { flex: 1, alignItems: 'center', gap: Spacing[4] },
  track: { height: CHART_HEIGHT, width: '70%', justifyContent: 'flex-end' },
  compact: { gap: 1 },
  compactTrack: { width: '100%' },
  compactLabel: { width: 32, textAlign: 'center' }, // wider than its bar; overflows into the unlabelled neighbours
  bar: { borderTopLeftRadius: Radius.sm, borderTopRightRadius: Radius.sm },
});
