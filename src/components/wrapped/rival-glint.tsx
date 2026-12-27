// After the intro, the rival's eyes stay watching from the dark behind every page: a faint green
// glint at the right edge that blinks now and then. Only shown when there's a rival to hint at.

import { BlurMask, Canvas, Group, Path } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { doomHead, MASK_SCALE, MASK_Y } from '@/components/wrapped/doom';
import { GLINT } from '@/components/wrapped/intro';
import { C } from '@/components/wrapped/themes/showdown/palette';

/** How long the eyes stay open between blinks. */
const OPEN_MS = 5200;

/**
 * Fades out as you swipe onto the page at `until` (Doom showing itself) and stays gone after: by then
 * it's out of the dark.
 */
export function RivalGlint({ progress, until }: { progress: SharedValue<number>; until: number }) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // As in the intro: the shape's head is a fifth of the shorter side, at the right edge.
  const unit = Math.min(width, height) * 0.2;
  const size = unit * 1.2;
  // The mask's slits, as the intro and Doom himself draw them.
  const eyes = useMemo(() => doomHead().eyes, []);

  // A quick blink every few seconds.
  const open = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    open.set(withRepeat(withSequence(withDelay(OPEN_MS, withTiming(0.1, { duration: 70 })), withTiming(1, { duration: 90 })), -1));
  }, [open, reduceMotion]);
  const blink = useAnimatedStyle(() => {
    const left = until - progress.get();
    return { opacity: open.get() * (left <= 0 ? 0 : left >= 1 ? 1 : left) };
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[
          styles.spot,
          { width: size, height: size, left: width - unit * 0.45 - size / 2, top: height * 0.3 - size / 2 },
          blink,
        ]}>
        <Canvas style={{ width: size, height: size }}>
          <Group
            transform={[{ translateX: size / 2 }, { translateY: size / 2 + MASK_Y * unit }, { scale: unit * MASK_SCALE }]}
            opacity={GLINT}>
            {/* A soft green glow under bright slits, as the intro draws them. */}
            <Path path={eyes} color={C.green}>
              <BlurMask blur={0.47} style="normal" />
            </Path>
            <Path path={eyes} color={C.mint} />
          </Group>
        </Canvas>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  spot: { position: 'absolute' },
});
