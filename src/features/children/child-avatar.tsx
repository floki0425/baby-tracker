import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { ThemeColor } from '@/constants/theme';
import type { Child } from '@/db/types';
import { useChildPhoto } from '@/features/children/child-photos';
import { photoUri } from '@/features/records/photo';
import { useTheme } from '@/hooks/use-theme';

/**
 * The child's photo in a circle (reference board), or their initial on their colour when there is none.
 * `solid` fills the circle with the colour (the switcher); otherwise it is a soft tint.
 */
export function ChildAvatar({ child, size, solid = false }: { child: Pick<Child, 'id' | 'name' | 'colour'>; size: number; solid?: boolean }) {
  const theme = useTheme();
  const photo = useChildPhoto(child.id);
  const colour = theme[child.colour as ThemeColor] ?? theme.primary;
  const circle = { width: size, height: size, borderRadius: size / 2 };
  if (photo) return <Image source={{ uri: photoUri(photo) }} style={circle} contentFit="cover" accessibilityIgnoresInvertColors />;
  return (
    <View style={[styles.center, circle, { backgroundColor: solid ? colour : `${colour}24` }]}>
      <ThemedText type={size >= 48 ? 'title3' : 'headline'} style={{ color: solid ? theme.textOnPrimary : colour }}>
        {child.name.trim().charAt(0).toUpperCase()}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
