import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import type { Child } from '@/db/types';
import { childNames } from '@/features/children/selection';
import { defaultButtons, QUICK_LOGS, quickLogs, snooze, type ChildLayout, type QuickLog } from '@/features/today/layout';
import { setChildLayout } from '@/features/today/layout-store';
import { useTheme } from '@/hooks/use-theme';

const labels = (logs: QuickLog[]) => logs.map((l) => QUICK_LOGS[l].label).join(' · ');

/**
 * The 12-month card (UX step 5, PRD J6): an offer, never a switch. Twins get one card for both.
 * "Not now" hides it for 14 days, at most twice more; after that it lives in Settings, Today layout.
 */
export function ToddlerCard({ due, layouts, today, now }: { due: Child[]; layouts: Record<string, ChildLayout>; today: string; now: number }) {
  const theme = useTheme();
  const [preview, setPreview] = useState(false);
  const all = (change: (l: ChildLayout) => ChildLayout) => due.forEach((c) => setChildLayout(c.id, change));
  const first = due[0];
  const layout = layouts[first.id] ?? {};
  const own = !!layout.buttons?.length;

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <ThemedText type="headline" accessibilityRole="header">
        {childNames(due)} {due.length > 1 ? 'are' : 'is'} 1!
      </ThemedText>
      <ThemedText type="body">Today can now show toddler tools first: meals, potty and routines.</ThemedText>
      {preview && (
        <View style={styles.preview} accessible>
          {own ? (
            <ThemedText type="subhead">Your own buttons stay as you arranged them. The status cards show meals and potty first.</ThemedText>
          ) : (
            <>
              <ThemedText type="subhead">Now: {labels(quickLogs(first, layout, today))}</ThemedText>
              <ThemedText type="subhead">Toddler: {labels(defaultButtons(first, { toddler: true }, today))}</ThemedText>
            </>
          )}
          <ThemedText type="footnote" themeColor="textSecondary">
            Feeds and diapers stay one tap away, and all history stays.
          </ThemedText>
        </View>
      )}
      <View style={styles.actions}>
        <Button label="Use toddler layout" onPress={() => all((l) => ({ ...l, toddler: true }))} />
        {!preview && <Button label="See what changes" variant="secondary" onPress={() => setPreview(true)} />}
        <Button label="Not now" variant="text" onPress={() => all((l) => snooze(l, now))} />
        <Button label="Don't show again" variant="text" onPress={() => all((l) => ({ ...l, dismissed: true }))} />
      </View>
    </View>
  );
}

/** The 6-month card (P7): asked once, worded as a tool, not advice (D10). Meals are always in Trackers. */
export function MealCard({ child, layout, today }: { child: Child; layout: ChildLayout; today: string }) {
  const theme = useTheme();
  const replaced = defaultButtons(child, layout, today)[3];
  const answer = (meal: boolean) => setChildLayout(child.id, (l) => ({ ...l, meal }));
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <ThemedText type="headline" accessibilityRole="header">
        Move Meal to the top row?
      </ThemedText>
      <ThemedText type="body">
        Meal would swap places with {QUICK_LOGS[replaced].label} at the top of {child.name}&apos;s Today. Both stay on Today either way.
      </ThemedText>
      <View style={styles.actions}>
        <Button label="Move Meal up" onPress={() => answer(true)} />
        <Button label="No thanks" variant="text" onPress={() => answer(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing[16], borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: Spacing[8] },
  preview: { gap: Spacing[4] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
