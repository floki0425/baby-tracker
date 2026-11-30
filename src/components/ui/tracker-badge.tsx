import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Radius, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Tracker = 'feed' | 'diaper' | 'sleep' | 'pump' | 'growth' | 'health' | 'milestone' | 'meal' | 'potty' | 'routine';

// Phase 3 icon choices. Phosphor has no bottle or diaper icon yet: the drop and baby face stand in (H1).
const ICONS: Record<Tracker, IconName> = {
  feed: 'drop',
  diaper: 'baby',
  sleep: 'moonStars',
  pump: 'dropHalfBottom',
  growth: 'ruler',
  health: 'syringe',
  milestone: 'star',
  meal: 'forkKnife',
  potty: 'toilet',
  routine: 'listChecks',
};

/** Phase 3 tracker badge: a square tinted in the tracker colour, its icon inside. */
export function TrackerBadge({ tracker, size = 36, icon }: { tracker: Tracker; size?: number; icon?: IconName }) {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { width: size, height: size, backgroundColor: theme[tracker as ThemeColor] }]}>
      <Icon name={icon ?? ICONS[tracker]} size={Math.round(size * 0.6)} color="textOnPrimary" />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
});
