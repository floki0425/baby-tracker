import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { DateField } from '@/components/ui/date-field';
import { TextField } from '@/components/ui/text-field';
import { Radius, Size, Spacing, type ThemeColor } from '@/constants/theme';
import { CHILD_COLOURS, childError, childNote, type ChildInput } from '@/db/repositories/children';
import { FEEDING_TYPES } from '@/features/children/selection';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/time';

type Props = {
  title: string;
  submitLabel: string;
  initial?: ChildInput;
  /** Shown only when editing; a new child gets the next free colour. */
  showColour?: boolean;
  /** Offers "Twins? Add another baby" (OB-5); the twin shares the birth and due dates. */
  allowTwin?: boolean;
  onSubmit: (input: ChildInput, twinName: string | null) => Promise<void>;
  onCancel?: () => void;
  /** Extra actions under the main button, such as the first run's invite-code link. */
  footer?: ReactNode;
};

// Spoken names for the palette keys, so VoiceOver says "Purple" rather than "sleep".
const COLOUR_NAMES: Record<(typeof CHILD_COLOURS)[number], string> = {
  sleep: 'Purple',
  diaper: 'Teal',
  pump: 'Pink',
  growth: 'Green',
  health: 'Blue',
  milestone: 'Amber',
};

/** Name, date of birth and an optional due date, as in the UX plan's Add child screen. */
export function ChildForm({ title, submitLabel, initial, showColour = false, allowTwin = false, onSubmit, onCancel, footer }: Props) {
  const theme = useTheme();
  const today = toDateKey(new Date());
  const [name, setName] = useState(initial?.name ?? '');
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? today);
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? null);
  const [colour, setColour] = useState(initial?.colour);
  const [feedingType, setFeedingType] = useState(initial?.feedingType ?? null);
  const [twin, setTwin] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const note = childNote(birthDate, today);

  async function submit() {
    const problem = childError({ name, birthDate }, today) ?? (twin !== null ? childError({ name: twin, birthDate }, today) : null);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      await onSubmit({ name, birthDate, dueDate, colour, feedingType }, twin);
    } catch {
      setError("Couldn't save. Please try again.");
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <ThemedText type="title1" accessibilityRole="header" style={styles.title}>
              {title}
            </ThemedText>
            {onCancel && <Button label="Cancel" variant="text" onPress={onCancel} />}
          </View>

          <TextField
            label="Name or nickname"
            value={name}
            onChangeText={setName}
            maxLength={30}
            autoCapitalize="words"
            autoComplete="off"
            returnKeyType="done"
          />
          {twin !== null ? (
            <TextField
              label="Second baby's name"
              value={twin}
              onChangeText={setTwin}
              maxLength={30}
              autoCapitalize="words"
              autoComplete="off"
              returnKeyType="done"
            />
          ) : (
            allowTwin && <Button label="Twins? Add another baby" variant="text" onPress={() => setTwin('')} />
          )}

          <View style={[styles.group, { backgroundColor: theme.card }]}>
            <DateField label="Date of birth" value={birthDate} onChange={setBirthDate} maximumDate={new Date()} />
            {dueDate ? (
              <>
                <DateField label="Due date" value={dueDate} onChange={setDueDate} />
                <Button label="Remove due date" variant="text" onPress={() => setDueDate(null)} />
              </>
            ) : (
              <Button label="Add due date (for corrected age)" variant="text" onPress={() => setDueDate(birthDate)} />
            )}
          </View>

          {showColour && (
            <View style={styles.feeding}>
              <ThemedText type="subhead" themeColor="textSecondary">
                How is {name.trim() || 'your baby'} fed?
              </ThemedText>
              <View style={styles.colours}>
                {FEEDING_TYPES.map((t) => (
                  <Chip key={t.value} label={t.label} selected={feedingType === t.value} onPress={() => setFeedingType(t.value)} />
                ))}
              </View>
            </View>
          )}

          {showColour && (
            <View style={styles.colours} accessibilityRole="radiogroup" accessibilityLabel="Colour">
              {CHILD_COLOURS.map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityLabel={COLOUR_NAMES[key]}
                  accessibilityState={{ checked: colour === key }}
                  onPress={() => setColour(key)}
                  style={[
                    styles.swatch,
                    { backgroundColor: theme[key as ThemeColor] },
                    colour === key && { borderColor: theme.text, borderWidth: 3 },
                  ]}
                />
              ))}
            </View>
          )}

          {note && (
            <ThemedText type="footnote" themeColor="textSecondary">
              {note}
            </ThemedText>
          )}
          {error && (
            <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}
        </ScrollView>
        <View style={styles.footer}>
          <Button label={submitLabel} onPress={submit} disabled={saving} />
          {footer}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing[16], gap: Spacing[20] },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[8] },
  title: { flex: 1, minWidth: '60%' },
  group: { borderRadius: Radius.lg, paddingHorizontal: Spacing[16], paddingVertical: Spacing[4] },
  feeding: { gap: Spacing[8] },
  colours: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[12] },
  swatch: { width: Size.touchMin, height: Size.touchMin, borderRadius: Radius.full },
  footer: { padding: Spacing[16] },
});
