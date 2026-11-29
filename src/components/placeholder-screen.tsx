import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Temporary body for tabs whose real screen comes in a later backlog item. */
export function PlaceholderScreen({ title, subtitle, note }: { title: string; subtitle?: string; note: string }) {
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right']}>
      <ThemedText type="titleLarge" accessibilityRole="header">
        {title}
      </ThemedText>
      {subtitle && <ThemedText type="headline">{subtitle}</ThemedText>}
      <ThemedText type="subhead" themeColor="textSecondary">
        {note}
      </ThemedText>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: Spacing[16],
    paddingTop: Spacing[8],
    gap: Spacing[4],
  },
});
