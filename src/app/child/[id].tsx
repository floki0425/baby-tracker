import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { updateChild } from '@/db/repositories/children';
import { ChildForm } from '@/features/children/child-form';
import { useChildren } from '@/features/children/use-children';

/** Child profile edit, opened from Family. */
export default function EditChildScreen() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const child = useChildren()?.find((c) => c.id === id);

  if (!child) return null;

  return (
    <ChildForm
      title={`Edit ${child.name}`}
      submitLabel="Save"
      initial={child}
      showColour
      onCancel={router.back}
      onSubmit={async (input) => {
        await updateChild(db, child.id, input);
        router.back();
      }}
    />
  );
}
