import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DateField } from '@/components/ui/date-field';
import { TextField } from '@/components/ui/text-field';
import { resolveLogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { Radius, Spacing } from '@/constants/theme';
import { listEntries } from '@/db/repositories/entries';
import type { Child } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { deletePhoto, photoUri, pickPhoto } from '@/features/records/photo';
import { useFormat } from '@/features/settings/preferences';
import {
  growthFromInputs,
  growthInputs,
  parseDose,
  RECORD_TITLES,
  saveRecord,
  vaccineSuggestions,
  type GrowthInputs,
  type RecordDetails,
  type RecordEntry,
  type RecordType,
} from '@/features/records/records';
import { momentForDay, toDateKey } from '@/lib/time';

type Props<T extends RecordType> = { child: Child; existing?: Extract<RecordEntry, { type: T }> | null };

/** The growth, vaccination or milestone form: a new log from its sheet, or an edit from the entry sheet. */
export function RecordForm({ type, child, existing }: { type: RecordType; child: Child; existing?: RecordEntry | null }) {
  if (type === 'growth') return <GrowthForm child={child} existing={existing?.type === 'growth' ? existing : null} />;
  if (type === 'vaccination') return <VaccinationForm child={child} existing={existing?.type === 'vaccination' ? existing : null} />;
  return <MilestoneForm child={child} existing={existing?.type === 'milestone' ? existing : null} />;
}

/** Date, note, error and saving, shared by the three forms. */
function useRecordSave<T extends RecordType>(type: T, child: Child, existing: RecordEntry | null | undefined) {
  const db = useSQLiteContext();
  const showUndo = useUndoToast();
  const [day, setDay] = useState(toDateKey(new Date(existing?.startedAt ?? resolveLogTime(null))));
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(details: RecordDetails[T], after?: () => void) {
    setError(null);
    setSaving(true);
    try {
      const at = momentForDay(day, resolveLogTime(null), existing?.startedAt ?? null);
      const undo = await saveRecord(db, { child, type, details, at, note, existing });
      after?.();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.back();
      // A new milestone is worth celebrating; an edit to one is not.
      if (undo) showUndo(`${RECORD_TITLES[type].log} logged for ${child.name}`, undo, type === 'milestone' && !existing ? 'celebrating' : 'happy');
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save", 'Please try again.');
    }
  }

  const common = (children: ReactNode, onSave: () => void) => (
    <View style={styles.form}>
      {children}
      <DateField label="Date" value={day} onChange={setDay} maximumDate={new Date()} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />
      {error && (
        <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <Button label="Save" onPress={onSave} disabled={saving} />
    </View>
  );

  return { save, setError, common };
}

function GrowthForm({ child, existing }: Props<'growth'>) {
  const { save, setError, common } = useRecordSave('growth', child, existing);
  const fmt = useFormat();
  const { units } = fmt;
  const [inputs, setInputs] = useState<GrowthInputs>(() => growthInputs(existing?.details ?? null, units));
  const [source, setSource] = useState(existing?.details.source ?? 'clinic');

  function onSave() {
    const parsed = growthFromInputs(inputs, fmt);
    if ('error' in parsed) return setError(parsed.error);
    save({ ...parsed.values, source });
  }

  const field = (key: keyof GrowthInputs, label: string) => (
    <TextField
      label={label}
      value={inputs[key]}
      onChangeText={(text) => setInputs((i) => ({ ...i, [key]: text }))}
      keyboardType="decimal-pad"
      maxLength={6}
    />
  );

  return common(
    <>
      {units.weight === 'kg' ? (
        field('weight', 'Weight (kg)')
      ) : (
        <View style={styles.pair}>
          <View style={styles.half}>{field('weight', 'Weight (lb)')}</View>
          <View style={styles.half}>{field('weightOz', 'and (oz)')}</View>
        </View>
      )}
      {field('length', `Length (${units.length})`)}
      {field('head', `Head circumference (${units.length})`)}
      <View style={styles.chips} accessibilityLabel="Measured at">
        <Chip label="At the clinic" selected={source === 'clinic'} onPress={() => setSource('clinic')} />
        <Chip label="At home" selected={source === 'home'} onPress={() => setSource('home')} />
      </View>
    </>,
    onSave,
  );
}

function VaccinationForm({ child, existing }: Props<'vaccination'>) {
  const { save, setError, common } = useRecordSave('vaccination', child, existing);
  const [name, setName] = useState(existing?.details.name ?? '');
  const [dose, setDose] = useState(existing?.details.dose ? String(existing.details.dose) : '');
  const [provider, setProvider] = useState(existing?.details.provider ?? '');
  const childId = child.id;
  const previous = useLiveQuery(
    'entries',
    useCallback((d: SQLiteDatabase) => listEntries(d, childId, { types: ['vaccination'], limit: 50 }), [childId]),
  );
  const names = (previous ?? []).flatMap((e) => (e.type === 'vaccination' ? [e.details.name] : []));
  const suggestions = vaccineSuggestions(names, name);

  function onSave() {
    const parsedDose = parseDose(dose);
    if (!name.trim()) return setError('Enter the vaccine name.');
    if (parsedDose === 'invalid') return setError('Dose should be a whole number from 1 to 10.');
    save({ name: name.trim(), dose: parsedDose, provider: provider.trim() || null });
  }

  return common(
    <>
      <TextField label="Vaccine name" value={name} onChangeText={setName} maxLength={100} autoCapitalize="words" />
      {suggestions.length > 0 && (
        <View style={styles.chips} accessibilityLabel="Earlier vaccines">
          {suggestions.map((s) => (
            <Chip key={s} label={s} selected={false} onPress={() => setName(s)} />
          ))}
        </View>
      )}
      <TextField label="Dose number (optional)" value={dose} onChangeText={setDose} keyboardType="number-pad" maxLength={2} />
      <TextField label="Given by (optional)" value={provider} onChangeText={setProvider} maxLength={100} />
    </>,
    onSave,
  );
}

function MilestoneForm({ child, existing }: Props<'milestone'>) {
  const { save, setError, common } = useRecordSave('milestone', child, existing);
  const [title, setTitle] = useState(existing?.details.title ?? '');
  const [photo, setPhoto] = useState(existing?.details.photoPath ?? null);
  const old = existing?.details.photoPath ?? null;

  async function choosePhoto() {
    try {
      const picked = await pickPhoto();
      if (picked) setPhoto(picked);
    } catch {
      Alert.alert("Couldn't add the photo", 'Please try again.');
    }
  }

  function onSave() {
    if (!title.trim()) return setError('Enter what happened, for example "First smile".');
    // shortcut: a photo picked for a log that is never saved stays on the phone; clean up when photos sync (item 14).
    save({ title: title.trim(), photoPath: photo }, () => old && old !== photo && deletePhoto(old));
  }

  return common(
    <>
      <TextField label="What happened" value={title} onChangeText={setTitle} maxLength={100} placeholder="First smile" />
      {photo ? (
        <View style={styles.photoRow}>
          <Image source={{ uri: photoUri(photo) }} style={styles.photo} accessibilityLabel="Milestone photo" contentFit="cover" />
          <View style={styles.photoButtons}>
            <Button label="Change photo" variant="secondary" onPress={choosePhoto} />
            <Button label="Remove photo" variant="text" onPress={() => setPhoto(null)} />
          </View>
        </View>
      ) : (
        <Button label="Add photo" variant="secondary" onPress={choosePhoto} />
      )}
    </>,
    onSave,
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing[16] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
  pair: { flexDirection: 'row', gap: Spacing[12] },
  half: { flex: 1 },
  photoRow: { flexDirection: 'row', gap: Spacing[12], alignItems: 'center' },
  photo: { width: 120, height: 120, borderRadius: Radius.lg },
  photoButtons: { flex: 1, gap: Spacing[8] },
});
