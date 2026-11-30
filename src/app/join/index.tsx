import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { cleanInviteCode, isInviteCode } from '@/features/household/join-plan';
import { useTheme } from '@/hooks/use-theme';

/** Typing the 6-character code: the path that always works, even when links don't (UX step 2). */
export default function EnterInviteCode() {
  const theme = useTheme();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  function next() {
    if (!isInviteCode(code)) return setError('The code has 6 letters and numbers, for example K7MQ3P.');
    router.replace({ pathname: '/join/[code]', params: { code: cleanInviteCode(code) } });
  }

  return (
    <ScrollView style={{ backgroundColor: theme.canvas }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
      <ThemedText type="body">Enter the code from your partner&apos;s invite.</ThemedText>
      <TextField
        label="Invite code"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={8}
        returnKeyType="next"
        onSubmitEditing={next}
        autoFocus
      />
      {error && (
        <ThemedText type="subhead" themeColor="primary" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <Button label="Continue" onPress={next} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
});
