import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'text';
  disabled?: boolean;
};

/** Phase 3 button: one Primary per screen, at least 52 tall, 40% opacity when disabled. */
export function Button({ label, onPress, variant = 'primary', disabled = false }: Props) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && { backgroundColor: pressed ? theme.primaryPressed : theme.primary },
        variant === 'secondary' && { borderWidth: 1.5, borderColor: theme.primary, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1 },
        variant === 'text' && { minHeight: Size.touchMin, opacity: pressed ? 0.6 : 1 },
        disabled && styles.disabled,
      ]}>
      <ThemedText type="button" themeColor={variant === 'primary' ? 'textOnPrimary' : 'link'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    maxWidth: '100%',
    minHeight: Size.button,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing[16],
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
});
