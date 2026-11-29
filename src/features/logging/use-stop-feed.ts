import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert } from 'react-native';

import { resolveLogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { useSelectedChild } from '@/features/children/use-children';
import { discardFeed, stopFeed, type Breastfeed } from '@/features/logging/breastfeed';
import { elapsedMs, isSuspiciouslyShort } from '@/features/logging/breastfeed-timer';

/** Stop and save, asking first when the feed is under 10 seconds; `after` runs once it's handled. */
export function useStopFeed() {
  const db = useSQLiteContext();
  const showUndo = useUndoToast();
  const child = useSelectedChild();

  return (feed: Breastfeed, after?: () => void) => {
    const at = resolveLogTime(null);
    const save = async () => {
      const undo = await stopFeed(db, feed, at);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      after?.();
      showUndo(`Feed saved${child ? ` for ${child.name}` : ''}`, undo);
    };
    const discard = async () => {
      await discardFeed(db, feed);
      after?.();
    };
    if (!isSuspiciouslyShort(feed.details.segments, at)) return void save();
    Alert.alert(`Save this ${Math.round(elapsedMs(feed.details.segments, at) / 1000)}-second feed?`, undefined, [
      { text: 'Discard', style: 'destructive', onPress: discard },
      { text: 'Save', onPress: save },
    ]);
  };
}
