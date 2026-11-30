import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { fromDateKey, toDateKey } from '@/lib/time';

type Props = { label: string; value: string; onChange: (dateKey: string) => void; maximumDate?: Date };

/** A calendar date ('YYYY-MM-DD') chosen with the system picker: compact on iOS, a dialog on Android. */
export function DateField({ label, value, onChange, maximumDate }: Props) {
  const theme = useTheme();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [open, setOpen] = useState(false);
  const date = fromDateKey(value);

  const picker = (
    <DateTimePicker
      value={date}
      mode="date"
      display={Platform.OS === 'ios' ? 'compact' : 'default'}
      maximumDate={maximumDate}
      accentColor={theme.primary}
      themeVariant={scheme}
      onValueChange={(_, picked) => {
        setOpen(false);
        onChange(toDateKey(picked));
      }}
      onDismiss={() => setOpen(false)}
    />
  );

  return (
    <View style={styles.row}>
      <ThemedText type="body">{label}</ThemedText>
      {Platform.OS === 'ios' ? (
        picker
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${date.toLocaleDateString()}`}
            onPress={() => setOpen(true)}
            style={[styles.android, { backgroundColor: theme.selected }]}>
            <ThemedText type="body">{date.toLocaleDateString()}</ThemedText>
          </Pressable>
          {open && picker}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: Size.input, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing[8] },
  android: { minHeight: Size.touchMin, justifyContent: 'center', paddingHorizontal: Spacing[12], borderRadius: Radius.sm },
});
