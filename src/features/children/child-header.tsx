import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Size, Spacing } from '@/constants/theme';
import { useChildren, useSelectedChild } from '@/features/children/use-children';
import { useNow } from '@/hooks/use-now';
import { ageLabel, toDateKey } from '@/lib/time';

/**
 * The selected child at the top of Today, Timeline and Trackers. With two children it opens the
 * switcher; with one, the name still shows without the arrow, so nothing jumps when a second is added.
 * `compact` is the one-line form above another screen title.
 */
export function ChildHeader({ compact = false }: { compact?: boolean }) {
  const children = useChildren();
  const child = useSelectedChild();
  const now = useNow();
  if (!child || !children) return null;

  const age = ageLabel(child.birthDate, toDateKey(new Date(now)), child.dueDate);
  const many = children.length > 1;
  const content = (
    <>
      <ThemedText type={compact ? 'headline' : 'titleLarge'} accessibilityRole={compact ? undefined : 'header'}>
        {child.name}
        {many ? ' ▾' : ''}
      </ThemedText>
      {!compact && (
        <ThemedText type="headline" themeColor="textSecondary">
          {age}
        </ThemedText>
      )}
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
});
