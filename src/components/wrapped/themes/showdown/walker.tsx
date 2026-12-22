import { memo, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { CharacterCanvas } from '@/components/character/character-canvas';
import { C } from '@/components/wrapped/themes/showdown/palette';
import type { ProgressProps } from '@/components/wrapped/themes/types';
import { motion } from '@/theme/motion';

/**
 * How far through Wrapped you are: your character, in their hero costume, walking along a steel
 * track with a tick per page, the one you're on lit emerald.
 *
 * All of it runs on the UI thread with no React work per frame:
 * - Where they stand follows the pager's `progress` through an animated style.
 * - Which way they face comes from a reaction comparing each frame's progress with the last; it only
 *   flips once they've moved a little (DEAD_ZONE) the other way, so a finger resting on the pager
 *   doesn't make them twitch.
 * - Their walk cycle is driven by the distance walked, not a clock: the same reaction feeds the
 *   character's `clock` prop with an odometer, so legs move only while they move, and once the pager
 *   stops the last step plays out to a standing pose. Standing still costs nothing (the Skia picture
 *   only re-records when the clock changes, and at most 30 times a second while it does).
 * With reduced motion they don't walk: they fade out and back in at the page you land on.
 */

/**
 * The character's height: a share of the screen's, so they're a proper presence on a big phone
 * without crowding the pages on a small one. The canvas is twice as wide, and the character sits in
 * its middle half.
 */
const BODY_SHARE = 0.115;
const BODY_MIN = 84;
const BODY_MAX = 100;
const LINE = 2;
const TICK = 6;

/** Everything sized off the character's height. */
function sizes(body: number) {
  // The track line, under their feet (the rig's ground is at 57 of its 60).
  const lineY = Math.round((body * 57) / 60) - 1;
  return {
    body,
    canvas: body * 2,
    // The first and last ticks, in from the ends, so the character's body stays inside the footer padding.
    inset: Math.round(body * 0.27),
    lineY,
    height: lineY + TICK + 2,
    // Points walked per walk cycle (two steps): about the character's own height, so the feet don't skate.
    stride: Math.round(body * 1.04),
  };
}
/** Pages of movement one way before they turn to face it. */
const DEAD_ZONE = 0.03;
/** After the pager stops, how long before the last step plays out. */
const SETTLE_DELAY = 80;
const FPS = 30;
const FADE_OUT_MS = motion.fadeOut.duration ?? 160;

/** The next standing pose at or after `t`: the rig's walk is sin(2π(t + seed)), both feet down at its zeros. */
function standAfter(t: number, seed: number): number {
  'worklet';
  return Math.ceil((t + seed) * 2 - 1e-6) / 2 - seed;
}

function clamp(v: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}

export const Walker = memo(function Walker({ progress, pages, width, look, seed, costume }: ProgressProps) {
  const reduce = useReducedMotion();
  const { height: screenHeight } = useWindowDimensions();
  const body = Math.round(clamp(screenHeight * BODY_SHARE, BODY_MIN, BODY_MAX));
  const { canvas, inset, lineY, height: boxHeight, stride } = useMemo(() => sizes(body), [body]);
  const last = Math.max(1, pages - 1);
  const span = Math.max(0, width - inset * 2);
  const step = span / last;

  // The character's walk clock, in seconds: starts standing (1 - seed puts it at a zero of the cycle).
  const clock = useSharedValue(1 - seed);
  // Facing: +1 right, -1 left; `turn` is the scale shown, springing through 0 as they turn round.
  const facing = useSharedValue(1);
  const turn = useSharedValue(1);
  // Movement one way so far, in pages, for the dead zone.
  const drift = useSharedValue(0);
  // Reduced motion only: where they stand (a page's x) and their fade.
  const fixedX = useSharedValue(inset);
  const shown = useSharedValue(1);

  /** Where the track is, in pages: the pager's position, or the page you're on with reduced motion. */
  const at = useDerivedValue(() => {
    const p = clamp(progress.value, 0, last);
    return reduce ? Math.round(p) : p;
  });

  useAnimatedReaction(
    // Clamped, so an iOS rubber-band past either end doesn't turn them round.
    () => clamp(progress.value, 0, last),
    (now, before) => {
      if (before === null) {
        fixedX.value = inset + Math.round(now) * step;
        return;
      }
      const moved = now - before;
      if (moved === 0) return;

      if (moved * drift.value < 0) drift.value = 0;
      drift.value += moved;
      const want = drift.value > DEAD_ZONE ? 1 : drift.value < -DEAD_ZONE ? -1 : 0;
      if (want !== 0 && want !== facing.value) {
        facing.value = want;
        turn.value = reduce ? want : withSpring(want, motion.spatial);
      }

      if (reduce) {
        const page = Math.round(now);
        if (page !== Math.round(before)) {
          shown.value = withSequence(ReduceMotion.Never, withTiming(0, motion.fadeOut), withTiming(1, motion.fade));
          fixedX.value = withDelay(
            FADE_OUT_MS,
            withTiming(inset + page * step, { duration: 0, reduceMotion: ReduceMotion.Never }),
            ReduceMotion.Never
          );
        }
        return;
      }

      // Walk on by the distance moved (reading the clock picks up a last step mid-way), then, once
      // nothing has moved for a moment, finish the step at the walk's own pace.
      const t = clock.value + (Math.abs(moved) * step) / stride;
      clock.value = t;
      const stand = standAfter(t, seed);
      clock.value = withDelay(
        SETTLE_DELAY,
        withTiming(stand, { duration: Math.round((stand - t) * 1000), easing: Easing.out(Easing.quad) })
      );
    },
    [reduce, last, step, seed, inset, stride]
  );

  const walker = useAnimatedStyle(() => {
    const x = reduce ? fixedX.value : inset + clamp(progress.value, 0, last) * step;
    return {
      opacity: reduce ? shown.value : 1,
      transform: [{ translateX: x - canvas / 2 }, { scaleX: turn.value }],
    };
  });

  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: (at.value / last - 1) * span }] }));

  return (
    <View
      style={[styles.box, { width, height: boxHeight }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[styles.line, { top: lineY, left: inset, width: span }]}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
      {Array.from({ length: pages }, (_, i) => (
        <Tick key={i} index={i} at={at} left={inset + i * step} top={lineY} />
      ))}
      <Animated.View style={[styles.walker, { width: canvas, height: body }, walker]}>
        <CharacterCanvas
          look={look}
          seed={seed}
          width={canvas}
          motion="walk"
          animate={false}
          clock={clock}
          fps={FPS}
          costume={costume}
        />
      </Animated.View>
    </View>
  );
});

/** A page's tick: lit emerald as you reach it, brighter steel once passed, dim ahead. */
function Tick({ index, at, left, top }: { index: number; at: SharedValue<number>; left: number; top: number }) {
  const style = useAnimatedStyle(() => {
    const lit = 1 - Math.min(1, Math.abs(at.value - index) * 2);
    const rest = at.value > index ? C.outline : C.hairline;
    return {
      backgroundColor: interpolateColor(lit, [0, 1], [rest, C.green]),
      transform: [{ scaleY: 1 + 0.5 * lit }],
    };
  });
  return <Animated.View style={[styles.tick, { left: left - 1, top }, style]} />;
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center' },
  line: { position: 'absolute', height: LINE, backgroundColor: C.hairline, overflow: 'hidden' },
  fill: { flex: 1, backgroundColor: 'rgba(52,226,122,0.6)' },
  tick: { position: 'absolute', width: 2, height: TICK, transformOrigin: 'top' },
  walker: { position: 'absolute', left: 0, top: 0 },
});
