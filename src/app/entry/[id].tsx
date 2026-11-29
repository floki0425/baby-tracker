import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DateTimeField } from '@/components/ui/date-time-field';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { ensureHousehold } from '@/db/repositories/children';
import { getEntry, saveEntry } from '@/db/repositories/entries';
import type { Entry } from '@/db/types';
import { useLiveQuery } from '@/db/use-live-query';
import { useSelectedChild } from '@/features/children/use-children';
import { DIAPER_KINDS, type DiaperKind } from '@/features/logging/diaper';
import { entryDetail, entryTitle } from '@/features/timeline/describe';
import { useDeleteEntry } from '@/features/timeline/use-delete-entry';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { momentLabel } from '@/lib/time';

/** Entry detail and edit sheet, opened from a timeline row. */
export default function EntrySheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useLiveQuery('entries', useCallback((db: SQLiteDatabase) => getEntry(db, id), [id]));
  // Remount the form when someone else's edit lands, so it never saves over a newer version.
  return entry ? <EntryForm key={entry.updatedAt} entry={entry} /> : null;
}

function EntryForm({ entry }: { entry: Entry }) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const now = useNow();
  const child = useSelectedChild();
  const onDelete = useDeleteEntry();
  const isMoment = entry.endedAt === entry.startedAt;
  const [at, setAt] = useState(entry.startedAt);
  const [kind, setKind] = useState(entry.type === 'diaper' ? entry.details.kind : null);
  const [note, setNote] = useState(entry.note ?? '');
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const { memberId } = await ensureHousehold(db);
      const edited = { ...entry, note: note.trim() || null } as Entry;
      if (isMoment) Object.assign(edited, { startedAt: at, endedAt: at });
      if (edited.type === 'diaper' && kind) edited.details = { ...edited.details, kind: kind as DiaperKind };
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

      {isMoment ? (
        <DateTimeField label="Time" value={new Date(at)} maximumDate={new Date(now)} onChange={(d) => setAt(Math.min(d.getTime(), now))} />
      ) : (
        <ThemedText type="body">
          {momentLabel(entry.startedAt, now)} · {entryDetail(entry)}
        </ThemedText>
      )}

      {entry.type === 'diaper' && (
        <View style={styles.chips} accessibilityLabel="Diaper">
          {DIAPER_KINDS.map((d) => (
            <Chip key={d.kind} label={d.label} selected={kind === d.kind} onPress={() => setKind(d.kind)} />
          ))}
        </View>
      )}

      <TextField label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />

      <ThemedText type="footnote" themeColor="textSecondary">
        Last edited {momentLabel(entry.updatedAt, now)}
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
