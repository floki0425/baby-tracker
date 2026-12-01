import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { UndoToastProvider } from '@/components/undo-toast';
import { Colors, Radius } from '@/constants/theme';
import { DatabaseProvider } from '@/db/client';
import { StashAlertsRunner } from '@/features/logging/stash-alerts-runner';
import { SyncRunner } from '@/sync/sync-runner';
import { useColorScheme } from '@/hooks/use-color-scheme';

SplashScreen.preventAutoHideAsync();

const SHEET = { presentation: 'formSheet', sheetGrabberVisible: true, sheetCornerRadius: Radius.xl } as const;

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const colors = Colors[scheme];
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.canvas,
      card: colors.card,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme}>
        <AnimatedSplashOverlay />
        <DatabaseProvider>
          <SyncRunner />
          <StashAlertsRunner />
          <UndoToastProvider>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="welcome" />
              <Stack.Screen name="feeding-setup" options={{ gestureEnabled: false }} />
              <Stack.Screen name="add-child" options={{ presentation: 'modal' }} />
              <Stack.Screen name="child/[id]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="child-switcher" options={{ ...SHEET, sheetAllowedDetents: [0.5, 1] }} />
              <Stack.Screen name="log/diaper" options={{ ...SHEET, sheetAllowedDetents: [0.5, 1] }} />
              <Stack.Screen name="log/feed" options={{ ...SHEET, sheetAllowedDetents: [0.6, 1] }} />
              <Stack.Screen name="log/sleep" options={{ ...SHEET, sheetAllowedDetents: [0.5, 1] }} />
              <Stack.Screen name="log/pump" options={{ ...SHEET, sheetAllowedDetents: [0.75, 1] }} />
              <Stack.Screen name="milk-stash" options={{ headerShown: true, title: 'Milk stash', headerBackTitle: 'Trackers' }} />
              <Stack.Screen name="log/growth" options={{ ...SHEET, sheetAllowedDetents: [1] }} />
              <Stack.Screen name="log/vaccination" options={{ ...SHEET, sheetAllowedDetents: [1] }} />
              <Stack.Screen name="log/milestone" options={{ ...SHEET, sheetAllowedDetents: [1] }} />
              <Stack.Screen name="log/meal" options={{ ...SHEET, sheetAllowedDetents: [1] }} />
              <Stack.Screen name="log/potty" options={{ ...SHEET, sheetAllowedDetents: [0.6, 1] }} />
              <Stack.Screen name="today-layout" options={{ headerShown: true, title: 'Today layout', headerBackTitle: 'Settings' }} />
              <Stack.Screen name="routine" options={{ headerShown: true, title: 'Routine', headerBackTitle: 'Trackers' }} />
              <Stack.Screen name="history/[type]" options={{ headerShown: true, headerBackTitle: 'Trackers' }} />
              <Stack.Screen name="join/index" options={{ headerShown: true, title: 'Join a family', headerBackTitle: 'Back' }} />
              <Stack.Screen name="join/[code]" options={{ headerShown: true, title: 'Join a family', headerBackTitle: 'Back' }} />
              <Stack.Screen name="account" options={{ headerShown: true, title: 'Account', headerBackTitle: 'Family' }} />
              <Stack.Screen name="settings" options={{ headerShown: true, title: 'Settings', headerBackTitle: 'Family' }} />
              <Stack.Screen name="summary" options={{ headerShown: true, title: '7-day summary', headerBackTitle: 'Trackers' }} />
              <Stack.Screen name="insights" options={{ headerShown: true, title: 'Insights', headerBackTitle: 'Trackers' }} />
              <Stack.Screen name="entry/[id]" options={{ ...SHEET, sheetAllowedDetents: [0.7, 1] }} />
              <Stack.Screen name="timer/[id]" options={{ presentation: 'modal' }} />
            </Stack>
          </UndoToastProvider>
        </DatabaseProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
