import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { usePreferences } from '@/features/settings/preferences';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { timeOfDay } from '@/lib/time';

type Props = { label: string; value: Date; onChange: (date: Date) => void; maximumDate?: Date };

/** A moment chosen with the system picker: one compact control on iOS, date then time dialogs on Android. */
export function DateTimeField({ label, value, onChange, maximumDate }: Props) {
  const theme = useTheme();
  const { hour12 } = usePreferences();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [open, setOpen] = useState<'date' | 'time' | null>(null);

  if (Platform.OS === 'ios') {
    return (
      <View style={styles.row}>
        <ThemedText type="body">{label}</ThemedText>
        <DateTimePicker
          value={value}
          mode="datetime"
          display="compact"
          maximumDate={maximumDate}
          accentColor={theme.primary}
          themeVariant={scheme}
          onValueChange={(_, picked) => onChange(picked)}
        />
      </View>
    );
  }

  const button = (mode: 'date' | 'time', text: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${mode}, ${text}`}
      onPress={() => setOpen(mode)}
      style={[styles.android, { backgroundColor: theme.selected }]}>
      <ThemedText type="body">{text}</ThemedText>
    </Pressable>
  );

  return (
    <View style={styles.row}>
      <ThemedText type="body">{label}</ThemedText>
      <View style={styles.buttons}>
        {button('date', value.toLocaleDateString())}
        {button('time', timeOfDay(value.getTime(), hour12))}
      </View>
      {open && (
        <DateTimePicker
          value={value}
          mode={open}
          is24Hour={!hour12}
          maximumDate={maximumDate}
          onValueChange={(_, picked) => {
            setOpen(null);
            onChange(picked);
          }}
          onDismiss={() => setOpen(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: Size.input, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing[8] },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
  android: { minHeight: Size.touchMin, justifyContent: 'center', paddingHorizontal: Spacing[12], borderRadius: Radius.sm },
});
