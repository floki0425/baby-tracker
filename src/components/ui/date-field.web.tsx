import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Size } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/time';

type Props = { label: string; value: string; onChange: (dateKey: string) => void; maximumDate?: Date };

/** Web preview only: the system picker has no web build, so the browser's date input stands in. */
export function DateField({ label, value, onChange, maximumDate }: Props) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <ThemedText type="body">{label}</ThemedText>
      <input
        type="date"
        aria-label={label}
        value={value}
        max={maximumDate ? toDateKey(maximumDate) : undefined}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        style={{ font: 'inherit', fontSize: 17, color: theme.text, background: theme.selected, border: 'none', borderRadius: 8, padding: 8 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: Size.input, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
