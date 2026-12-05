/** BabyTrack design tokens: the code twin of the Figma "BabyTrack — Design System" file. */

import '@/global.css';

import { Platform } from 'react-native';

/** The approved brand colours (Phase 1). Screens use `Colors` instead; the splash animation uses these directly. */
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

/** The tab bar: Phase 1 surfaces, with the screens' action colour for the selected tab. */
export const Nav = {
  // The selected label is a step darker than primary: it sits on the peach indicator and needs 4.5:1 there.
  light: { bar: Palette.warmWhite, indicator: Palette.peach, tint: '#B8490A', icon: Palette.mutedBrown, label: Palette.mutedBrown, labelSelected: '#A33F07' },
  dark: { bar: '#2A1E19', indicator: '#3A2A22', tint: '#FF7A4D', icon: '#D2AE98', label: '#D2AE98', labelSelected: '#FF8E66' },
} as const;

/** Semantic colours. Same keys in light and dark, so a screen never checks the appearance itself. */
export const Colors = {
  light: {
    // Reference board (reference-ui-ux): pale warm canvas, white cards on a hairline, one burnt-orange action colour.
    canvas: '#FBF4EB',
    card: Palette.white,
    selected: '#F9E3C9',
    activity: '#F9E3C9', // a running timer's card
    sheet: '#FFFBF6',
    text: '#3A1E14',
    textSecondary: '#8A5A44',
    textOnPrimary: Palette.white,
    link: '#B04508',
    primary: '#B8490A', // white text on it is 5.3:1 (AA); #CD530A was 4.3:1
    primaryPressed: '#9A3B06',
    danger: '#B3261E', // Delete: a red apart from the action orange; white on it is 6.5:1
    accent: Palette.accent,
    border: '#F0DFCC',
    borderStrong: Palette.mutedBrown,
    feed: '#D53D14',
    diaper: '#1F8478',
    sleep: '#5A57B0',
    pump: '#B0447F',
    growth: '#5A7A24',
    health: '#2D6BAA',
    milestone: '#9A6A0C',
    // shortcut: Meal, Potty and Routine colours are picked here (Phase 3 left them open); a design pass may change them.
    meal: '#2E7D4F',
    potty: '#7A5230',
    routine: '#56657A',
  },
  dark: {
    canvas: '#1C1411',
    card: '#2A1E19',
    selected: '#3A2A22',
    activity: '#553524', // lifted well clear of the cards (#2A1E19): the timer is what a parent looks for at night
    sheet: '#3A2A22',
    text: '#FBE9D7',
    textSecondary: '#D2AE98',
    textOnPrimary: '#2A1206',
    link: '#FF8E66',
    primary: '#FF7A4D',
    primaryPressed: '#FF8E66',
    danger: '#FF8A80', // with textOnPrimary (dark) on it: 7.8:1
    accent: '#FFA53A',
    border: '#4A372D',
    borderStrong: '#D2AE98',
    feed: '#FF7A4D',
    diaper: '#4FC1B5',
    sleep: '#A3A0F2',
    pump: '#EE95C6',
    growth: '#A9C96C',
    health: '#82B6EC',
    milestone: '#E8B24C',
    meal: '#7BCB95',
    potty: '#D9A47E',
    routine: '#AEBBCC',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` (SF Pro) */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` (SF Pro Rounded) */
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

/** Text styles from Phase 3. Rounded for titles, numbers and buttons; SF Pro for reading. */
export const Type = {
  timer: { fontFamily: Fonts.rounded, fontWeight: '700', fontSize: 56, lineHeight: 60 },
  titleLarge: { fontFamily: Fonts.rounded, fontWeight: '700', fontSize: 34, lineHeight: 41 },
  title1: { fontFamily: Fonts.rounded, fontWeight: '700', fontSize: 28, lineHeight: 34 },
  title2: { fontFamily: Fonts.rounded, fontWeight: '600', fontSize: 22, lineHeight: 28 },
  title3: { fontFamily: Fonts.rounded, fontWeight: '600', fontSize: 20, lineHeight: 25 },
  headline: { fontFamily: Fonts.sans, fontWeight: '600', fontSize: 17, lineHeight: 22 },
  body: { fontFamily: Fonts.sans, fontWeight: '400', fontSize: 17, lineHeight: 22 },
  callout: { fontFamily: Fonts.sans, fontWeight: '400', fontSize: 16, lineHeight: 21 },
  subhead: { fontFamily: Fonts.sans, fontWeight: '400', fontSize: 15, lineHeight: 20 },
  footnote: { fontFamily: Fonts.sans, fontWeight: '400', fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: Fonts.sans, fontWeight: '400', fontSize: 12, lineHeight: 16 },
  button: { fontFamily: Fonts.rounded, fontWeight: '600', fontSize: 17, lineHeight: 22 },
  quickLog: { fontFamily: Fonts.rounded, fontWeight: '600', fontSize: 15, lineHeight: 20 },
} as const;

export type TypeStyle = keyof typeof Type;

/** 4-point spacing; the key is the value, e.g. Spacing[16]. */
export const Spacing = { 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 32: 32, 40: 40, 48: 48, 64: 64 } as const;

export const Radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const;

/** Minimum sizes. Nothing tappable is smaller than touchMin (Apple's 44 pt). */
export const Size = { touchMin: 44, input: 48, button: 52, quickLog: 120 } as const;
