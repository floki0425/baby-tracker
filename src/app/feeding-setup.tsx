import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Size, Spacing } from '@/constants/theme';
import { setFeedingType } from '@/db/repositories/children';
import { childNames, FEEDING_TYPES, type FeedingType } from '@/features/children/selection';
import { useChildren } from '@/features/children/use-children';
import { usePreferences } from '@/features/settings/preferences';
import { useLargeText } from '@/hooks/use-large-text';
import { useTheme } from '@/hooks/use-theme';


/** Feeding setup (UX step 2, step 2 of 2), right after adding the first child or twins. */
export default function FeedingSetup() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const large = useLargeText();
  const prefs = usePreferences();
  const children = useChildren() ?? [];
  const [choice, setChoice] = useState<FeedingType | null>(null);
  const [saving, setSaving] = useState(false);

  // Onboarding ends on Today with nothing to go back to.
  const finish = () => {
    router.dismissAll();
    router.replace('/');
  };

  async function done() {
    if (!choice) return finish();
    setSaving(true);
    try {
      await setFeedingType(db, children.map((c) => c.id), choice);
      finish();
    } catch {
      setSaving(false);
      Alert.alert("Couldn't save", 'Please try again, or skip for now.');
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="footnote" themeColor="textSecondary">
          Step 2 of 2
        </ThemedText>
        <ThemedText type="title1" accessibilityRole="header">
          How {children.length > 1 ? 'are' : 'is'} {childNames(children) || 'your baby'} fed right now?
        </ThemedText>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {FEEDING_TYPES.map((t) => {
            const selected = choice === t.value;
            return (
              <Pressable
                key={t.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => setChoice(t.value)}
                style={[
                  styles.card,
                  large && styles.full,
                  { backgroundColor: selected ? theme.selected : theme.card, borderColor: selected ? theme.primary : theme.border },
                ]}>
                <ThemedText type="title3">{t.label}</ThemedText>
              </Pressable>
            );
          })}
        </View>
        <ThemedText type="subhead" themeColor="textSecondary">
          This only picks what the Feed sheet opens on; every kind of feed stays available. Units: {prefs.volume} and{' '}
          {prefs.weight === 'lb' ? 'lb and oz' : 'kg'}, based on your iPhone&apos;s region. Change them in Settings.
        </ThemedText>
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Done" onPress={done} disabled={saving} />
        <Button label="Skip" variant="text" onPress={finish} disabled={saving} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing[20], gap: Spacing[16] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: Size.quickLog * 0.75,
    borderRadius: Radius.lg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing[12],
  },
  full: { flexBasis: '100%' },
  footer: { padding: Spacing[20], gap: Spacing[8] },
});
