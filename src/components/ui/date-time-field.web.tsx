import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Size } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { label: string; value: Date; onChange: (date: Date) => void; maximumDate?: Date };

// datetime-local wants 'YYYY-MM-DDTHH:mm' in local time.
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Web preview only: the browser's date-time input stands in for the system picker. */
export function DateTimeField({ label, value, onChange, maximumDate }: Props) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <ThemedText type="body">{label}</ThemedText>
      <input
        type="datetime-local"
        aria-label={label}
        value={local(value)}
        max={maximumDate ? local(maximumDate) : undefined}
        onChange={(e) => e.target.value && onChange(new Date(e.target.value))}
        style={{ font: 'inherit', fontSize: 17, color: theme.text, background: theme.selected, border: 'none', borderRadius: 8, padding: 8 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: Size.input, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
