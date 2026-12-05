import { Image } from 'expo-image';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import type { ThemeColor } from '@/constants/theme';
import type { Child } from '@/db/types';
import { setChildPhoto, useChildPhoto } from '@/features/children/child-photos';
import { photoUri, pickPhoto } from '@/features/records/photo';
import { useTheme } from '@/hooks/use-theme';

/**
 * The child's photo in a circle (reference board), or their initial on their colour when there is none.
 * `solid` fills the circle with the colour (the switcher); otherwise it is a soft tint.
 * `invite` adds a camera badge when there is no photo yet; tapping it picks one (the board's faces).
 */
export function ChildAvatar({ child, size, solid = false, invite = false }: { child: Pick<Child, 'id' | 'name' | 'colour'>; size: number; solid?: boolean; invite?: boolean }) {
  const theme = useTheme();
  const photo = useChildPhoto(child.id);
  const colour = theme[child.colour as ThemeColor] ?? theme.primary;
  const circle = { width: size, height: size, borderRadius: size / 2 };
  if (photo) return <Image source={{ uri: photoUri(photo) }} style={circle} contentFit="cover" accessibilityIgnoresInvertColors />;
  const initial = (
    <View style={[styles.center, circle, { backgroundColor: solid ? colour : `${colour}24` }]}>
      <ThemedText type={size >= 48 ? 'title3' : 'headline'} style={{ color: solid ? theme.textOnPrimary : colour }}>
        {child.name.trim().charAt(0).toUpperCase()}
      </ThemedText>
    </View>
  );
  if (!invite) return initial;

  async function choose() {
    try {
      const picked = await pickPhoto();
      if (picked) setChildPhoto(child.id, picked);
    } catch {
      Alert.alert("Couldn't add the photo", 'Please try again.');
    }
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Add a photo of ${child.name}`} onPress={choose} hitSlop={8}>
      {initial}
      <View style={[styles.badge, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Icon name="camera" size={12} color="textSecondary" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
