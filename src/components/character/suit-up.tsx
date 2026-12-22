// A character suiting up: they show in their own clothes for a beat, then spin into the hero
// costume behind a flash. Both outfits run on one clock so the pose carries straight through the
// swap; once the costume is on, the plain one is dropped and only one canvas is left drawing.

import { Canvas, PaintStyle, Picture, Skia, StrokeCap, type SkPaint } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CharacterCanvas } from '@/components/character/character-canvas';
import type { Motion } from '@/components/character/rig';
import { useSceneClock } from '@/components/character/scene-common';
import type { CharacterLook } from '@/lib/character';
import type { CostumeKey } from '@/lib/costumes';

/** How long they stand in their own clothes before the change. */
const HOLD = 320;
/** The change itself: spin out, flash, spin back in suited, settle. */
const CHANGE = 520;
/** Where in the change the outfit swaps: the moment they're edge-on and the flash peaks. */
const SWAP = 0.35;
/** Seconds in when the suited one first shows (the swap), where its own move starts. */
const SUITED_AT = (HOLD + SWAP * CHANGE) / 1000;

type Props = {
  look: CharacterLook;
  seed: number;
  costume: CostumeKey;
  /** Rendered width in points; height is half (see CharacterCanvas). */
  width: number;
  /** What they do in their own clothes (and in the costume, without `power`). */
  motion?: Motion;
  /** What they do once suited, from its start at the swap (e.g. the costume's power move). */
  power?: Motion;
  fps?: number;
};

function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Runs `fn` with `paint` faded by `alpha`, then puts it back. A worklet of its own at the top level:
 * written inline, the React Compiler hoists it out of the picture worklet as a plain function, and
 * calling that on the UI thread crashes the app.
 */
function faded(paint: SkPaint, alpha: number, fn: () => void) {
  'worklet';
  if (alpha <= 0.01) return;
  const base = paint.getAlphaf();
  paint.setAlphaf(base * alpha);
  fn();
  paint.setAlphaf(base);
}

function makePaint(color: string, alpha: number, stroke?: number): SkPaint {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  p.setAlphaf(alpha);
  if (stroke) {
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(stroke);
    p.setStrokeCap(StrokeCap.Round);
  }
  return p;
}

/**
 * Suits a character up when it mounts: their own look first, then a quick spin and flash into
 * `costume`. Remount it (e.g. key it by costume) to play it again. With reduced motion the costume
 * is simply on.
 */
export function SuitUp({ look, seed, costume, width, motion, power, fps = 30 }: Props) {
  const reduceMotion = useReducedMotion();
  const [done, setDone] = useState(reduceMotion);
  const clock = useSceneClock(true, fps);
  // The suited move's own clock: 0 until the swap, so it starts from its beginning as it shows.
  const suitedClock = useSharedValue(0);
  useAnimatedReaction(
    () => clock.get(),
    (now) => {
      if (power) suitedClock.set(Math.max(0, now - SUITED_AT));
    },
    [power]
  );
  // Through the change, 0 → 1; already over with reduced motion.
  const p = useSharedValue(reduceMotion ? 1 : 0);
  const H = width / 2;

  useEffect(() => {
    if (reduceMotion) return;
    p.set(
      withDelay(
        HOLD,
        withTiming(1, { duration: CHANGE, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (finished) => {
          if (finished) scheduleOnRN(setDone, true);
        })
      )
    );
  }, [p, reduceMotion]);

  // Spin: squeezed edge-on going out (speeding up), opened back up coming in (slowing down), then
  // a small lift and settle as the costume lands.
  const spin = useAnimatedStyle(() => {
    const v = p.get();
    const out = clamp01(v / SWAP);
    const back = clamp01((v - SWAP) / (0.7 - SWAP));
    const sx = v < SWAP ? 1 - out * out : 1 - (1 - back) * (1 - back) * (1 - back);
    const land = clamp01((v - 0.7) / 0.3);
    const lift = v < 0.7 ? 1 + 0.06 * back : 1 + 0.06 * (1 - land) * (1 - land);
    return { transform: [{ scaleX: Math.max(sx, 0.02) }, { scale: lift }] };
  });
  const plainStyle = useAnimatedStyle(() => ({ opacity: p.get() < SWAP ? 1 : 0 }));
  const suitStyle = useAnimatedStyle(() => ({ opacity: p.get() < SWAP ? 0 : 1 }));

  const [paints] = useState(() => ({
    glow: makePaint('#FFF3C4', 0.9),
    core: makePaint('#FFFFFF', 1),
    ring: makePaint('#FFD54F', 0.9, Math.max(1.5, H * 0.035)),
    ray: makePaint('#FFFFFF', 0.95, Math.max(1.5, H * 0.04)),
  }));

  // The flash, ring and rays, around the middle of the character.
  const picture = useDerivedValue(() => {
    const v = p.get();
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, H));
    if (v > 0.12 && v < 1) {
      const cx = width / 2;
      const cy = H * 0.52;
      // Glow swells up to the swap, then fades as the costume opens out.
      const rise = clamp01((v - 0.12) / (SWAP - 0.12));
      const fall = clamp01((v - SWAP) / 0.4);
      const glow = v < SWAP ? rise * rise : 1 - fall;
      const r = H * (0.18 + 0.32 * rise + 0.1 * fall);
      faded(paints.glow, glow * 0.75, () => canvas.drawCircle(cx, cy, r, paints.glow));
      faded(paints.core, glow, () => canvas.drawCircle(cx, cy, r * 0.5, paints.core));
      // A ring and rays fire out from the swap.
      if (v >= SWAP) {
        const k = clamp01((v - SWAP) / (1 - SWAP));
        const out = 1 - (1 - k) * (1 - k);
        faded(paints.ring, 1 - k, () => canvas.drawCircle(cx, cy, H * (0.2 + 0.42 * out), paints.ring));
        faded(paints.ray, 1 - k, () => {
          for (let i = 0; i < 8; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 4 + Math.PI / 8;
            const r0 = H * (0.22 + 0.3 * out);
            const r1 = H * (0.32 + 0.42 * out);
            canvas.drawLine(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a), cx + r1 * Math.cos(a), cy + r1 * Math.sin(a), paints.ray);
          }
        });
      }
    }
    return recorder.finishRecordingAsPicture();
  });

  // The suited canvas stays mounted in the same place throughout, so nothing redraws from scratch
  // when the plain one and the flash are dropped.
  return (
    <View style={{ width, height: H }}>
      <Animated.View style={[StyleSheet.absoluteFill, spin]}>
        {done ? null : (
          <Animated.View style={[StyleSheet.absoluteFill, plainStyle]}>
            <CharacterCanvas look={look} seed={seed} width={width} motion={motion} clock={clock} fps={fps} />
          </Animated.View>
        )}
        <Animated.View style={[StyleSheet.absoluteFill, suitStyle]}>
          <CharacterCanvas
            look={look}
            seed={seed}
            width={width}
            costume={costume}
            motion={power ?? motion}
            clock={power ? suitedClock : clock}
            fps={fps}
          />
        </Animated.View>
      </Animated.View>
      {done ? null : (
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Picture picture={picture} />
        </Canvas>
      )}
    </View>
  );
}
