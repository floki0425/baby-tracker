import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Radius, Spacing } from '@/constants/theme';
import { deleteAccount, useSession } from '@/features/account/auth';
import { shareCsv } from '@/features/export/export';
import { useMembers } from '@/features/household/household';
import { setPreference, useFormat, usePreferences, type Preferences } from '@/features/settings/preferences';
import { useTheme } from '@/hooks/use-theme';

/** Units, time format and appearance. Per device, never synced: each caregiver picks their own (UX step 1). */
export default function SettingsScreen() {
  const theme = useTheme();
  const prefs = usePreferences();

  const row = <K extends keyof Preferences>(label: string, key: K, options: readonly { value: string; label: string }[], toPref: (v: string) => Preferences[K], fromPref: (p: Preferences[K]) => string) => (
    <View style={styles.row} accessibilityLabel={label}>
      <ThemedText type="subhead" themeColor="textSecondary">
        {label}
      </ThemedText>
      <Segmented options={options} value={fromPref(prefs[key])} onChange={(v) => setPreference(key, toPref(v))} />
    </View>
  );
  const same = <T,>(v: T) => v;

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <ThemedText type="headline" accessibilityRole="header">
        Units
      </ThemedText>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        {row('Bottles and pumping', 'volume', [{ value: 'ml', label: 'mL' }, { value: 'oz', label: 'oz' }], (v) => v as Preferences['volume'], same)}
        {row('Weight', 'weight', [{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb and oz' }], (v) => v as Preferences['weight'], same)}
        {row('Length', 'length', [{ value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }], (v) => v as Preferences['length'], same)}
      </View>
      <ThemedText type="footnote" themeColor="textSecondary">
        Everything is saved in metric, so switching units never changes what was logged.
      </ThemedText>

      <ThemedText type="headline" accessibilityRole="header">
        Time and appearance
      </ThemedText>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        {row('Time format', 'hour12', [{ value: '24', label: '24-hour' }, { value: '12', label: '12-hour' }], (v) => v === '12', (h) => (h ? '12' : '24'))}
        {row(
          'Appearance',
          'appearance',
          [
            { value: 'system', label: 'Automatic' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ],
          (v) => v as Preferences['appearance'],
          same,
        )}
      </View>
      <ThemedText type="footnote" themeColor="textSecondary">
        These choices apply to this phone only. Automatic follows the light or dark setting on your iPhone.
      </ThemedText>

      <Button label="Today layout" variant="secondary" onPress={() => router.push('/today-layout')} />

      <YourData />
    </ScrollView>
  );
}

/** Export every log as CSV (AC-15), and delete the account (AC-16). */
function YourData() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const fmt = useFormat();
  const session = useSession();
  const members = useMembers() ?? [];
  const [busy, setBusy] = useState(false);

  const exportCsv = () => shareCsv(db, fmt).catch(() => Alert.alert("Couldn't export", 'Please try again.'));

  async function remove() {
    setBusy(true);
    try {
      await deleteAccount(db);
      router.replace('/');
    } catch {
      setBusy(false);
      Alert.alert("Couldn't delete your account", 'Nothing was deleted. Check your connection and try again.');
    }
  }

  const confirmDelete = () => {
    const other = members.find((m) => m.userId !== session?.user.id);
    Alert.alert(
      'Delete your account?',
      other
        ? `The family's logs stay with ${other.displayName}, who becomes the owner if you were. They'll be removed from this phone. This can't be undone.`
        : "All your logs will be deleted from BabyTrack's servers and from this phone. This can't be undone. You can export them first.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Export first', onPress: exportCsv },
        { text: 'Delete', style: 'destructive', onPress: remove },
      ],
    );
  };

  return (
    <>
      <ThemedText type="headline" accessibilityRole="header">
        Your data
      </ThemedText>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <Button label="Export all logs (CSV)" variant="secondary" disabled={busy} onPress={exportCsv} />
        {session && <Button label="Delete account" variant="text" disabled={busy} onPress={confirmDelete} />}
      </View>
      <ThemedText type="footnote" themeColor="textSecondary">
        The export has every log of every child, in your units and local times, and opens in Numbers or Excel.
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[16], gap: Spacing[12] },
  card: { padding: Spacing[16], borderRadius: Radius.lg, gap: Spacing[16] },
  row: { gap: Spacing[8] },
});
