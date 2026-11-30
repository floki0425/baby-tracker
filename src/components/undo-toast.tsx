import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Size, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Toast = { message: string; onUndo: () => void };

const UndoContext = createContext<(message: string, onUndo: () => void) => void>(() => {});

/** "Wet diaper logged for Ava · Undo" for 5 seconds after a save (UX plan, Confirmation). */
export function useUndoToast() {
  return useContext(UndoContext);
}

export function UndoToastProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const screenReader = useRef(false);

  // 5 seconds is too short to swipe to Undo with VoiceOver (WCAG 2.2.1), so it stays longer then.
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then((on) => (screenReader.current = on));
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => (screenReader.current = on));
    return () => sub.remove();
  }, []);

  const show = useCallback((message: string, onUndo: () => void) => {
    clearTimeout(timer.current);
    setToast({ message, onUndo });
    AccessibilityInfo.announceForAccessibility(message);
    timer.current = setTimeout(() => setToast(null), screenReader.current ? 20_000 : 5_000);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <UndoContext.Provider value={show}>
      {children}
      {toast && (
        // shortcut: fixed offset clears the tab bar; switch to the tab bar's measured height if it overlaps.
        <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 64 }]}>
          <View style={[styles.bar, { backgroundColor: theme.text }]}>
            <ThemedText type="subhead" themeColor="canvas" style={styles.message}>
              {toast.message}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Undo"
              onPress={() => {
                clearTimeout(timer.current);
                setToast(null);
                toast.onUndo();
              }}
              style={styles.undo}>
              <ThemedText type="headline" themeColor="canvas" style={styles.undoText}>
                Undo
              </ThemedText>
            </Pressable>
          </View>
        </View>
      )}
    </UndoContext.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: Spacing[16], right: Spacing[16] },
  bar: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, paddingLeft: Spacing[16] },
  message: { flex: 1, paddingVertical: Spacing[12] },
  undoText: { textDecorationLine: 'underline' },
  undo: { minHeight: Size.touchMin, minWidth: Size.touchMin, justifyContent: 'center', paddingHorizontal: Spacing[16] },
});
