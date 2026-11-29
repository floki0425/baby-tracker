import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Phase 3 input field: visible label above, strong border (3:1 contrast), primary border when focused. */
export function TextField({ label, ...input }: TextInputProps & { label: string }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <ThemedText type="subhead" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          Type.body,
          { color: theme.text, backgroundColor: theme.card, borderColor: focused ? theme.primary : theme.borderStrong },
        ]}
        {...input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing[4] },
  input: {
    minHeight: Size.input,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing[12],
  },
});
