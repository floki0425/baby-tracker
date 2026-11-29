import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { UndoToastProvider } from '@/components/undo-toast';
import { Colors, Radius } from '@/constants/theme';
import { DatabaseProvider } from '@/db/client';
import { useColorScheme } from '@/hooks/use-color-scheme';

SplashScreen.preventAutoHideAsync();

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
    <ThemeProvider value={navigationTheme}>
      <AnimatedSplashOverlay />
      <DatabaseProvider>
        <UndoToastProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="add-child" options={{ presentation: 'modal' }} />
            <Stack.Screen name="child/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="log/diaper"
              options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true, sheetCornerRadius: Radius.xl }}
            />
          </Stack>
        </UndoToastProvider>
      </DatabaseProvider>
    </ThemeProvider>
  );
}
