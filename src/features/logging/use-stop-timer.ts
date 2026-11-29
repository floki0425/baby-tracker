import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert } from 'react-native';

import { resolveLogTime } from '@/components/ui/time-chip';
import { useUndoToast } from '@/components/undo-toast';
import { useSelectedChild } from '@/features/children/use-children';
import { discardTimer, stopTimer, timerElapsed, timerNoun, type Timer } from '@/features/logging/timers';

/**
 * Stop and save at `at` (now by default). Under 10 seconds asks first, to catch a mistaken tap.
 * `after` runs once it's handled, e.g. to close the timer screen. A pump opens its amounts form,
 * because the amounts are only known at the end.
 */
export function useStopTimer() {
  const db = useSQLiteContext();
  const showUndo = useUndoToast();
  const child = useSelectedChild();

  return (timer: Timer, { at, after }: { at?: number; after?: () => void } = {}) => {
    const end = at ?? resolveLogTime(null);
    if (timer.type === 'pump') {
      after?.();
      return router.push({ pathname: '/log/pump', params: { finish: timer.id, end: String(end) } });
    }
    const noun = timerNoun(timer);
    const save = async () => {
      const undo = await stopTimer(db, timer, end);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      after?.();
      showUndo(`${noun.charAt(0).toUpperCase()}${noun.slice(1)} saved${child ? ` for ${child.name}` : ''}`, undo);
    };
    const discard = async () => {
      await discardTimer(db, timer);
      after?.();
    };
    const seconds = Math.round(timerElapsed(timer, end) / 1000);
    if (seconds >= 10) return void save();
    Alert.alert(`Save this ${seconds}-second ${noun}?`, undefined, [
      { text: 'Discard', style: 'destructive', onPress: discard },
      { text: 'Save', onPress: save },
    ]);
  };
}
