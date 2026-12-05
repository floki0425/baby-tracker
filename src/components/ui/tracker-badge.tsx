import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Radius, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Tracker = 'feed' | 'diaper' | 'sleep' | 'pump' | 'growth' | 'health' | 'milestone' | 'meal' | 'potty' | 'routine';

// Phase 3 icon choices; bottle, diaper and pump are drawn for the app (icon.tsx).
const ICONS: Record<Tracker, IconName> = {
  feed: 'bottle',
  diaper: 'diaper',
  sleep: 'moonStars',
  pump: 'pump',
  growth: 'ruler',
  health: 'syringe',
  milestone: 'star',
  meal: 'forkKnife',
  potty: 'toilet',
  routine: 'listChecks',
};

/** Tracker badge (reference board): the icon in its tracker colour on a soft tint of the same colour. */
export function TrackerBadge({ tracker, size = 36, icon, color, round }: { tracker?: Tracker; size?: number; icon?: IconName; color?: ThemeColor; round?: boolean }) {
  const theme = useTheme();
  const tint = color ?? (tracker as ThemeColor);
  return (
    // 6-digit hex tokens, so the '24' suffix is a ~14% alpha tint.
    <View style={[styles.badge, round && { borderRadius: size / 2 }, { width: size, height: size, backgroundColor: `${theme[tint]}24` }]}>
      <Icon name={icon ?? ICONS[tracker ?? 'feed']} size={Math.round(size * 0.58)} color={tint} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
});
