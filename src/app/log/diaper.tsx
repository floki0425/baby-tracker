import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { resolveLogTime, TimeChip, TimeChoices, type LogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useLogFor } from '@/features/children/log-for';
import { DIAPER_KINDS, logDiaper, type DiaperKind } from '@/features/logging/diaper';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';
import { needsOldTimeConfirm } from '@/lib/time';

/** Half-height diaper sheet: one tap on Wet, Dirty, Both or Dry saves at the chip's time (QL-2). */
export default function DiaperSheet() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const large = useLargeText();
  const { targets, names, chips } = useLogFor();
  const showUndo = useUndoToast();
  const [time, setTime] = useState<LogTime>(null);
  const [timeOpen, setTimeOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  if (targets.length === 0) return null;

  async function save(kind: DiaperKind, label: string, at: number) {
    if (saving) return;
    setSaving(true);
    try {
      // Both: one entry per child, so their histories stay separate; one Undo removes both.
      const undos = await Promise.all(targets.map((child) => logDiaper(db, { child, kind, at, note })));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.back();
      showUndo(`${label} diaper logged for ${names}`, () => Promise.all(undos.map((u) => u())));
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save the diaper", 'Please try again.');
    }
  }

  function onKind(kind: DiaperKind, label: string) {
    const at = resolveLogTime(time);
    if (!needsOldTimeConfirm(at, resolveLogTime(null))) return save(kind, label, at);
    Alert.alert('Log for over a week ago?', 'Check the date before saving.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: () => save(kind, label, at) },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <ThemedText type="title2" accessibilityRole="header" style={styles.title}>
          Diaper for {names}
        </ThemedText>
        <TimeChip value={time} open={timeOpen} onToggle={() => setTimeOpen((o) => !o)} />
      </View>
      {chips}
      {timeOpen && <TimeChoices value={time} onChange={setTime} />}

      <View style={styles.grid}>
        {DIAPER_KINDS.map(({ kind, label }) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={`Log ${label.toLowerCase()} diaper for ${names}`}
            disabled={saving}
            onPress={() => onKind(kind, label)}
            style={({ pressed }) => [styles.kind, large && { flexBasis: '100%' }, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
            <ThemedText type="title3">{label}</ThemedText>
          </Pressable>
        ))}
      </View>

      {detailsOpen ? (
        <TextField label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />
      ) : (
        <Button label="Add details" variant="text" onPress={() => setDetailsOpen(true)} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[8] },
  title: { flex: 1, minWidth: '60%' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
  kind: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: Size.quickLog * 0.6,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
