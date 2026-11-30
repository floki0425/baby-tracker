import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { Spacing } from '@/constants/theme';
import { childNames, logTargets } from '@/features/children/selection';
import { useChildren, useSelectedChild } from '@/features/children/use-children';

/**
 * For the Diaper and Bottle sheets: with two children, chips for each child and Both, where
 * Both saves one entry per child so their histories stay separate. `chips` is null with one child.
 */
export function useLogFor() {
  const children = useChildren() ?? [];
  const selected = useSelectedChild();
  const [pick, setPick] = useState<string | null>(null);
  const targets = logTargets(children, selected, pick);
  const both = targets.length > 1;

  const chips =
    children.length > 1 ? (
      <View style={styles.chips}>
        {children.map((c) => (
          <Chip key={c.id} label={c.name} a11y={`Log for ${c.name}`} selected={!both && targets[0]?.id === c.id} onPress={() => setPick(c.id)} />
        ))}
        <Chip label="Both" a11y={`Log for both, ${childNames(children)}`} selected={both} onPress={() => setPick('both')} />
      </View>
    ) : null;

  return { targets, names: childNames(targets), chips };
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[8] },
});
