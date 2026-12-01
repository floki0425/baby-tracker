import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { TextField } from '@/components/ui/text-field';
import { resolveLogTime, TimeChip, TimeChoices, type LogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Size, Spacing } from '@/constants/theme';
import type { PottyResult } from '@/db/types';
import { useSelectedChild } from '@/features/children/use-children';
import { logPotty, POTTY_RESULTS, type PottyDetails } from '@/features/logging/toddler';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';
import { needsOldTimeConfirm } from '@/lib/time';

const OUTPUTS: { output: NonNullable<PottyDetails['output']>; label: string }[] = [
  { output: 'pee', label: 'Pee' },
  { output: 'poop', label: 'Poop' },
  { output: 'both', label: 'Both' },
];

/**
 * Half-height potty sheet: one tap on Success, Accident or Nothing saves (2 taps from Today, like
 * the diaper). Pee or poop and who prompted it are optional, chosen before the result.
 */
export default function PottySheet() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const large = useLargeText();
  const child = useSelectedChild();
  const showUndo = useUndoToast();
  const [time, setTime] = useState<LogTime>(null);
  const [timeOpen, setTimeOpen] = useState(false);
  const [output, setOutput] = useState<PottyDetails['output']>(null);
  const [prompted, setPrompted] = useState<boolean | null>(null);
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!child) return null;

  async function save(result: PottyResult, label: string, at: number) {
    if (saving || !child) return;
    setSaving(true);
    try {
      const undo = await logPotty(db, { child, at, note, details: { result, output, prompted } });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.back();
      showUndo(`Potty ${label.toLowerCase()} logged for ${child.name}`, undo);
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save", 'Please try again.');
    }
  }

  function onResult(result: PottyResult, label: string) {
    const at = resolveLogTime(time);
    if (!needsOldTimeConfirm(at, resolveLogTime(null))) return save(result, label, at);
    Alert.alert('Log for over a week ago?', 'Check the date before saving.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: () => save(result, label, at) },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <ThemedText type="title2" accessibilityRole="header" style={styles.title}>
          Potty for {child.name}
        </ThemedText>
        <TimeChip value={time} open={timeOpen} onToggle={() => setTimeOpen((o) => !o)} />
      </View>
      {timeOpen && <TimeChoices value={time} onChange={setTime} />}

      <View style={styles.chips} accessibilityLabel="What came out, optional">
        {OUTPUTS.map((o) => (
          <Chip key={o.output} label={o.label} selected={output === o.output} onPress={() => setOutput(output === o.output ? null : o.output)} />
        ))}
      </View>
      <View style={styles.chips} accessibilityLabel="Who started it, optional">
        <Chip label="On their own" selected={prompted === false} onPress={() => setPrompted(prompted === false ? null : false)} />
        <Chip label="Prompted" selected={prompted === true} onPress={() => setPrompted(prompted === true ? null : true)} />
      </View>

      <View style={styles.grid}>
        {POTTY_RESULTS.map(({ result, label }) => (
          <Pressable
            key={result}
            accessibilityRole="button"
            accessibilityLabel={`Log potty ${label.toLowerCase()} for ${child.name}`}
            disabled={saving}
            onPress={() => onResult(result, label)}
            style={({ pressed }) => [styles.result, large && { flexBasis: '100%' }, { backgroundColor: pressed ? theme.selected : theme.card, borderColor: theme.border }]}>
            <ThemedText type="title3">{label}</ThemedText>
          </Pressable>
        ))}
      </View>

      {noteOpen ? (
        <TextField label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />
      ) : (
        <Button label="Add a note" variant="text" onPress={() => setNoteOpen(true)} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[8] },
  title: { flex: 1, minWidth: '60%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
  result: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: Size.quickLog * 0.6,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
