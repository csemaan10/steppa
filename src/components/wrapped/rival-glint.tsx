// After the intro, the rival's eyes stay watching from the dark behind every page: a faint green
// glint at the right edge that blinks now and then. Only shown when there's a rival to hint at.

import { BlurMask, Canvas, Group, Path, Skia } from '@shopify/react-native-skia';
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
} from 'react-native-reanimated';

import { EYE_SLITS, GLINT } from '@/components/wrapped/intro';
import { C } from '@/components/wrapped/themes/showdown/palette';

/** How long the eyes stay open between blinks. */
const OPEN_MS = 5200;

export function RivalGlint() {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // As in the intro: the shape's head is a fifth of the shorter side, at the right edge.
  const unit = Math.min(width, height) * 0.2;
  const size = unit * 1.2;
  const eyes = useMemo(() => Skia.Path.MakeFromSVGString(EYE_SLITS) ?? Skia.Path.Make(), []);

  // A quick blink every few seconds.
  const open = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    open.set(
      withRepeat(
        withSequence(withDelay(OPEN_MS, withTiming(0.1, { duration: 70 })), withTiming(1, { duration: 90 })),
        -1
      )
    );
  }, [open, reduceMotion]);
  const blink = useAnimatedStyle(() => ({ opacity: open.get() }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[styles.spot, { width: size, height: size, left: width - unit * 0.45 - size / 2, top: height * 0.3 - size / 2 }, blink]}>
        <Canvas style={{ width: size, height: size }}>
          <Group transform={[{ translateX: size / 2 }, { translateY: size / 2 }, { scale: unit }]} opacity={GLINT}>
            {/* A soft green glow under bright slits, as the intro draws them. */}
            <Path path={eyes} color={C.green}>
              <BlurMask blur={0.09} style="normal" />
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
