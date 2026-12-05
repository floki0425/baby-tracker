import { router } from 'expo-router';
import { ActionSheetIOS, Alert, Platform } from 'react-native';

// Every log sheet, in the order of the Trackers screen: the Timeline's "+" and Today's More tile.
const SHEETS = [
  { label: 'Feed', href: '/log/feed' },
  { label: 'Diaper', href: '/log/diaper' },
  { label: 'Sleep', href: '/log/sleep' },
  { label: 'Pump', href: '/log/pump' },
  { label: 'Growth', href: '/log/growth' },
  { label: 'Vaccination', href: '/log/vaccination' },
  { label: 'Milestone', href: '/log/milestone' },
  { label: 'Meal', href: '/log/meal' },
  { label: 'Potty', href: '/log/potty' },
] as const;

export function openLogMenu() {
  const go = (i: number) => SHEETS[i] && router.push(SHEETS[i].href);
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Log', options: [...SHEETS.map((s) => s.label), 'Cancel'], cancelButtonIndex: SHEETS.length },
      go,
    );
  } else {
    // shortcut: Android alerts show 3 buttons at most; use a menu component for the Android release (item 30).
    Alert.alert('Log', undefined, [...SHEETS.map((s, i) => ({ text: s.label, onPress: () => go(i) })), { text: 'Cancel', style: 'cancel' as const }]);
  }
}
