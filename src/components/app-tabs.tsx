import { NativeTabs } from 'expo-router/native-tabs';
import { DynamicColorIOS, Platform } from 'react-native';

import { Colors, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const TABS = [
  {
    name: 'index',
    label: 'Today',
    icon: require('@/assets/images/tabIcons/today.png'),
    selectedIcon: require('@/assets/images/tabIcons/today-selected.png'),
  },
  {
    name: 'timeline',
    label: 'Timeline',
    icon: require('@/assets/images/tabIcons/timeline.png'),
    selectedIcon: require('@/assets/images/tabIcons/timeline-selected.png'),
  },
  {
    name: 'trackers',
    label: 'Trackers',
    icon: require('@/assets/images/tabIcons/trackers.png'),
    selectedIcon: require('@/assets/images/tabIcons/trackers-selected.png'),
  },
  {
    name: 'family',
    label: 'Family',
    icon: require('@/assets/images/tabIcons/family.png'),
    selectedIcon: require('@/assets/images/tabIcons/family-selected.png'),
  },
] as const;

export default function AppTabs() {
  const theme = useTheme();
  // iOS 26 draws the bar itself over any background, so iOS colours must switch with the appearance natively.
  const color = (key: ThemeColor) =>
    Platform.OS === 'ios' ? DynamicColorIOS({ light: Colors.light[key], dark: Colors.dark[key] }) : theme[key];

  return (
    <NativeTabs
      backgroundColor={theme.card}
      indicatorColor={theme.selected}
      tintColor={color('primary')}
      iconColor={{ default: color('textSecondary'), selected: color('primary') }}
      labelStyle={{ default: { color: color('textSecondary') }, selected: { color: color('link') } }}>
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={{ default: tab.icon, selected: tab.selectedIcon }} renderingMode="template" />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
