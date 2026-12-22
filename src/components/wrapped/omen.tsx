// The first thing Wrapped shows: a warning. The screen sits dark, Doom rises out of the night until
// its eyes catch, the ground shudders, and DOOMSDAY stutters on like a failing sign before "is
// coming" settles under it. Then the way on: suit up (or begin, with a suit already picked). A tap
// jumps to the end; it holds there.

import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { DOOM_EYES_MS, DoomFigure } from '@/components/wrapped/doom';
import { useWrappedTheme, WText } from '@/components/wrapped/themes/parts';
import { C, F } from '@/components/wrapped/themes/showdown/palette';

// The timeline, in seconds.
/** The year, faint, at the top. */
const YEAR = 0.2;
/** Doom starts rising; its eyes catch DOOM_EYES_MS later, and the ground shudders. */
const FIGURE = 0.5;
const SHUDDER = FIGURE + DOOM_EYES_MS / 1000;
/** DOOMSDAY stutters on, then "is coming". */
const WORD = 2.05;
const COMING = 2.6;
/** The line under it, and where it ends and holds. */
const LINE = 3.1;
const END = 3.5;

function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** A failing sign coming on: on, off, half, off, then on for good. */
function stutter(s: number): number {
  'worklet';
  if (s < 0) return 0;
  if (s < 0.05) return 1;
  if (s < 0.12) return 0;
  if (s < 0.17) return 0.6;
  if (s < 0.3) return 0.08;
  if (s < 0.34) return 1;
  if (s < 0.38) return 0.3;
  return 1;
}

type Props = {
  year: number;
  /** The button's label: what comes next. */
  action: string;
  onDone: () => void;
  onClose: () => void;
};

export function DoomsdayOmen({ year, action, onDone, onClose }: Props) {
  const { Backdrop, NextButton, CloseButton } = useWrappedTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const figure = Math.round(Math.min(width * 0.95, height * 0.42));

  const t = useSharedValue(0);
  const still = useSharedValue(0);

  const start = useEffectEvent(() => {
    if (reduceMotion) t.set(END);
    else t.set(withTiming(END, { duration: END * 1000, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
  });
  useEffect(() => start(), []);

  // DoomFigure runs its own clock: start it when ours reaches it (straight away if skipped).
  const [rising, setRising] = useState(false);
  const [held, setHeld] = useState(false);
  useAnimatedReaction(
    () => [t.get() >= FIGURE, t.get() >= END] as const,
    ([rise, end], before) => {
      if (rise && !before?.[0]) scheduleOnRN(setRising, true);
      if (end && !before?.[1]) scheduleOnRN(setHeld, true);
    }
  );

  function skipAhead() {
    if (t.get() < END) t.set(END);
  }

  const yearStyle = useAnimatedStyle(() => ({ opacity: 0.7 * clamp01((t.get() - YEAR) / 0.5) }));

  // A low shudder as the eyes catch: quick, small, dying away.
  const shudder = useAnimatedStyle(() => {
    const s = t.get() - SHUDDER;
    const k = s > 0 && s < 0.45 ? 1 - s / 0.45 : 0;
    return { transform: [{ translateX: Math.sin(s * 70) * 3 * k }, { translateY: Math.sin(s * 53) * 2 * k }] };
  });

  const wordStyle = useAnimatedStyle(() => {
    const s = t.get() - WORD;
    return { opacity: stutter(s), transform: [{ scale: 1.04 - 0.04 * clamp01(s / 0.5) }] };
  });
  const comingStyle = useAnimatedStyle(() => {
    const k = clamp01((t.get() - COMING) / 0.5);
    return { opacity: k, transform: [{ translateY: (1 - k) * 6 }] };
  });
  const lineStyle = useAnimatedStyle(() => {
    const k = clamp01((t.get() - LINE) / 0.4);
    return { opacity: k, transform: [{ translateY: (1 - k) * 8 }] };
  });

  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(250)} style={StyleSheet.absoluteFill}>
      <StatusBar style="light" />
      <Pressable
        style={styles.flex}
        onPress={skipAhead}
        accessibilityRole="button"
        accessibilityLabel="Doomsday is coming"
        accessibilityHint="Skips to the end">
        <View style={[StyleSheet.absoluteFill, { backgroundColor: C.night }]} pointerEvents="none">
          <Backdrop width={width} height={height} progress={still} pages={1} />
          {/* Darker than the pages: the glow from below only just shows. */}
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
        </View>
        <Animated.View style={[styles.flex, { paddingTop: insets.top, paddingBottom: insets.bottom + 12 }, shudder]}>
          <View style={styles.header}>
            <Animated.View style={[styles.flex, yearStyle]}>
              <WText kind="header" numberOfLines={1}>
                Steppa Wrapped {year}
              </WText>
            </Animated.View>
            <CloseButton icon="close" onPress={onClose} accessibilityLabel="Close" />
          </View>
          <View style={styles.middle} pointerEvents="none">
            <DoomFigure size={figure} play={rising} settled={held} />
            <View style={styles.words}>
              <Animated.Text style={[styles.word, wordStyle]} numberOfLines={1} adjustsFontSizeToFit>
                Doomsday
              </Animated.Text>
              <Animated.Text style={[styles.coming, comingStyle]}>is coming</Animated.Text>
            </View>
            <Animated.View style={lineStyle}>
              <WText kind="body" style={styles.centerText}>
                Your year is about to be judged.
              </WText>
            </Animated.View>
          </View>
          <View style={styles.footer}>
            {held ? (
              <Animated.View entering={FadeIn.duration(250)}>
                <NextButton label={action} onPress={onDone} />
              </Animated.View>
            ) : (
              <WText kind="label" style={styles.skip}>
                Tap to skip
              </WText>
            )}
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { backgroundColor: 'rgba(3,5,4,0.55)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 12, paddingVertical: 8 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 10 },
  words: { alignItems: 'center', alignSelf: 'stretch', marginTop: -24 },
  // Bebas cuts its tops off on Android with a tight line, so the line height stays about 1.15× the size.
  word: {
    fontFamily: F.display,
    fontSize: 76,
    lineHeight: 88,
    letterSpacing: 4,
    color: C.ink,
    textAlign: 'center',
    textTransform: 'uppercase',
    textShadowColor: C.glow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 28,
  },
  coming: {
    fontFamily: F.display,
    fontSize: 26,
    lineHeight: 32,
    color: C.green,
    textAlign: 'center',
    letterSpacing: 9,
    // Letter spacing trails the last letter too: balance it so the line sits centred.
    paddingLeft: 9,
    textTransform: 'uppercase',
    marginTop: -6,
  },
  centerText: { textAlign: 'center' },
  footer: { paddingHorizontal: 20, minHeight: 56, justifyContent: 'center' },
  skip: { opacity: 0.55, textAlign: 'center' },
});
