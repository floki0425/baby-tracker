import { Redirect } from 'expo-router';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { useChildren } from '@/features/children/use-children';
import { ageLabel, toDateKey } from '@/lib/time';

export default function TodayScreen() {
  const children = useChildren();

  if (!children) return null;
  if (children.length === 0) return <Redirect href="/add-child" />;

  // shortcut: shows the first child; the child switcher (backlog item 18) picks the selected one.
  const child = children[0];
  return (
    <PlaceholderScreen
      title={child.name}
      subtitle={ageLabel(child.birthDate, toDateKey(new Date()), child.dueDate)}
      note="Status cards and quick logging arrive in backlog items 4 to 10."
    />
  );
}
