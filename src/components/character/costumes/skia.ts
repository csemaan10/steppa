// Hero costumes on the Skia renderer: each costume's fixed shapes parsed once, and the worklets that
// draw them each frame by moving the canvas into the rig's frames (no new paths or objects per frame).

import { ClipOp, Skia, StrokeCap, type SkCanvas, type SkPaint, type SkPath } from '@shopify/react-native-skia';

import type { Frame, Motion } from '@/components/character/rig';
import type { CostumeKey } from '@/lib/costumes';
import { BOOT_TOP, BOOT_WIDTH, COSTUME_SPECS, SLOTS, TORSO_CLIP, TORSO_CLIP_SIT, layerShown, type Layer, type Slot } from './specs';

type PaintMaker = (color: string, stroke?: number, alpha?: number, cap?: StrokeCap) => SkPaint;

/** A layer ready to draw: its shape, paint, and the fixed moves it makes in its frame. */
export type DrawLayer = {
  path: SkPath;
  paint: SkPaint;
  /** Moved by (tx, ty) and turned by deg first, when `moved`. */
  moved: boolean;
  tx: number;
  ty: number;
  deg: number;
  /** Swings by `spread` degrees about (px, py) at the top of a cheer hop (0 = never). */
  spread: number;
  px: number;
  py: number;
  /** Part of a cape (left out when the move flies its own). */
  cape: boolean;
  /** Hangs down from the shoulders (shortened when sitting cross-legged). */
  hangs: boolean;
};

export type CostumeKit = {
  key: CostumeKey;
  layers: Record<Slot, DrawLayer[]>;
  boots: SkPaint | null;
  torsoClip: SkPath;
  torsoClipSit: SkPath;
  /** Whether the shapes open out on this move (cheer). */
  cheer: boolean;
  /** Whether it has a cape (shown in the costume's colour where a move flies its own). */
  cape: boolean;
};

type Parsed = { layer: Layer; path: SkPath };
/** Each costume's shapes, parsed the first time it's worn and shared by every character. */
const parsedCache = new Map<CostumeKey, Record<Slot, Parsed[]>>();
let clips: { stand: SkPath; sit: SkPath } | null = null;

function parse(d: string): SkPath {
  return Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
}

function parsed(key: CostumeKey): Record<Slot, Parsed[]> {
  let p = parsedCache.get(key);
  if (!p) {
    const spec = COSTUME_SPECS[key];
    p = Object.fromEntries(SLOTS.map((slot) => [slot, (spec.layers[slot] ?? []).map((layer) => ({ layer, path: parse(layer.d) }))])) as Record<
      Slot,
      Parsed[]
    >;
    parsedCache.set(key, p);
  }
  return p;
}

/** Everything a costume needs to draw in one move: built once per look, costume and move. */
export function costumeKit(key: CostumeKey, motion: Motion, makePaint: PaintMaker): CostumeKit {
  const spec = COSTUME_SPECS[key];
  const shapes = parsed(key);
  clips ??= { stand: parse(TORSO_CLIP), sit: parse(TORSO_CLIP_SIT) };
  const layers = Object.fromEntries(
    SLOTS.map((slot) => [
      slot,
      shapes[slot]
        .filter(({ layer }) => layerShown(layer, motion))
        // Gauntlets would sit over the arms where folded arms tuck the hands away.
        .filter(() => !(slot === 'cuff' && motion === 'p-crossed'))
        .map(({ layer: l, path }): DrawLayer => ({
          path,
          paint: makePaint(l.color, l.stroke, l.alpha ?? 1, l.butt ? StrokeCap.Butt : StrokeCap.Round),
          moved: !!l.at,
          tx: l.at ? l.at[0] : 0,
          ty: l.at ? l.at[1] : 0,
          deg: l.at ? l.at[2] : 0,
          spread: l.spread ?? 0,
          px: l.pivot ? l.pivot[0] : 0,
          py: l.pivot ? l.pivot[1] : 0,
          cape: !!l.cape,
          hangs: !!l.cape || !!l.pivot || !!l.hangs,
        })),
    ])
  ) as Record<Slot, DrawLayer[]>;
  return {
    key,
    layers,
    boots: spec.suit.boots ? makePaint(spec.suit.boots, BOOT_WIDTH, 1, StrokeCap.Butt) : null,
    torsoClip: clips.stand,
    torsoClipSit: clips.sit,
    cheer: motion === 'cheer',
    cape: !!spec.cape,
  };
}

function drawLayers(canvas: SkCanvas, list: DrawLayer[], open: number, skipCape: boolean, sitting: boolean) {
  'worklet';
  for (let i = 0; i < list.length; i++) {
    const L = list[i]!;
    if (skipCape && L.cape) continue;
    const swing = open !== 0 && L.spread !== 0;
    const fold = sitting && L.hangs;
    if (!L.moved && !swing && !fold) {
      canvas.drawPath(L.path, L.paint);
      continue;
    }
    canvas.save();
    // Sitting, anything hanging from the shoulders drapes shorter instead of hanging below the lap.
    if (fold) {
      canvas.translate(0, -6.4);
      canvas.scale(1, 0.62);
      canvas.translate(0, 6.4);
    }
    if (swing) canvas.rotate(L.spread * open, L.px, L.py);
    if (L.moved) {
      canvas.translate(L.tx, L.ty);
      canvas.rotate(L.deg, 0, 0);
    }
    canvas.drawPath(L.path, L.paint);
    canvas.restore();
  }
}

function inBody(canvas: SkCanvas, F: Frame) {
  'worklet';
  canvas.save();
  canvas.translate(F.chestX as number, F.chestY as number);
  canvas.rotate(F.bodyDeg as number, 0, 0);
}

function inHeadFrame(canvas: SkCanvas, F: Frame) {
  'worklet';
  canvas.save();
  canvas.translate(F.headX as number, F.headY as number);
  canvas.rotate(F.headDeg as number, 0, 0);
  canvas.translate(F.faceDx as number, 0);
}

/** Behind everything: capes, a shield, wings, coat tails; then a hood's back. */
export function drawCostumeBack(canvas: SkCanvas, F: Frame, C: CostumeKit) {
  'worklet';
  const back = C.layers.back;
  if (back.length) {
    // Opens a little even at the bottom of a hop, and most at the top; a power move (flight, a
    // billowing cape) sets its own.
    const open = C.cheer ? 0.3 + 0.7 * (F.air as number) : typeof F.open === 'number' ? F.open : 0;
    inBody(canvas, F);
    drawLayers(canvas, back, open, typeof F.cape === 'string', F.crossLegged === 1);
    canvas.restore();
  }
  if (C.layers.headBack.length) {
    inHeadFrame(canvas, F);
    drawLayers(canvas, C.layers.headBack, 0, false, false);
    canvas.restore();
  }
}

/** Boots up each shin, before the shoes go on. */
export function drawCostumeBoots(canvas: SkCanvas, F: Frame, C: CostumeKit) {
  'worklet';
  if (!C.boots) return;
  const fx = F.footLX as number;
  const fy = F.footLY as number;
  const gx = F.footRX as number;
  const gy = F.footRY as number;
  canvas.drawLine(fx + ((F.kneeLX as number) - fx) * BOOT_TOP, fy + ((F.kneeLY as number) - fy) * BOOT_TOP, fx, fy, C.boots);
  canvas.drawLine(gx + ((F.kneeRX as number) - gx) * BOOT_TOP, gy + ((F.kneeRY as number) - gy) * BOOT_TOP, gx, gy, C.boots);
}

/** Over the torso: trims and plates kept inside it, then anything hung on the belt. */
export function drawCostumeBody(canvas: SkCanvas, F: Frame, C: CostumeKit) {
  'worklet';
  inBody(canvas, F);
  if (C.layers.body.length) {
    canvas.save();
    canvas.clipPath(F.crossLegged === 1 ? C.torsoClipSit : C.torsoClip, ClipOp.Intersect, true);
    drawLayers(canvas, C.layers.body, 0, false, false);
    canvas.restore();
  }
  drawLayers(canvas, C.layers.hip, 0, false, false);
  canvas.restore();
}

/** Pauldrons over the tops of the arms. */
export function drawCostumeShoulders(canvas: SkCanvas, F: Frame, C: CostumeKit) {
  'worklet';
  if (!C.layers.shoulders.length) return;
  inBody(canvas, F);
  drawLayers(canvas, C.layers.shoulders, 0, false, false);
  canvas.restore();
}

/** Gauntlets on both forearms and whatever each hand holds, drawn before the fists close over them. */
export function drawCostumeHands(canvas: SkCanvas, F: Frame, C: CostumeKit) {
  'worklet';
  for (let side = 0; side < 2; side++) {
    const held = side === 0 ? C.layers.handL : C.layers.handR;
    if (!C.layers.cuff.length && !held.length) continue;
    canvas.save();
    if (side === 0) {
      canvas.translate(F.handLX as number, F.handLY as number);
      canvas.rotate(F.handLDeg as number, 0, 0);
    } else {
      canvas.translate(F.handRX as number, F.handRY as number);
      canvas.rotate(F.handRDeg as number, 0, 0);
    }
    drawLayers(canvas, C.layers.cuff, 0, false, false);
    // While the unmask has it off the hand, drawCostumeMaskOff draws it instead.
    if (!(side === 0 && typeof F.maskOn === 'number' && F.maskOn > 0)) drawLayers(canvas, held, 0, false, false);
    canvas.restore();
  }
}

/** Where the mask sits over the face, in the head's frame, and how big it is there. */
const MASK_ON_FACE = { x: 0, y: 0.9, scale: 1.8 };

/**
 * The unmask (rig.ts): the left hand's mask, `F.maskOn` of the way from where it's carried to
 * over the face (1 = on). Drawn over the head and its headgear, under the hand holding it.
 */
export function drawCostumeMaskOff(canvas: SkCanvas, F: Frame, C: CostumeKit) {
  'worklet';
  const k = F.maskOn;
  const held = C.layers.handL;
  if (typeof k !== 'number' || k <= 0 || !held.length) return;
  // Carried: in the hand's frame, moved as the layers' own placement says.
  const L0 = held[0]!;
  const hd = F.handLDeg as number;
  const hr = (hd * Math.PI) / 180;
  const hx = (F.handLX as number) + L0.tx * Math.cos(hr) - L0.ty * Math.sin(hr);
  const hy = (F.handLY as number) + L0.tx * Math.sin(hr) + L0.ty * Math.cos(hr);
  const ha = hd + L0.deg;
  // On: upright over the face, turned with the head.
  const fd = F.headDeg as number;
  const fr = (fd * Math.PI) / 180;
  const ox = (F.faceDx as number) + MASK_ON_FACE.x;
  const oy = MASK_ON_FACE.y;
  const fx = (F.headX as number) + ox * Math.cos(fr) - oy * Math.sin(fr);
  const fy = (F.headY as number) + ox * Math.sin(fr) + oy * Math.cos(fr);
  // The short way round between the two angles.
  const turn = ((((fd - ha) % 360) + 540) % 360) - 180;
  const s = 1 + (MASK_ON_FACE.scale - 1) * k;
  canvas.save();
  canvas.translate(hx + (fx - hx) * k, hy + (fy - hy) * k);
  canvas.rotate(ha + turn * k, 0, 0);
  canvas.scale(s, s);
  for (let i = 0; i < held.length; i++) canvas.drawPath(held[i]!.path, held[i]!.paint);
  canvas.restore();
}

/** Helmets, cowls, masks, visors and circlets, over the face, hair and glasses. */
export function drawCostumeHead(canvas: SkCanvas, F: Frame, C: CostumeKit) {
  'worklet';
  if (!C.layers.head.length) return;
  inHeadFrame(canvas, F);
  drawLayers(canvas, C.layers.head, 0, false, false);
  canvas.restore();
}
