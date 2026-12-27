import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '@/theme/motion';

/** The pause between one part of a Wrapped page arriving and the next. */
export const BEAT = 160;

type Props = {
  /** Plays when true, and replays each time it turns true again (swiping back to the page). */
  play: boolean;
  /** Milliseconds after the page starts playing. */
  delay?: number;
  /** How far it rises into place. */
  rise?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/**
 * Part of a Wrapped page arriving: the app's entrance (`enter` in motion.ts, a fade with a rise on
 * the `smooth` spring), but driven by `play` rather than mounting, since every page is laid out
 * before it's on screen. Hidden until its page first plays. With reduced motion it only fades.
 */
export function Reveal({ play, delay = 0, rise = 16, style, children }: Props) {
  const reduceMotion = useReducedMotion();
  const fade = useSharedValue(0);
  const shift = useSharedValue(reduceMotion ? 0 : rise);

  useEffect(() => {
    if (!play) return;
    fade.set(0);
    fade.set(withDelay(delay, withTiming(1, motion.fade)));
    shift.set(reduceMotion ? 0 : rise);
    shift.set(withDelay(delay, withSpring(0, motion.smooth)));
  }, [play, delay, rise, reduceMotion, fade, shift]);

  const animated = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateY: shift.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/**
 * A heavier arrival, for a reveal: it lands from a little too big, hard, with a flash of full
 * brightness. With reduced motion it only fades.
 */
export function Stamp({ play, delay = 0, style, children }: Omit<Props, 'rise'>) {
  const reduceMotion = useReducedMotion();
  const fade = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!play) return;
    fade.set(0);
    fade.set(withDelay(delay, withTiming(1, { duration: 90 })));
    scale.set(reduceMotion ? 1 : 1.6);
    scale.set(withDelay(delay, withSpring(1, { damping: 14, stiffness: 420, mass: 0.7 })));
  }, [play, delay, reduceMotion, fade, scale]);

  const animated = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ scale: scale.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** True once `play` has been true: for heavy parts (maps, scenes) that only mount when first needed. */
export function useSeen(play: boolean): boolean {
  const [seen, setSeen] = useState(play);
  if (play && !seen) setSeen(true);
  return seen;
}
