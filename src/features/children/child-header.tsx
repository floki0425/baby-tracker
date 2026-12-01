import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { Radius, Size, Spacing, type ThemeColor } from '@/constants/theme';
import { useChildren, useSelectedChild } from '@/features/children/use-children';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { ageLabel, toDateKey } from '@/lib/time';

/**
 * The selected child at the top of Today, Timeline and Trackers. With two children it opens the
 * switcher; with one, the name still shows without the arrow, so nothing jumps when a second is added.
 * `compact` is the one-line form above another screen title; the full form is the card on Today.
 */
export function ChildHeader({ compact = false }: { compact?: boolean }) {
  const theme = useTheme();
  const children = useChildren();
  const child = useSelectedChild();
  const now = useNow();
  if (!child || !children) return null;

  const age = ageLabel(child.birthDate, toDateKey(new Date(now)), child.dueDate);
  const many = children.length > 1;
  if (!compact) {
    const colour = theme[child.colour as ThemeColor] ?? theme.primary;
    const card = (
      <>
        <View style={[styles.avatar, { backgroundColor: `${colour}24` }]}>
          <ThemedText type="title3" style={{ color: colour }}>
            {child.name.trim().charAt(0).toUpperCase()}
          </ThemedText>
        </View>
        <View style={styles.cardText}>
          <ThemedText type="headline" numberOfLines={1}>
            {child.name}
          </ThemedText>
          <ThemedText type="subhead" themeColor="textSecondary">
            {age}
          </ThemedText>
        </View>
        {many && <Icon name="caretDown" size={18} color="textSecondary" />}
      </>
    );
    const cardStyle = [styles.card, { backgroundColor: theme.card, borderColor: theme.border }];
    if (!many) return <View style={cardStyle}>{card}</View>;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${child.name}, ${age}. Switch child`}
        onPress={() => router.push('/child-switcher')}
        style={({ pressed }) => [cardStyle, pressed && { backgroundColor: theme.selected }]}>
        {card}
      </Pressable>
    );
  }
  const content = (
    <>
      <View style={styles.name}>
        <ThemedText type="headline" style={styles.shrink}>
          {child.name}
        </ThemedText>
        {many && <Icon name="caretDown" size={14} color="textSecondary" />}
      </View>
    </>
  );

  if (!many) return <View>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${child.name}, ${age}. Switch child`}
      onPress={() => router.push('/child-switcher')}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', minHeight: Size.touchMin, justifyContent: 'center', paddingRight: Spacing[8] },
  pressed: { opacity: 0.6 },
  name: { flexDirection: 'row', alignItems: 'center', gap: Spacing[4] },
  shrink: { flexShrink: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[12], borderRadius: Radius.lg, borderWidth: 1 },
  avatar: { width: 48, height: 48, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  cardText: { flex: 1, gap: Spacing[4] / 2 },
});
