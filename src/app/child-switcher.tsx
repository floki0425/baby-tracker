import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Radius, Size, Spacing, type ThemeColor } from '@/constants/theme';
import { MAX_CHILDREN } from '@/db/repositories/children';
import { selectChild, useChildren, useSelectedChild } from '@/features/children/use-children';
import { usePermissions } from '@/features/household/use-permissions';
import { useTheme } from '@/hooks/use-theme';
import { ageLabel, toDateKey } from '@/lib/time';

/** Child switcher sheet: picking a child switches every tab at once (UX plan, rule 1). */
export default function ChildSwitcher() {
  const theme = useTheme();
  const { fullAccess } = usePermissions();
  const children = useChildren() ?? [];
  const selected = useSelectedChild();
  const today = toDateKey(new Date());

  return (
    <ScrollView style={{ backgroundColor: theme.sheet }} contentContainerStyle={styles.content}>
      <ThemedText type="title2" accessibilityRole="header">
        Switch child
      </ThemedText>
      <View style={[styles.list, { backgroundColor: theme.card }]}>
        {children.map((child) => {
          const current = child.id === selected?.id;
          const age = ageLabel(child.birthDate, today, child.dueDate);
          return (
            <Pressable
              key={child.id}
              accessibilityRole="radio"
              accessibilityLabel={`${child.name}, ${age}`}
              accessibilityState={{ checked: current }}
              onPress={() => {
                Haptics.selectionAsync();
                selectChild(child.id);
                router.back();
              }}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.selected }]}>
              <View style={[styles.avatar, { backgroundColor: theme[child.colour as ThemeColor] ?? theme.primary }]}>
                <ThemedText type="headline" themeColor="textOnPrimary">
                  {child.name.charAt(0).toUpperCase()}
                </ThemedText>
              </View>
              <View style={styles.text}>
                <ThemedText type="headline">{child.name}</ThemedText>
                <ThemedText type="subhead" themeColor="textSecondary">
                  {age}
                </ThemedText>
              </View>
              {current && <Icon name="check" size={20} color="primary" />}
            </Pressable>
          );
        })}
      </View>
      {fullAccess && children.length < MAX_CHILDREN && <Button label="Add child" variant="secondary" onPress={() => router.replace('/add-child')} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing[20], gap: Spacing[16] },
  list: { borderRadius: Radius.lg, overflow: 'hidden' },
  row: { minHeight: Size.input + Spacing[16], flexDirection: 'row', alignItems: 'center', gap: Spacing[12], padding: Spacing[12] },
  avatar: { width: 40, height: 40, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
});
