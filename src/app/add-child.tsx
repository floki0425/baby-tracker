import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { addChild } from '@/db/repositories/children';
import { ChildForm } from '@/features/children/child-form';

/** First-run step and "Add child" from Family. */
export default function AddChildScreen() {
  const db = useSQLiteContext();
  const canCancel = router.canGoBack();

  return (
    <ChildForm
      title="Add your baby"
      submitLabel="Continue"
      onCancel={canCancel ? router.back : undefined}
      onSubmit={async (input) => {
        await addChild(db, input);
        if (canCancel) router.back();
        else router.replace('/');
      }}
    />
  );
}
