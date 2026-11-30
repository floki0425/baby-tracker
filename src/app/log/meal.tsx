import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { TextField } from '@/components/ui/text-field';
import { resolveLogTime, TimeChip, TimeChoices, type LogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { Size, Spacing } from '@/constants/theme';
import { listEntries } from '@/db/repositories/entries';
import type { Eaten, MealKind } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useLogFor } from '@/features/children/log-for';
import { EATEN, favouriteFoods, logMeal, MEAL_KINDS, mealForTime, parseFoods } from '@/features/logging/toddler';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { needsOldTimeConfirm } from '@/lib/time';

/**
 * Meal sheet: which meal (suggested by the time), what was offered (typed, or tapped from the
 * foods logged most), how much was eaten, and a new-food flag with a reaction note. Everything
 * but the meal is optional. With two children, Both saves one meal each.
 */
export default function MealSheet() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const { targets, names, chips } = useLogFor();
  const showUndo = useUndoToast();
  const [time, setTime] = useState<LogTime>(null);
  const [timeOpen, setTimeOpen] = useState(false);
  const [meal, setMeal] = useState<MealKind | null>(null);
  const [foods, setFoods] = useState('');
  const [eaten, setEaten] = useState<Eaten | null>(null);
  const [newFood, setNewFood] = useState(false);
  const [reaction, setReaction] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const now = useNow();

  const childId = targets[0]?.id;
  const recent = useLiveQuery(
    'entries',
    useCallback((d: SQLiteDatabase) => (childId ? listEntries(d, childId, { types: ['meal'], limit: 60 }) : Promise.resolve([])), [childId]),
  );

  if (targets.length === 0) return null;
  const kind = meal ?? mealForTime(time ?? now);
  const typed = parseFoods(foods);
  const favourites = favouriteFoods(recent ?? []).filter((f) => !typed.some((t) => t.toLowerCase() === f.toLowerCase()));

  async function save(at: number) {
    if (saving) return;
    setSaving(true);
    try {
      const details = { meal: kind, foods: typed, eaten, newFood, reaction: newFood ? reaction.trim() || null : null };
      const undos = await Promise.all(targets.map((child) => logMeal(db, { child, at, note, details })));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.back();
      showUndo(`${MEAL_KINDS.find((m) => m.kind === kind)!.label} logged for ${names}`, () => Promise.all(undos.map((u) => u())));
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save the meal", 'Please try again.');
    }
  }

  function onSave() {
    const at = resolveLogTime(time);
    if (!needsOldTimeConfirm(at, resolveLogTime(null))) return save(at);
    Alert.alert('Log for over a week ago?', 'Check the date before saving.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: () => save(at) },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <ThemedText type="title2" accessibilityRole="header" style={styles.title}>
          Meal for {names}
        </ThemedText>
        <TimeChip value={time} open={timeOpen} onToggle={() => setTimeOpen((o) => !o)} />
      </View>
      {chips}
      {timeOpen && <TimeChoices value={time} onChange={setTime} />}

      <View style={styles.chips} accessibilityLabel="Which meal">
        {MEAL_KINDS.map((m) => (
          <Chip key={m.kind} label={m.label} selected={kind === m.kind} onPress={() => setMeal(m.kind)} />
        ))}
      </View>

      <TextField label="Foods, separated by commas (optional)" value={foods} onChangeText={setFoods} autoCapitalize="none" maxLength={400} />
      {favourites.length > 0 && (
        <View style={styles.chips} accessibilityLabel="Foods logged before">
          {favourites.map((f) => (
            <Chip key={f} label={`+ ${f}`} a11y={`Add ${f}`} selected={false} onPress={() => setFoods(typed.length ? `${typed.join(', ')}, ${f}` : f)} />
          ))}
        </View>
      )}

      <ThemedText type="headline">How much was eaten</ThemedText>
      <View style={styles.chips}>
        {EATEN.map((e) => (
          <Chip key={e.eaten} label={e.label} a11y={`Ate ${e.label.toLowerCase()}`} selected={eaten === e.eaten} onPress={() => setEaten(eaten === e.eaten ? null : e.eaten)} />
        ))}
      </View>

      <View style={[styles.switchRow, { borderColor: theme.border }]}>
        <ThemedText type="body" style={styles.label}>
          A new food
        </ThemedText>
        <Switch accessibilityLabel="A new food" value={newFood} onValueChange={setNewFood} trackColor={{ true: theme.primary }} />
      </View>
      {newFood && <TextField label="Any reaction? (optional)" value={reaction} onChangeText={setReaction} multiline maxLength={300} />}
      <TextField label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />

      <Button label={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={onSave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[8] },
  title: { flex: 1, minWidth: '60%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
  switchRow: { minHeight: Size.input, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth },
  label: { flex: 1 },
});
