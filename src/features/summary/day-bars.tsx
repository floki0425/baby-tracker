import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import type { SummaryDay } from '@/features/summary/summary';
import { useTheme } from '@/hooks/use-theme';

const CHART_HEIGHT = 96;

/**
 * A titled 7-day bar chart. The bars are drawn with Views; screen readers get the same numbers
 * as one label ("Mon 8, Tue 7, …"), since a bar's height means nothing read aloud.
 */
export function DayBars({
  title,
  days,
  value,
  short,
  spoken,
  colour,
  note,
}: {
  title: string;
  days: SummaryDay[];
  value: (d: SummaryDay) => number;
  short: (n: number) => string; // fits above a bar
  spoken: (n: number) => string;
  colour: string;
  note?: string;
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
        style={styles.chart}
        accessible
        accessibilityLabel={`${title}: ${days.map((d, i) => `${d.label} ${spoken(values[i])}`).join(', ')}`}>
        {days.map((d, i) => (
          <View key={d.key} style={styles.column}>
            <ThemedText type="caption" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
              {values[i] ? short(values[i]) : ''}
            </ThemedText>
            <View style={styles.track}>
              <View
                style={[
                  styles.bar,
                  { height: Math.max(values[i] ? 4 : 0, (values[i] / max) * CHART_HEIGHT), backgroundColor: colour },
                ]}
              />
            </View>
            <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {d.label}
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
  bar: { borderTopLeftRadius: Radius.sm, borderTopRightRadius: Radius.sm },
});
