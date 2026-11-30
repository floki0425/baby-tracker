import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { Button } from '@/components/ui/button';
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
      footer={!canCancel && <Button label="I have an invite code" variant="text" onPress={() => router.push('/join')} />}
      onSubmit={async (input) => {
        await addChild(db, input);
        if (canCancel) router.back();
        else router.replace('/');
      }}
    />
  );
}
