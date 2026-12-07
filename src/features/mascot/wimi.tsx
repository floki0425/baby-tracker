import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRootNavigationState, useRoute } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const IMAGES = {
  happy: require('@/assets/mascot/wimi-happy.png'),
  sleepy: require('@/assets/mascot/wimi-sleepy.png'),
  feeding: require('@/assets/mascot/wimi-feeding.png'),
  celebrating: require('@/assets/mascot/wimi-celebrating.png'),
  reminder: require('@/assets/mascot/wimi-reminder.png'),
  done: require('@/assets/mascot/wimi-done.png'),
};
export type WimiMood = keyof typeof IMAGES;

const HALF_BREATH_MS = 1800;
// 12 halves ≈ 22 s of floating, then Wimi rests until tapped: no endless loop on an always-open tab.
const IDLE_HALVES = 12;

// Latest iOS Reduce Motion for every Wimi, so one that appears later (a toast) starts right, not from launch.
let reduceMotionNow = false;
AccessibilityInfo.isReduceMotionEnabled().then((on) => (reduceMotionNow = on));
AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => (reduceMotionNow = on));

/** Live Reduce Motion: switching it while the app is open applies at once. */
function useReduceMotion() {
  const [on, setOn] = useState(() => reduceMotionNow);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setOn); // the module's first read may not be back yet
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setOn);
    return () => sub.remove();
  }, []);
  return on;
}

/**
 * Whether this screen is the one on top: the deepest focused route of the whole navigation tree.
 * Not `useIsFocused`: inside iOS NativeTabs its focus event never reaches the Today tab, so it stays false.
 */
function useOnTop() {
  const { key } = useRoute();
  let state: ReturnType<typeof useRootNavigationState> | undefined = useRootNavigationState();
  let top: string | undefined;
  while (state?.routes?.length) {
    const route = state.routes[state.index ?? 0];
    top = route?.key;
    state = route?.state as typeof state;
  }
  return top === key;
}

/**
 * The BabyTrack mascot on a screen. Floats and breathes for a short while, bounces when tapped, and stays
 * still with Reduce Motion, when its screen loses focus, or with `still`. Decorative: hidden from VoiceOver.
 */
export function Wimi({ mood = 'happy', size = 64, still = false }: { mood?: WimiMood; size?: number; still?: boolean }) {
  const focused = useOnTop();
  return <WimiView mood={mood} size={size} still={still || !focused} idle />;
}

/**
 * Wimi in an overlay outside any screen (the undo toast), where there is no focus to follow: it pops in
 * once and does not float. Show it only after the thing it reacts to has happened.
 */
export function WimiReaction({ mood, size = 40 }: { mood: WimiMood; size?: number }) {
  return <WimiView mood={mood} size={size} still={false} idle={false} />;
}

function WimiView({ mood, size, still, idle }: { mood: WimiMood; size: number; still: boolean; idle: boolean }) {
  const reduceMotion = useReduceMotion();
  const animate = !still && !reduceMotion;
  const breath = useSharedValue(0);
  const bounce = useSharedValue(1);
  const [wake, setWake] = useState(0); // a tap restarts the idle float

  useEffect(() => {
    if (!animate || !idle) {
      cancelAnimation(breath);
      breath.set(0);
      return;
    }
    breath.set(withRepeat(withTiming(1, { duration: HALF_BREATH_MS, easing: Easing.inOut(Easing.sin) }), IDLE_HALVES, true));
    return () => cancelAnimation(breath);
  }, [animate, idle, wake, breath]);

  // A reaction pops in from smaller as it appears.
  useEffect(() => {
    if (animate && !idle) {
      bounce.set(withSequence(withTiming(0.6, { duration: 0 }), withSpring(1, { damping: 8, stiffness: 220 })));
    }
    // Only on appearing: a later Reduce Motion change must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -6 * breath.get() }, { scale: (1 + 0.04 * breath.get()) * bounce.get() }],
  }));

  function onPress() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!animate) return;
    bounce.set(withSequence(withTiming(0.92, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 260 })));
    setWake((w) => w + 1);
  }

  return (
    <Pressable onPress={onPress} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ width: size, height: size, transformOrigin: 'bottom' }, style]}>
        <Image source={IMAGES[mood]} style={{ width: size, height: size }} contentFit="contain" />
      </Animated.View>
    </Pressable>
  );
}
