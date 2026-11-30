import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Spacing } from '@/constants/theme';
import { usePreferences } from '@/features/settings/preferences';
import { useNow } from '@/hooks/use-now';
import { momentLabel } from '@/lib/time';

/** null means "Now": the moment of saving, not of opening the sheet. */
export type LogTime = number | null;

/** The moment a log is saved at. Call when saving, not when rendering. */
export const resolveLogTime = (t: LogTime) => t ?? Date.now();

const OFFSETS = [
  { label: '5m ago', min: 5 },
  { label: '15m ago', min: 15 },
  { label: '30m ago', min: 30 },
  { label: '1h ago', min: 60 },
];

/** The sheet header's time chip: reads "Now"; tapping shows quick offsets and a full picker (UX plan, Time adjust). */
export function TimeChip({ value, open, onToggle }: { value: LogTime; open: boolean; onToggle: () => void }) {
  const now = useNow();
  const { hour12 } = usePreferences();
  const label = value === null ? 'Now' : momentLabel(value, now, hour12);
  return <Chip label={label} selected={open} onPress={onToggle} a11y={`Time: ${label}. Change time`} />;
}

/** The choices the chip reveals; rendered by the sheet under its header. */
export function TimeChoices({ value, onChange }: { value: LogTime; onChange: (t: LogTime) => void }) {
  const now = useNow();
  return (
    <View style={styles.choices}>
      <View style={styles.row}>
        <Chip label="Now" selected={value === null} onPress={() => onChange(null)} />
        {OFFSETS.map((o) => (
          <Chip key={o.min} label={o.label} selected={false} onPress={() => onChange(Date.now() - o.min * 60_000)} />
        ))}
      </View>
      <DateTimeField
        label="Other time"
        value={new Date(value ?? now)}
        maximumDate={new Date(now)}
        onChange={(d) => onChange(Math.min(d.getTime(), Date.now()))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { gap: Spacing[8] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
