import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useSelectedChild } from '@/features/children/use-children';
import { attribution, useMembers } from '@/features/household/household';
import { RecordForm } from '@/features/records/record-form';
import { useFormat } from '@/features/settings/preferences';
import { RECORD_TITLES, type RecordEntry, type RecordType } from '@/features/records/records';
import { useDeleteEntry } from '@/features/timeline/use-delete-entry';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { momentLabel } from '@/lib/time';

/** Full-height sheet for a growth, vaccination or milestone log; with `existing`, it edits and can delete. */
export function RecordSheet({ type, existing = null }: { type: RecordType; existing?: RecordEntry | null }) {
  const theme = useTheme();
  const now = useNow();
  const { units } = useFormat();
  const members = useMembers() ?? [];
  const child = useSelectedChild();
  const onDelete = useDeleteEntry();
  if (!child) return null;

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ThemedText type="title2" accessibilityRole="header">
        {RECORD_TITLES[type].log} for {child.name}
      </ThemedText>
      <RecordForm type={type} child={child} existing={existing} />
      {existing && (
        <>
          <ThemedText type="footnote" themeColor="textSecondary">
            {[attribution(existing, members), `Last edited ${momentLabel(existing.updatedAt, now, units.hour12)}`].filter(Boolean).join(' · ')}
          </ThemedText>
          <Button
            label="Delete"
            variant="text"
            onPress={async () => {
              await onDelete(existing);
              router.back();
            }}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
});
