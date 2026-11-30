import { Redirect, router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { accountsAvailable } from '@/features/account/auth';
import { useChildren } from '@/features/children/use-children';
import { useTheme } from '@/hooks/use-theme';

/** Welcome (UX step 2, screen 1): one screen, one promise; no account or permission asked (O1). */
export default function WelcomeScreen() {
  const theme = useTheme();
  const children = useChildren();
  // Signing in or joining from here brings children: then Today takes over.
  if (children?.length) return <Redirect href="/" />;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.promise}>
          <ThemedText type="titleLarge" accessibilityRole="header">
            Log feeds, diapers and sleep in seconds.
          </ThemedText>
          <ThemedText type="title3" themeColor="textSecondary">
            Free. Works offline. No account needed.
          </ThemedText>
        </View>

        {/* Primary button low on the screen, within thumb reach (UX wireframes). */}
        <View style={styles.actions}>
          <Button label="Get started" onPress={() => router.push('/add-child')} />
          {accountsAvailable && <Button label="I already have an account" variant="secondary" onPress={() => router.push('/account')} />}
          <Button label="I have an invite code" variant="text" onPress={() => router.push('/join')} />
          {/* shortcut: Privacy and Terms links join this line once the policy is published (item 19). */}
          <ThemedText type="footnote" themeColor="textSecondary" style={styles.footer}>
            BabyTrack is not medical advice. Ask your doctor or midwife about your baby&apos;s health.
          </ThemedText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, padding: Spacing[20], justifyContent: 'space-between', gap: Spacing[32] },
  promise: { gap: Spacing[12], paddingTop: Spacing[48] },
  actions: { gap: Spacing[12] },
  footer: { textAlign: 'center' },
});
