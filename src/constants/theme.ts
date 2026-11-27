/** BabyTrack brand colors and semantic roles shared by every screen. */

import '@/global.css';

import { Platform } from 'react-native';

export const Palette = {
  cream: '#FFEEDA',
  primary: '#D53D14',
  accent: '#FF8A00',
  peach: '#FAE2C6',
  warmWhite: '#FFFAF4',
  white: '#FFFFFF',
  darkBrown: '#71351F',
  mutedBrown: '#94563B',
} as const;

const warmTheme = {
  text: Palette.darkBrown,
  textSecondary: Palette.mutedBrown,
  background: Palette.cream,
  backgroundElement: Palette.warmWhite,
  backgroundSelected: Palette.peach,
  card: Palette.peach,
  primary: Palette.primary,
  accent: Palette.accent,
  white: Palette.white,
} as const;

// Keep the warm brand palette readable in either device appearance.
export const Colors = { light: warmTheme, dark: warmTheme } as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
