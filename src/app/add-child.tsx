import { router, useCanGoBack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { Button } from '@/components/ui/button';
import { addChild } from '@/db/repositories/children';
import { ChildForm } from '@/features/children/child-form';
import { setChildPhoto } from '@/features/children/child-photos';
import { useChildren } from '@/features/children/use-children';

/** First-run step and "Add child" from Family. */
export default function AddChildScreen() {
  const db = useSQLiteContext();
  const canCancel = useCanGoBack();
  const first = useChildren()?.length === 0;

  return (
    <ChildForm
      title={first ? 'Add your baby' : 'Add a child'}
      submitLabel="Continue"
      onCancel={canCancel ? router.back : undefined}
      allowTwin={first}
      footer={!canCancel && <Button label="I have an invite code" variant="text" onPress={() => router.push('/join')} />}
      onSubmit={async (input, twinName, photo) => {
        const wasFirst = first;
        const id = await addChild(db, input);
        setChildPhoto(id, photo);
        // Added after the first, so it gets the next colour (OB-5: different colours).
        if (twinName !== null) await addChild(db, { ...input, name: twinName, colour: undefined });
        if (wasFirst) router.replace('/feeding-setup'); // step 2 of 2
        else router.back();
      }}
    />
  );
}
