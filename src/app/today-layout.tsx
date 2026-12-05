import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Segmented } from '@/components/ui/segmented';
import { TrackerBadge } from '@/components/ui/tracker-badge';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useSelectedChild } from '@/features/children/use-children';
import { ALL_QUICK_LOGS, MAX_BUTTONS, moveButton, QUICK_LOGS, quickLogs, toggleButton, type QuickLog } from '@/features/today/layout';
import { setChildLayout, useLayouts } from '@/features/today/layout-store';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/time';

/**
 * Settings, Today layout (UX step 3, TT-3): baby or toddler layout either way at any time, and the
 * quick-log buttons in the parent's own order. Hiding a button never hides its history.
 */
export default function TodayLayoutScreen() {
  const theme = useTheme();
  const child = useSelectedChild();
  const layouts = useLayouts();
  const now = useNow();
  if (!child) return null;

  const layout = layouts[child.id] ?? {};
  const today = toDateKey(new Date(now));
  const buttons = quickLogs(child, layout, today);
  const own = !!layout.buttons?.length;
  const setButtons = (next: QuickLog[]) => setChildLayout(child.id, (l) => ({ ...l, buttons: next }));

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <ThemedText type="subhead" themeColor="textSecondary">
        For {child.name}, on this phone.
      </ThemedText>

      <ThemedText type="headline" accessibilityRole="header">
        Layout
      </ThemedText>
      <Segmented
        options={[
          { value: 'baby', label: 'Baby' },
          { value: 'toddler', label: 'Toddler' },
        ]}
        value={layout.toddler ? 'toddler' : 'baby'}
        onChange={(v) => setChildLayout(child.id, (l) => ({ ...l, toddler: v === 'toddler' }))}
      />
      <ThemedText type="footnote" themeColor="textSecondary">
        Toddler puts meals and potty first on Today. Every tracker and all history stay either way.
      </ThemedText>

      <ThemedText type="headline" accessibilityRole="header">
        Buttons on Today
      </ThemedText>
      <View style={[styles.list, { backgroundColor: theme.card }]}>
        {[...buttons, ...ALL_QUICK_LOGS.filter((l) => !buttons.includes(l))].map((log) => {
          const on = buttons.includes(log);
          const { label, tracker } = QUICK_LOGS[log];
          const index = buttons.indexOf(log);
          return (
            <View key={log} style={[styles.row, { borderBottomColor: theme.border }]}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: !on && buttons.length >= MAX_BUTTONS }}
                accessibilityLabel={`${label} button`}
                disabled={!on && buttons.length >= MAX_BUTTONS}
                onPress={() => setButtons(toggleButton(buttons, log))}
                style={styles.toggle}>
                <View style={[styles.box, { borderColor: theme.borderStrong, backgroundColor: on ? theme.primary : 'transparent' }]}>
                  {on && <Icon name="check" size={18} color="textOnPrimary" />}
                </View>
                <TrackerBadge tracker={tracker} size={28} />
                <ThemedText type="body">{label}</ThemedText>
              </Pressable>
              {on && (
                <View style={styles.moves}>
                  <Button label="Up" variant="text" disabled={index === 0} onPress={() => setButtons(moveButton(buttons, log, -1))} />
                  <Button label="Down" variant="text" disabled={index === buttons.length - 1} onPress={() => setButtons(moveButton(buttons, log, 1))} />
                </View>
              )}
            </View>
          );
        })}
      </View>
      <ThemedText type="footnote" themeColor="textSecondary">
        Up to {MAX_BUTTONS} buttons, plus More, which opens every log. Everything is also in Trackers.
      </ThemedText>
      {own && <Button label="Use the age-based buttons" variant="secondary" onPress={() => setChildLayout(child.id, (l) => ({ ...l, buttons: undefined }))} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[16], gap: Spacing[12] },
  list: { borderRadius: Radius.lg, overflow: 'hidden' },
  row: { minHeight: Size.input, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', paddingHorizontal: Spacing[12], borderBottomWidth: StyleSheet.hairlineWidth },
  toggle: { flex: 1, minHeight: Size.input, flexDirection: 'row', alignItems: 'center', gap: Spacing[12] },
  box: { width: 28, height: 28, borderRadius: Radius.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  moves: { flexDirection: 'row' },
});
