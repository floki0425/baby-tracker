import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Segmented } from '@/components/ui/segmented';
import { Radius, Spacing } from '@/constants/theme';
import type { Entry } from '@/db/types';
import type { GrowthKey } from '@/features/records/records';
import { useFormat } from '@/features/settings/preferences';
import { useTheme } from '@/hooks/use-theme';

const HEIGHT = 160;
const DOT = 10;
const OPTIONS = [
  { value: 'weightG', label: 'Weight' },
  { value: 'lengthMm', label: 'Length' },
  { value: 'headMm', label: 'Head' },
] as const;
const NAMES: Record<GrowthKey, string> = { weightG: 'weight', lengthMm: 'length', headMm: 'head circumference' };

const day = (ms: number) => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });

/**
 * The child's own measurements over time, as dots. No percentile curves: those wait for a
 * verified, licensed WHO/CDC source (PRD D10). Screen readers get the values as a list.
 */
export function GrowthChart({ entries }: { entries: Entry[] }) {
  const theme = useTheme();
  const [key, setKey] = useState<GrowthKey>('weightG');
  const [width, setWidth] = useState(0);
  const fmt = useFormat();
  // Plotted in stored units (g, mm): the scale is linear, so the parent's unit changes only the labels.
  const points = entries
    .flatMap((e) => (e.type === 'growth' && e.details[key] !== null ? [{ t: e.startedAt, v: e.details[key]! }] : []))
    .sort((a, b) => a.t - b.t);
  const format = key === 'weightG' ? fmt.weight : fmt.length;

  const [t0, t1] = [points[0]?.t ?? 0, points.at(-1)?.t ?? 0];
  const vs = points.map((p) => p.v);
  const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
  const pad = (hi - lo) * 0.1 || hi * 0.05 || 1;
  const x = (t: number) => (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (width - DOT);
  const y = (v: number) => (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (HEIGHT - DOT);

  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <Segmented options={OPTIONS} value={key} onChange={setKey} />
      {points.length === 0 ? (
        <ThemedText type="subhead" themeColor="textSecondary">
          No {NAMES[key]} logged yet.
        </ThemedText>
      ) : (
        <>
          <View style={styles.scale}>
            <ThemedText type="caption" themeColor="textSecondary">
              {format(hi)}
            </ThemedText>
          </View>
          <View
            style={[styles.plot, { borderColor: theme.border }]}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            accessible
            accessibilityLabel={`${OPTIONS.find((o) => o.value === key)!.label} chart: ${points.map((p) => `${format(p.v)} on ${day(p.t)}`).join(', ')}`}>
            {width > 0 &&
              points.map((p, i) => (
                <View key={i} style={[styles.dot, { left: x(p.t), top: y(p.v), backgroundColor: theme.growth }]} />
              ))}
          </View>
          <View style={styles.axis}>
            <ThemedText type="caption" themeColor="textSecondary">
              {day(t0)}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Latest {format(points.at(-1)!.v)}
            </ThemedText>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing[16], borderRadius: Radius.lg, gap: Spacing[8] },
  scale: { flexDirection: 'row' },
  plot: { height: HEIGHT, borderLeftWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  dot: { position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
});
