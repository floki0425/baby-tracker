import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Nav, Radius, Size, Spacing, Type } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

/** Web preview only: the iPhone app uses the native tab bar in app-tabs.tsx. */
export default function AppTabs() {
  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <View style={styles.bar}>
          <TabTrigger name="index" href="/" asChild>
            <TabButton>Today</TabButton>
          </TabTrigger>
          <TabTrigger name="timeline" href="/timeline" asChild>
            <TabButton>Timeline</TabButton>
          </TabTrigger>
          <TabTrigger name="trackers" href="/trackers" asChild>
            <TabButton>Trackers</TabButton>
          </TabTrigger>
          <TabTrigger name="family" href="/family" asChild>
            <TabButton>Family</TabButton>
          </TabTrigger>
        </View>
      </TabList>
    </Tabs>
  );
}

function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const nav = Nav[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <Pressable {...(props as React.ComponentProps<typeof Pressable>)} style={({ pressed }) => pressed && styles.pressed}>
      <View style={[styles.button, { backgroundColor: isFocused ? nav.indicator : nav.bar }]}>
        <Text style={[Type.subhead, { color: isFocused ? nav.labelSelected : nav.label }]}>{children}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Below the screens, not over them, so the last row of a list can scroll clear.
  root: { flex: 1 },
  slot: { flex: 1 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing[8],
    padding: Spacing[12],
  },
  button: {
    minHeight: Size.touchMin,
    justifyContent: 'center',
    paddingHorizontal: Spacing[16],
    borderRadius: Radius.full,
  },
  pressed: {
    opacity: 0.7,
  },
});
