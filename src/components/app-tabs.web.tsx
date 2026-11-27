import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Size, Spacing } from '@/constants/theme';

/** Web preview only: the iPhone app uses the native tab bar in app-tabs.tsx. */
export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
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
  return (
    <Pressable {...(props as React.ComponentProps<typeof Pressable>)} style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView type={isFocused ? 'selected' : 'card'} style={styles.button}>
        <ThemedText type="subhead" themeColor={isFocused ? 'link' : 'textSecondary'}>
          {children}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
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
