import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DateTimeField } from '@/components/ui/date-time-field';
import { VolumeStepper } from '@/components/ui/volume-stepper';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { ensureHousehold } from '@/db/repositories/children';
import { getEntry, saveEntry } from '@/db/repositories/entries';
import type { Entry } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { AMOUNT, CONTENTS } from '@/features/logging/bottle';
import { DIAPER_KINDS, type DiaperKind } from '@/features/logging/diaper';
import { pastSleepError, SLEEP_LABELS } from '@/features/logging/sleep';
import { RecordSheet } from '@/features/records/record-sheet';
import { attribution, useMembers } from '@/features/household/household';
import { isRecord } from '@/features/records/records';
import { useFormat } from '@/features/settings/preferences';
import { entryDetail, entryTitle } from '@/features/timeline/describe';
import { useDeleteEntry } from '@/features/timeline/use-delete-entry';
import { useNow } from '@/hooks/use-now';
import { usePermissions } from '@/features/household/use-permissions';
import { useTheme } from '@/hooks/use-theme';
import { momentLabel } from '@/lib/time';

/** Entry detail and edit sheet, opened from a timeline row. */
export default function EntrySheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useLiveQuery('entries', useCallback((db: SQLiteDatabase) => getEntry(db, id), [id]));
  // Remount the form when someone else's edit lands, so it never saves over a newer version.
  const { canEdit } = usePermissions();
  if (!entry) return null;
  if (!canEdit(entry)) return <ReadOnlyEntry entry={entry} />;
  if (isRecord(entry)) return <RecordSheet key={entry.updatedAt} type={entry.type} existing={entry} />;
  return <EntryForm key={entry.updatedAt} entry={entry} />;
}

/** For a caregiver who may not change this log (a logger viewing someone else's, or view-only). */
function ReadOnlyEntry({ entry }: { entry: Entry }) {
  const theme = useTheme();
  const now = useNow();
  const fmt = useFormat();
  const members = useMembers() ?? [];
  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content}>
      <ThemedText type="title2" accessibilityRole="header">
        {entryTitle(entry)}
      </ThemedText>
      <ThemedText type="body">{entryDetail(entry, fmt)}</ThemedText>
      <ThemedText type="body">{momentLabel(entry.startedAt, now, fmt.units.hour12)}</ThemedText>
      {entry.note && <ThemedText type="body">{entry.note}</ThemedText>}
      <ThemedText type="footnote" themeColor="textSecondary">
        {[attribution(entry, members), 'Only the owner, co-parents and the person who logged it can change it.'].filter(Boolean).join(' · ')}
      </ThemedText>
    </ScrollView>
  );
}

function EntryForm({ entry }: { entry: Entry }) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const now = useNow();
  const fmt = useFormat();
  const members = useMembers() ?? [];
  const child = useSelectedChild();
  const onDelete = useDeleteEntry();
  const isMoment = entry.endedAt === entry.startedAt;
  const [at, setAt] = useState(entry.startedAt);
  const [kind, setKind] = useState(entry.type === 'diaper' ? entry.details.kind : null);
  const [bottle, setBottle] = useState(entry.type === 'bottle' ? entry.details : null);
  const [endAt, setEndAt] = useState(entry.endedAt);
  const [sleepLabel, setSleepLabel] = useState(entry.type === 'sleep' ? entry.details.label : null);
  const [error, setError] = useState<string | null>(null);
  const isFinishedSleep = entry.type === 'sleep' && entry.endedAt !== null;
  const [note, setNote] = useState(entry.note ?? '');
  const [saving, setSaving] = useState(false);

  async function save() {
    const problem = isFinishedSleep && endAt !== null ? pastSleepError(at, endAt, now) : null;
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const { memberId } = await ensureHousehold(db);
      const edited = { ...entry, note: note.trim() || null } as Entry;
      if (isMoment) Object.assign(edited, { startedAt: at, endedAt: at });
      if (edited.type === 'diaper' && kind) edited.details = { ...edited.details, kind: kind as DiaperKind };
      if (edited.type === 'bottle' && bottle) edited.details = bottle;
      if (edited.type === 'sleep' && isFinishedSleep && sleepLabel) Object.assign(edited, { startedAt: at, endedAt: endAt, details: { label: sleepLabel } });
      await saveEntry(db, edited, memberId);
      router.back();
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save the changes", 'Please try again.');
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ThemedText type="title2" accessibilityRole="header">
        {entryTitle(entry)}
        {child ? ` for ${child.name}` : ''}
      </ThemedText>

      {isFinishedSleep && endAt !== null ? (
        <>
          <DateTimeField label="Fell asleep" value={new Date(at)} maximumDate={new Date(now)} onChange={(d) => setAt(d.getTime())} />
          <DateTimeField label="Woke up" value={new Date(endAt)} maximumDate={new Date(now)} onChange={(d) => setEndAt(d.getTime())} />
          <View style={styles.chips} accessibilityLabel="Nap or night">
            {SLEEP_LABELS.map((l) => (
              <Chip key={l.label} label={l.text} selected={sleepLabel === l.label} onPress={() => setSleepLabel(l.label)} />
            ))}
          </View>
        </>
      ) : isMoment ? (
        <DateTimeField label="Time" value={new Date(at)} maximumDate={new Date(now)} onChange={(d) => setAt(Math.min(d.getTime(), now))} />
      ) : (
        <ThemedText type="body">
          {momentLabel(entry.startedAt, now, fmt.units.hour12)} · {entryDetail(entry, fmt)}
        </ThemedText>
      )}

      {entry.type === 'diaper' && (
        <View style={styles.chips} accessibilityLabel="Diaper">
          {DIAPER_KINDS.map((d) => (
            <Chip key={d.kind} label={d.label} selected={kind === d.kind} onPress={() => setKind(d.kind)} />
          ))}
        </View>
      )}

      {bottle && (
        <>
          <View style={styles.chips} accessibilityLabel="Contents">
            {CONTENTS.map((c) => (
              <Chip key={c.contents} label={c.label} selected={bottle.contents === c.contents} onPress={() => setBottle({ ...bottle, contents: c.contents })} />
            ))}
          </View>
          <VolumeStepper
            label="Amount"
            ml={bottle.amountMl}
            step={AMOUNT.step}
            min={AMOUNT.min}
            max={AMOUNT.max}
            onChange={(amountMl) => setBottle({ ...bottle, amountMl })}
          />
        </>
      )}

      <TextField label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />

      {error && (
        <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}

      <ThemedText type="footnote" themeColor="textSecondary">
        {[attribution(entry, members), `Last edited ${momentLabel(entry.updatedAt, now, fmt.units.hour12)}`].filter(Boolean).join(' · ')}
      </ThemedText>

      <Button label="Save" onPress={save} disabled={saving} />
      <Button
        label="Delete"
        variant="text"
        onPress={async () => {
          await onDelete(entry);
          router.back();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
