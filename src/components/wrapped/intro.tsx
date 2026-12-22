// Wrapped's opening, played once after you first suit up: your hero drops in and fires their power
// under the year, and, if somebody kept pace with you, the screen's edge flickers green and a hooded
// shape with glowing eye slits watches from the dark for a moment, leaving a faint glint. No names:
// the rival page is the reveal. A tap jumps to the end; it holds there until Next.

import { BlurStyle, Canvas, PaintStyle, Picture, Skia, TileMode, type SkPaint } from '@shopify/react-native-skia';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { CharacterCanvas } from '@/components/character/character-canvas';
import { useSceneClock } from '@/components/character/scene-common';
import { powerFor } from '@/components/character/rig';
import { useWrappedTheme, WText } from '@/components/wrapped/themes/parts';
import { C } from '@/components/wrapped/themes/showdown/palette';
import type { CharacterLook } from '@/lib/character';
import type { CostumeKey } from '@/lib/costumes';

// The timeline, in seconds.
/** The hero lands. */
const LAND = 0.45;
/** The year and "Your year" come up. */
const TITLE = 0.5;
/** With a rival: the green edge flicker, then the shape fades up behind and its eyes light. */
const FLICKER = 1.7;
const SHAPE = 1.9;
const EYES = 2.15;
/** The hero steps back from it, and the line comes up. */
const FLINCH = 2.2;
const LINE = 2.35;
/** The shape sinks back into the dark; its eyes dim to a faint glint that stays. */
const GONE = 3.0;
/** Where it ends and holds for Next, with or without a rival. */
const END_RIVAL = 3.6;
const END_ALONE = 2.0;
/** The fade into page one, on Next. */
const FADE_MS = 280;
/** How bright the eyes stay, watching, once the shape has gone. */
export const GLINT = 0.28;

function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOut(k: number): number {
  'worklet';
  const r = 1 - k;
  return 1 - r * r * r;
}

/** The edge's flicker: a couple of uneven stutters, then a glow that dies away. */
function flicker(v: number): number {
  'worklet';
  const s = v - FLICKER;
  if (s < 0 || s > 0.4) return 0;
  if (s < 0.06) return 0.8;
  if (s < 0.12) return 0.1;
  if (s < 0.16) return 0.6;
  if (s < 0.23) return 0;
  return 0.9 * (1 - (s - 0.23) / 0.17);
}

/** The hooded shape: fades up, holds, sinks away. */
function shapeAlpha(v: number): number {
  'worklet';
  return clamp01((v - SHAPE) / 0.6) * (1 - clamp01((v - GONE) / 0.3));
}

/** The eye slits: light up, one blink, then dim to the glint a beat after the shape goes. */
function eyesAlpha(v: number): number {
  'worklet';
  if (v < EYES) return 0;
  const on = v < EYES + 0.1 ? (v - EYES) / 0.1 : v > EYES + 0.18 && v < EYES + 0.26 ? 0.1 : 1;
  return on * (1 - (1 - GLINT) * clamp01((v - GONE - 0.2) / 0.3));
}

// The shape, in units of its head (origin at the middle of the face): a peaked hood running down
// into broad shoulders, the iron face inside, and two slanted eye slits.
const HOOD =
  'M0 -1.3C0.58 -1.22 0.98 -0.72 0.98 0.05C0.98 0.5 1.08 0.86 1.38 1.14L1.95 1.5L2.5 3.8L-2.5 3.8L-1.95 1.5' +
  'L-1.38 1.14C-1.08 0.86 -0.98 0.5 -0.98 0.05C-0.98 -0.72 -0.58 -1.22 0 -1.3Z';
const FACE = 'M0 -0.76C0.46 -0.7 0.63 -0.3 0.61 0.15C0.59 0.56 0.3 0.86 0 0.9C-0.3 0.86 -0.59 0.56 -0.61 0.15C-0.63 -0.3 -0.46 -0.7 0 -0.76Z';
export const EYE_SLITS = 'M-0.46 -0.08L-0.1 0.01L-0.12 0.1L-0.47 0.03ZM0.46 -0.08L0.1 0.01L0.12 0.1L0.47 0.03Z';
const GRILLE = 'M-0.2 0.42H0.2M-0.16 0.54H0.16M-0.12 0.66H0.12';

function path(d: string) {
  return Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
}

function paint(color: string, opts: { stroke?: number; blur?: number } = {}): SkPaint {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  if (opts.stroke) {
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(opts.stroke);
  }
  if (opts.blur) p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, opts.blur, true));
  return p;
}

type Props = {
  me: { look: CharacterLook; seed: number };
  costume: CostumeKey;
  year: number;
  /** Someone kept pace with you this year: hint at them. */
  rival: boolean;
  onDone: () => void;
};

export function WrappedIntro({ me, costume, year, rival, onDone }: Props) {
  const { Backdrop, NextButton } = useWrappedTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const end = rival ? END_RIVAL : END_ALONE;

  // The hero, big: as tall as 80% of the width, or 42% of the screen on a short one. The canvas is
  // twice as wide as it's tall, so on a narrow phone their power effects run off the sides.
  const heroH = Math.round(Math.min(width * 0.8, height * 0.42));
  const heroW = heroH * 2;
  // The shape's head, at the right edge (partly off it), level with the hero's head.
  const unit = Math.min(width, height) * 0.2;
  const [stageY, setStageY] = useState(height * 0.35);
  const shapeX = width - unit * 0.45;
  const shapeY = stageY + heroH * 0.3;
  const edgeW = width * 0.16;

  const t = useSharedValue(0);
  const out = useSharedValue(1);
  // The backdrop's pager position: held still.
  const still = useSharedValue(0);
  // The power move's own clock, from the landing, looping on while the intro holds (still with
  // reduced motion: the scene clock doesn't run then).
  const scene = useSceneClock(true, 30);
  const heroClock = useSharedValue(0);
  useAnimatedReaction(
    () => scene.get(),
    (v) => heroClock.set(Math.max(0, v - LAND))
  );

  const finished = useRef(false);
  function finish(ms: number) {
    if (finished.current) return;
    finished.current = true;
    out.set(
      withTiming(0, { duration: ms, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never }, (done) => {
        if (done) scheduleOnRN(onDone);
      })
    );
  }

  const start = useEffectEvent(() => {
    // With reduced motion: one still with everything in place.
    if (reduceMotion) t.set(end);
    else t.set(withTiming(end, { duration: end * 1000, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
  });
  // Plays once, on mount.
  useEffect(() => start(), []);

  // Once it's played through (or skipped to the end) it holds there, and Next shows.
  const [held, setHeld] = useState(false);
  useAnimatedReaction(
    () => t.get() >= end,
    (now, before) => {
      if (now && !before) scheduleOnRN(setHeld, true);
    },
    [end]
  );

  // A tap while it plays jumps to the end, where it holds for Next.
  function skipAhead() {
    if (t.get() < end) t.set(end);
  }

  const edge = useMemo(() => {
    const p = Skia.Paint();
    p.setShader(
      Skia.Shader.MakeLinearGradient(
        Skia.Point(width - edgeW, 0),
        Skia.Point(width, 0),
        [Skia.Color('rgba(52,226,122,0)'), Skia.Color('rgba(52,226,122,0.55)')],
        null,
        TileMode.Clamp
      )
    );
    return p;
  }, [width, edgeW]);

  const [paints] = useState(() => ({
    hood: paint('#020403'),
    rim: paint(C.green, { stroke: 0.035 }),
    face: paint('#121A1C'),
    grille: paint('#2A3639', { stroke: 0.035 }),
    eyeGlow: paint(C.green, { blur: 0.09 }),
    eye: paint(C.mint),
  }));
  const [shapes] = useState(() => ({ hood: path(HOOD), face: path(FACE), eyes: path(EYE_SLITS), grille: path(GRILLE) }));

  // The edge flicker and the shape, behind the hero. Empty without a rival.
  const picture = useDerivedValue(() => {
    const v = t.get();
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
    if (rival) {
      const f = flicker(v);
      if (f > 0.01) {
        edge.setAlphaf(f);
        canvas.drawRect(Skia.XYWHRect(width - edgeW, 0, edgeW, height), edge);
      }
      const a = shapeAlpha(v);
      const e = eyesAlpha(v);
      if (a > 0.01 || e > 0.01) {
        canvas.save();
        // It rises a little as it comes, and sinks as it goes.
        canvas.translate(shapeX, shapeY + (1 - a) * unit * 0.2);
        canvas.scale(unit, unit);
        if (a > 0.01) {
          paints.hood.setAlphaf(a * 0.97);
          canvas.drawPath(shapes.hood, paints.hood);
          paints.rim.setAlphaf(a * 0.4);
          canvas.drawPath(shapes.hood, paints.rim);
          paints.face.setAlphaf(a);
          canvas.drawPath(shapes.face, paints.face);
          paints.grille.setAlphaf(a);
          canvas.drawPath(shapes.grille, paints.grille);
        }
        if (e > 0.01) {
          paints.eyeGlow.setAlphaf(e);
          canvas.drawPath(shapes.eyes, paints.eyeGlow);
          paints.eye.setAlphaf(e);
          canvas.drawPath(shapes.eyes, paints.eye);
        }
        canvas.restore();
      }
    }
    return recorder.finishRecordingAsPicture();
  });

  const rootStyle = useAnimatedStyle(() => ({ opacity: out.get() }));

  // A short jolt as they land.
  const shake = useAnimatedStyle(() => {
    const s = t.get() - LAND;
    const k = s > 0 && s < 0.16 ? 1 - s / 0.16 : 0;
    return { transform: [{ translateY: Math.sin(s * 90) * 4 * k }] };
  });

  // Dropped in from above, faster as they fall; a squash on landing; with a rival, a step back from it.
  const heroStyle = useAnimatedStyle(() => {
    const v = t.get();
    const fall = clamp01(v / LAND);
    const drop = (1 - fall * fall) * (height * 0.6);
    const land = clamp01((v - LAND) / 0.18);
    const squash = v < LAND ? 0 : (1 - land) * (1 - land);
    const back = rival ? easeOut(clamp01((v - FLINCH) / 0.25)) : 0;
    return {
      transform: [
        { translateX: -back * width * 0.05 },
        { translateY: -drop },
        { scaleX: 1 + 0.05 * squash },
        { scaleY: 1 - 0.07 * squash },
      ],
    };
  });

  // The ring kicked out from their feet as they land.
  const ringStyle = useAnimatedStyle(() => {
    const v = t.get();
    const k = clamp01((v - LAND) / 0.45);
    return {
      opacity: v < LAND ? 0 : (1 - k) * 0.9,
      transform: [{ scaleX: 0.3 + 1.3 * easeOut(k) }, { scaleY: 0.3 + 1.3 * easeOut(k) }],
    };
  });

  const titleStyle = useAnimatedStyle(() => {
    const v = t.get();
    const k = easeOut(clamp01((v - TITLE) / 0.35));
    const dim = rival ? clamp01((v - FLINCH) / 0.3) : 0;
    return { opacity: k * (1 - 0.55 * dim), transform: [{ translateY: (1 - k) * 14 }] };
  });

  const lineStyle = useAnimatedStyle(() => {
    const k = easeOut(clamp01((t.get() - LINE) / 0.35));
    return { opacity: k, transform: [{ translateY: (1 - k) * 10 }] };
  });

  return (
    <Animated.View entering={FadeIn.duration(150)} style={[StyleSheet.absoluteFill, rootStyle]}>
      <Pressable
        style={styles.flex}
        onPress={skipAhead}
        accessibilityRole="button"
        accessibilityLabel={`Your ${year}`}
        accessibilityHint="Skips to the end of the intro">
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Backdrop width={width} height={height} progress={still} pages={1} />
        </View>
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Picture picture={picture} />
        </Canvas>
        <Animated.View
          pointerEvents="box-none"
          style={[styles.flex, styles.column, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 12 }, shake]}>
          <Animated.View style={[styles.top, titleStyle]}>
            <WText kind="number">{year}</WText>
            <WText kind="unit">Your year</WText>
          </Animated.View>
          <View style={[styles.stage, { height: heroH }]} onLayout={(e) => setStageY(e.nativeEvent.layout.y)}>
            <Animated.View
              style={[styles.ring, { width: heroH * 0.7, height: heroH * 0.14, top: heroH * 0.9, borderRadius: heroH }, ringStyle]}
            />
            <Animated.View style={[styles.squash, { width: heroW, height: heroH }, heroStyle]}>
              <CharacterCanvas
                look={me.look}
                seed={me.seed}
                width={heroW}
                costume={costume}
                motion={powerFor(costume)}
                clock={heroClock}
                fps={30}
              />
            </Animated.View>
          </View>
          <View style={styles.bottom} pointerEvents="none">
            {rival ? (
              <Animated.View style={lineStyle}>
                <WText kind="body" style={styles.centerText}>
                  Someone kept pace with you all year…
                </WText>
              </Animated.View>
            ) : null}
          </View>
          <View style={styles.footer} pointerEvents="box-none">
            {held ? (
              <Animated.View entering={FadeIn.duration(200)}>
                <NextButton label="Next" onPress={() => finish(FADE_MS)} />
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
  column: { alignItems: 'center', overflow: 'hidden' },
  top: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 8 },
  stage: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  squash: { transformOrigin: 'center bottom' },
  ring: { position: 'absolute', borderWidth: 2, borderColor: C.green },
  bottom: { flex: 1, alignItems: 'center', paddingTop: 16, paddingHorizontal: 32 },
  footer: { alignSelf: 'stretch', paddingHorizontal: 20, minHeight: 56, justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  skip: { opacity: 0.55, textAlign: 'center' },
});
