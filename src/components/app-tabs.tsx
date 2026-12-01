import { NativeTabs } from 'expo-router/native-tabs';
import { DynamicColorIOS, Platform } from 'react-native';

import { Nav } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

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
  const nav = Nav[useColorScheme() === 'dark' ? 'dark' : 'light'];
  // iOS 26 draws the bar itself over any background, so iOS colours must switch with the appearance natively.
  const color = (key: keyof typeof nav) =>
    Platform.OS === 'ios' ? DynamicColorIOS({ light: Nav.light[key], dark: Nav.dark[key] }) : nav[key];

  return (
    <NativeTabs
      backgroundColor={nav.bar}
      indicatorColor={nav.indicator}
      tintColor={color('tint')}
      iconColor={{ default: color('icon'), selected: color('tint') }}
      labelStyle={{ default: { color: color('label') }, selected: { color: color('labelSelected') } }}>
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={{ default: tab.icon, selected: tab.selectedIcon }} renderingMode="template" />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
