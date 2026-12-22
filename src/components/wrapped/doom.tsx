// Doom, the shape that's been keeping pace: a peaked hood over broad shoulders, and inside it the
// iron mask Mr Doom carries, its eye slits lit green. Drawn in units of its head, the origin at the
// middle of the face. The intro and the rival's glint draw it with the pieces here; DoomFigure is
// the big one, rising out of the dark until its eyes light, then breathing slowly.

import { BlurStyle, Canvas, PaintStyle, Picture, Skia, TileMode, type SkCanvas, type SkPaint } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { C } from '@/components/wrapped/themes/showdown/palette';

export const HOOD =
  'M0 -1.3C0.58 -1.22 0.98 -0.72 0.98 0.05C0.98 0.5 1.08 0.86 1.38 1.14L1.95 1.5L2.5 3.8L-2.5 3.8L-1.95 1.5' +
  'L-1.38 1.14C-1.08 0.86 -0.98 0.5 -0.98 0.05C-0.98 -0.72 -0.58 -1.22 0 -1.3Z';
/** The hood's colour: Mr Doom's green, all but lost in the dark. */
export const HOOD_FILL = '#051309';

// The face is the iron mask Mr Doom carries (costumes/specs.ts), in its own units (centred on 0, 0,
// about 6.6 wide and 8.8 tall), scaled into the hood: a steel plate with angled eye slits, a nose
// ridge, a barred mouth grille and four rivets.
const MASK_PLATE = 'M0 -4.4Q3.2 -4.4 3.3 -1.7L3 1.8Q2.5 3.8 0 4.4Q-2.5 3.8 -3 1.8L-3.3 -1.7Q-3.2 -4.4 0 -4.4Z';
const MASK_SHINE = 'M-2.4 -2.3Q-1.9 -3.8 0 -3.95';
const MASK_EYES = 'M0.55 -1.15L2.45 -1.5L2.35 -0.55L0.6 -0.4ZM-0.55 -1.15L-2.45 -1.5L-2.35 -0.55L-0.6 -0.4Z';
const MASK_NOSE = 'M0 -3.85V-0.7';
const MASK_MOUTH = 'M-1 1.2H1Q1.4 1.2 1.4 1.6V2.85Q1.4 3.25 1 3.25H-1Q-1.4 3.25 -1.4 2.85V1.6Q-1.4 1.2 -1 1.2Z';
const MASK_BARS = 'M-0.7 1.4V3.05M0 1.4V3.05M0.7 1.4V3.05';
const rivet = ([x, y]: number[]) => `M${x! + 0.3} ${y}A0.3 0.3 0 1 0 ${x! - 0.3} ${y}A0.3 0.3 0 1 0 ${x! + 0.3} ${y}Z`;
const MASK_RIVETS = [[2.45, -2.5], [-2.45, -2.5], [2.2, 1.6], [-2.2, 1.6]].map(rivet).join('');
/** Mask units to head units, and how far down the face it sits. */
export const MASK_SCALE = 0.155;
export const MASK_Y = 0.04;

export function doomPath(d: string) {
  return Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
}

export function doomPaint(color: string, opts: { stroke?: number; blur?: number } = {}): SkPaint {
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

export type DoomHead = ReturnType<typeof doomHead>;

/** The mask's paths, in mask units (drawDoomHead places them in the hood): make once. */
export function doomHead() {
  return {
    plate: doomPath(MASK_PLATE),
    shine: doomPath(MASK_SHINE),
    eyes: doomPath(MASK_EYES),
    nose: doomPath(MASK_NOSE),
    mouth: doomPath(MASK_MOUTH),
    bars: doomPath(MASK_BARS),
    rivets: doomPath(MASK_RIVETS),
  };
}

export type DoomHeadPaints = ReturnType<typeof doomHeadPaints>;

/** The mask's paints, in mask units: steel in shadow, the eyes lit green. Make once. */
export function doomHeadPaints() {
  return {
    plate: doomPaint('#343F45'),
    shine: doomPaint('#8C9AA3', { stroke: 0.5 }),
    nose: doomPaint('#232D33', { stroke: 0.4 }),
    dark: doomPaint('#0A0F12'),
    bars: doomPaint('#343F45', { stroke: 0.28 }),
    rivets: doomPaint('#1E272C'),
    edge: doomPaint('#080C0E', { stroke: 0.35 }),
    halo: doomPaint(C.green, { blur: 1.8 }),
    eyeGlow: doomPaint(C.green, { blur: 0.47 }),
    eye: doomPaint(C.mint),
  };
}

/**
 * Draws the mask at the canvas's head origin, in head units: the steel at `a`, the eyes lit at `e`
 * (they can stay on after the rest has gone), their glow swelling with `b`, 0 to 1.
 */
export function drawDoomHead(canvas: SkCanvas, head: DoomHead, p: DoomHeadPaints, a: number, e: number, b = 0) {
  'worklet';
  canvas.save();
  canvas.translate(0, MASK_Y);
  canvas.scale(MASK_SCALE, MASK_SCALE);
  if (a > 0.01) {
    p.plate.setAlphaf(a);
    canvas.drawPath(head.plate, p.plate);
    p.shine.setAlphaf(a * 0.45);
    canvas.drawPath(head.shine, p.shine);
    p.nose.setAlphaf(a);
    canvas.drawPath(head.nose, p.nose);
    p.dark.setAlphaf(a);
    canvas.drawPath(head.mouth, p.dark);
    canvas.drawPath(head.eyes, p.dark);
    p.bars.setAlphaf(a);
    canvas.drawPath(head.bars, p.bars);
    p.rivets.setAlphaf(a);
    canvas.drawPath(head.rivets, p.rivets);
    p.edge.setAlphaf(a);
    canvas.drawPath(head.plate, p.edge);
  }
  if (e > 0.01) {
    // A wide, faint wash of green round the eyes, a tighter glow, then the slits themselves.
    p.halo.setAlphaf(e * (0.16 + 0.1 * b));
    canvas.drawPath(head.eyes, p.halo);
    p.eyeGlow.setAlphaf(e * (0.8 + 0.2 * b));
    canvas.drawPath(head.eyes, p.eyeGlow);
    p.eye.setAlphaf(e);
    canvas.drawPath(head.eyes, p.eye);
  }
  canvas.restore();
}

/** The figure's shoulders fade into the dark from here down (in head units). */
const FADE_FROM = 1.6;
const FADE_TO = 3.6;

// Its timeline, in seconds from when it starts.
/** Rising out of the dark. */
const RISE = 1.1;
/** The eyes catch: a stutter, then lit. */
const EYES = 1.25;
const END = 1.7;
/** One slow breath of the eyes' glow, in and out. */
const BREATH_MS = 2200;

function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** The eyes: two stutters, then on. */
export function doomEyes(s: number): number {
  'worklet';
  if (s < 0) return 0;
  if (s < 0.06) return 0.7;
  if (s < 0.14) return 0.05;
  if (s < 0.2) return 0.9;
  if (s < 0.27) return 0.15;
  return clamp01((s - 0.27) / 0.12);
}

type Props = {
  /** The canvas's width; it's as tall as it is wide. */
  size: number;
  /** Plays when true, and again each time it turns true. */
  play: boolean;
  /** Milliseconds before it starts. */
  delay?: number;
  /** Skipped ahead: jump to the end, eyes lit, breathing. */
  settled?: boolean;
};

/**
 * Doom, big and centred, rising out of the dark with a green rim until its eyes catch, then
 * breathing. With reduced motion it's simply there, eyes lit.
 */
export function DoomFigure({ size, play, delay = 0, settled = false }: Props) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  const breath = useSharedValue(0);

  useEffect(() => {
    if (!play) return;
    if (reduceMotion) {
      t.set(END);
      return;
    }
    t.set(0);
    t.set(withDelay(delay, withTiming(END, { duration: END * 1000, easing: Easing.linear, reduceMotion: ReduceMotion.Never })));
    breath.set(0);
    breath.set(
      withDelay(
        delay + END * 1000,
        withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true)
      )
    );
    return () => cancelAnimation(breath);
  }, [play, delay, reduceMotion, t, breath]);

  useEffect(() => {
    if (!settled || t.get() >= END) return;
    t.set(END);
    if (reduceMotion) return;
    breath.set(0);
    breath.set(withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [settled, reduceMotion, t, breath]);

  // The head sits a third of the way down; the shoulders run off the bottom into the dark.
  const unit = size / 5.4;
  const ox = size / 2;
  const oy = unit * 1.55;

  const [paints] = useState(() => {
    const hood = doomPaint(HOOD_FILL);
    hood.setShader(
      Skia.Shader.MakeLinearGradient(
        Skia.Point(0, FADE_FROM),
        Skia.Point(0, FADE_TO),
        [Skia.Color(HOOD_FILL), Skia.Color('rgba(5,19,9,0)')],
        null,
        TileMode.Clamp
      )
    );
    const rim = doomPaint(C.green, { stroke: 0.03 });
    rim.setShader(
      Skia.Shader.MakeLinearGradient(
        Skia.Point(0, FADE_FROM - 0.6),
        Skia.Point(0, FADE_TO - 0.8),
        [Skia.Color(C.green), Skia.Color('rgba(52,226,122,0)')],
        null,
        TileMode.Clamp
      )
    );
    return { hood, rim, head: doomHeadPaints() };
  });
  const shapes = useMemo(() => ({ hood: doomPath(HOOD), head: doomHead() }), []);

  const picture = useDerivedValue(() => {
    const v = t.get();
    const b = breath.get();
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size));
    const a = clamp01(v / RISE);
    const rise = 1 - a * (2 - a);
    if (a > 0.01) {
      canvas.save();
      canvas.translate(ox, oy + rise * unit * 0.6);
      canvas.scale(unit, unit);
      paints.hood.setAlphaf(a);
      canvas.drawPath(shapes.hood, paints.hood);
      paints.rim.setAlphaf(a * (0.45 + 0.15 * b));
      canvas.drawPath(shapes.hood, paints.rim);
      drawDoomHead(canvas, shapes.head, paints.head, a, doomEyes(v - EYES), b);
      canvas.restore();
    }
    return recorder.finishRecordingAsPicture();
  });

  return (
    <Canvas pointerEvents="none" style={{ width: size, height: size }}>
      <Picture picture={picture} />
    </Canvas>
  );
}

/** When the figure's eyes catch, in milliseconds after it starts: for timing things to them. */
export const DOOM_EYES_MS = EYES * 1000;
