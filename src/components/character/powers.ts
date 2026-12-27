// Hero power moves' effects on the Skia renderer: beams, bolts, trails, illusions and storms, drawn
// into the same scene picture as the character from the frame keys the rig sets (pw…). Paints and
// fixed shapes are made once per kit; drawing only moves the canvas and changes alphas for a moment.

import { Skia, StrokeCap, type SkCanvas, type SkPaint, type SkPath } from '@shopify/react-native-skia';

import type { CostumeKit } from '@/components/character/costumes/skia';
import { FIELD_BOWS, type Frame } from '@/components/character/rig';
import type { CostumeKey } from '@/lib/costumes';

type PaintMaker = (color: string, stroke?: number, alpha?: number, cap?: StrokeCap) => SkPaint;

export type PowerKit = {
  key: CostumeKey;
  p: Record<string, SkPaint>;
  /** Fixed shapes centred on the origin. Magnet: a bolt, a nut and a plate. Web: the splat. */
  bits: SkPath[];
};

const TAU = Math.PI * 2;

/** See-through copies of the figure (illusions, afterimages): a fill and an edge in two greens or purples. */
function ghostPaints(M: PaintMaker, fill: string, edge: string, alpha: number): Record<string, SkPaint> {
  return {
    gLayer: M('#FFFFFF', undefined, alpha),
    gFill: M(fill),
    gLegs: M(fill, 4.2),
    gTorso: M(fill, 11),
    gArms: M(fill, 3.4),
    gEdge: M(edge, 1.4),
    gEdgeLegs: M(edge, 5.6),
    gEdgeTorso: M(edge, 12.4),
    gEdgeArms: M(edge, 4.8),
  };
}

/** Paints for one costume's power, made once. */
export function powerKit(key: CostumeKey, makePaint: PaintMaker): PowerKit {
  const M = makePaint;
  const common = {
    white: M('#FFFFFF'),
    whiteLine: M('#FFFFFF', 0.6),
  };
  const by: Record<CostumeKey, () => Record<string, SkPaint>> = {
    armour: () => ({
      glow: M('#80DEEA', undefined, 0.5),
      beamGlow: M('#4DD0E1', 6.4, 0.35),
      beamMid: M('#B2EBF2', 3, 0.9),
      beamCore: M('#FFFFFF', 1.3),
      ring: M('#FFFFFF', 0.9),
      mote: M('#E0F7FA'),
    }),
    ironmask: () => ({
      glow: M('#00E676', undefined, 0.45),
      beamGlow: M('#00E676', 6, 0.22),
      strandGlow: M('#00C853', 2.8, 0.4),
      strand: M('#B9F6CA', 0.9),
      mote: M('#B9F6CA'),
    }),
    captain: () => ({
      trail: M('#90CAF9', 3, 0.4),
      trailCore: M('#FFFFFF', 0.8, 0.8),
      rays: M('#FFF59D', 0.8),
      flash: M('#FFFDE7', undefined, 0.8),
    }),
    thunder: () => ({
      glow: M('#82B1FF', undefined, 0.45),
      boltGlow: M('#82B1FF', 3.4, 0.6),
      boltCore: M('#FFFFFF', 0.95),
      crackle: M('#E3F2FD', 0.45),
      flash: M('#E3F2FD', undefined, 0.6),
    }),
    claws: () => ({}),
    visor: () => ({
      beamWide: M('#FF1744', 7, 0.22),
    }),
    cards: () => ({
      trail: M('#FF4FD8', 1.8, 0.45),
      rays: M('#FF80E5', 0.8),
      ring: M('#FF4FD8', 1),
      sparkle: M('#FFE0F7', 0.5),
      flash: M('#FFFFFF', undefined, 0.85),
    }),
    panther: () => ({
      ...ghostPaints(M, '#7C4DFF', '#D1C4E9', 0.45),
      limbs: M('#B388FF', 6.6, 0.45),
      torso: M('#B388FF', 13.4, 0.45),
      rim: M('#B388FF', 2.4, 0.45),
      trail: M('#9C6BFF', 7, 0.3),
      trailCore: M('#EDE7F6', 1.4, 0.9),
      ring: M('#B388FF', 1.1),
      rays: M('#E1BEE7', 0.7),
      spark: M('#D1C4E9', 0.45),
    }),
    wings: () => ({
      streak: M('#FFFFFF', 0.7, 0.85),
      dust: M('#BCAAA4', undefined, 0.5),
    }),
    horns: () => ({
      ...ghostPaints(M, '#69F0AE', '#00A152', 0.55),
      glow: M('#69F0AE', undefined, 0.45),
      ring: M('#00E676', 0.5),
      sparkle: M('#00C853', 0.7),
      mote: M('#E8FFE8'),
    }),
    magnet: () => ({
      field: M('#E040FB', 0.5, 0.5),
      dot: M('#F8BBF0'),
      ring: M('#E040FB', 0.6),
      bit: M('#90A4AE'),
      bitEdge: M('#455A64', 0.3),
    }),
    weather: () => ({
      cloud: M('#546E7A'),
      cloudTop: M('#78909C'),
      cloudFlash: M('#ECEFF1', undefined, 0.55),
      boltGlow: M('#81D4FA', 3.4, 0.6),
      boltCore: M('#FFFFFF', 0.95),
      ground: M('#E1F5FE', undefined, 0.55),
      windEdge: M('#90A4AE', 1.8, 0.45),
      wind: M('#FFFFFF', 0.8, 0.9),
    }),
    web: () => ({
      lineEdge: M('#37474F', 1.4, 0.4),
      line: M('#FFFFFF', 0.62),
      splatEdge: M('#37474F', 1.1, 0.35),
      splat: M('#FFFFFF', 0.5),
      ball: M('#F5F7F8'),
      ballEdge: M('#607D8B', 0.35),
      puff: M('#FFFFFF', 0.45),
    }),
    four: () => ({
      streakEdge: M('#0D47A1', 1.7, 0.35),
      streak: M('#FFFFFF', 0.7),
      ring: M('#FFFFFF', 0.8),
      rays: M('#FFE082', 0.8),
      flash: M('#FFFFFF', undefined, 0.85),
    }),
  };
  const parse = (d: string) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
  return {
    key,
    p: { ...common, ...by[key]() },
    bits:
      key === 'magnet'
        ? [
            // A bolt: a shank and a head.
            parse('M-1.6 -0.4H1V0.4H-1.6ZM1 -1H1.8V1H1Z'),
            // A nut: a hexagon with a hole.
            parse('M1.2 0L0.6 1.04L-0.6 1.04L-1.2 0L-0.6 -1.04L0.6 -1.04ZM0.45 0A0.45 0.45 0 1 0 -0.45 0A0.45 0.45 0 1 0 0.45 0Z'),
            // A bent plate.
            parse('M-1.4 -1L1.3 -0.7L1.5 1L-1.2 1.1Z'),
          ]
        : key === 'web'
          ? [parse(splatShape())]
          : [],
  };
}

/** A web splat of radius about 7 round the origin: uneven spokes, and rings sagging between them. */
function splatShape(): string {
  const n = 9;
  const spokes: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.35 * (rnd(i + 3) - 0.5);
    spokes.push([a, 7.5 * (0.8 + 0.2 * rnd(i + 11))]);
  }
  const at = (a: number, r: number) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  let d = '';
  for (const [a, r] of spokes) d += `M0 0L${at(a!, r!)}`;
  for (const ring of [0.3, 0.6, 0.9]) {
    for (let i = 0; i < n; i++) {
      const [a0, r0] = spokes[i]!;
      const [a1, r1] = spokes[(i + 1) % n]!;
      const a1u = a1! < a0! ? a1! + TAU : a1!;
      d += `M${at(a0!, r0! * ring)}Q${at((a0! + a1u) / 2, ((r0! + r1!) / 2) * ring * 0.78)} ${at(a1!, r1! * ring)}`;
    }
  }
  return d;
}

/** Sets a paint's alpha to `a` times its own; returns its own, to put back. */
function dim(p: SkPaint, a: number): number {
  'worklet';
  const base = p.getAlphaf();
  p.setAlphaf(base * a);
  return base;
}

function svg(F: Frame, key: string): SkPath | null {
  'worklet';
  const d = F[key];
  return typeof d === 'string' ? Skia.Path.MakeFromSVGString(d) : null;
}

/** Strokes a path in its glow then its core, at `a` of their own alphas. */
function glowPath(canvas: SkCanvas, path: SkPath | null, glow: SkPaint, core: SkPaint, a: number) {
  'worklet';
  if (!path || a <= 0.01) return;
  const g = dim(glow, a);
  canvas.drawPath(path, glow);
  glow.setAlphaf(g);
  const c = dim(core, a);
  canvas.drawPath(path, core);
  core.setAlphaf(c);
}

/** Short rays bursting out from (x, y) as `u` runs 0 → 1, fading. */
function rays(canvas: SkCanvas, paint: SkPaint, x: number, y: number, u: number, n: number, reach: number, turn: number) {
  'worklet';
  if (u < 0 || u >= 1) return;
  const out = 1 - (1 - u) * (1 - u);
  const base = dim(paint, 1 - u);
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU;
    const r0 = reach * (0.25 + 0.55 * out);
    const r1 = reach * (0.45 + 0.75 * out);
    canvas.drawLine(x + r0 * Math.cos(a), y + r0 * Math.sin(a), x + r1 * Math.cos(a), y + r1 * Math.sin(a), paint);
  }
  paint.setAlphaf(base);
}

/** A four-point twinkle of radius r at (x, y). */
function sparkle(canvas: SkCanvas, paint: SkPaint, x: number, y: number, r: number) {
  'worklet';
  canvas.drawLine(x - r, y, x + r, y, paint);
  canvas.drawLine(x, y - r, x, y + r, paint);
}

function clamp01(v: number): number {
  'worklet';
  return Math.min(1, Math.max(0, v));
}

/** A repeatable pseudo-random number in [0, 1). */
function rnd(n: number): number {
  'worklet';
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** A charging palm: a glow and a white core, and motes drawn in toward it. */
function palm(canvas: SkCanvas, P: Record<string, SkPaint>, x: number, y: number, charge: number, motes: boolean, t: number) {
  'worklet';
  if (charge <= 0.01) return;
  const g = dim(P.glow!, charge);
  canvas.drawCircle(x, y, 1.6 + 2.6 * charge, P.glow!);
  P.glow!.setAlphaf(g);
  canvas.drawCircle(x, y, 0.7 + 1 * charge, P.white!);
  if (motes) {
    for (let i = 0; i < 5; i++) {
      const q = (t * 2.2 + i / 5) % 1;
      const a = (i * TAU) / 5 + t * 5;
      const r = 1.5 + 7 * (1 - q);
      const m = dim(P.mote!, q);
      canvas.drawCircle(x + r * Math.cos(a), y + r * Math.sin(a), 0.45 + 0.3 * q, P.mote!);
      P.mote!.setAlphaf(m);
    }
  }
}

/**
 * See-through copies of the figure as it is now (the horns' illusions, the panther's afterimages),
 * moved by (pwGhX#, pwGhY#) at opacity pwGhO#: each a solid silhouette with an edge, faded as one.
 */
function ghosts(canvas: SkCanvas, F: Frame, K: PowerKit, C: CostumeKit | null) {
  'worklet';
  const P = K.p;
  const o0 = F.pwGhO0 as number;
  const o1 = F.pwGhO1 as number;
  if (!(o0 > 0.01) && !(o1 > 0.01)) return;
  const legs = svg(F, 'legs');
  const torso = svg(F, 'torso');
  const hem = svg(F, 'hem');
  const arms = svg(F, 'arms');
  const hands = svg(F, 'hands');
  const head = svg(F, 'head');
  // Everything once in the edge paints (wider), then again in the fills.
  const parts = (edge: boolean) => {
    const fillP = edge ? P.gEdge! : P.gFill!;
    if (C) {
      canvas.save();
      canvas.translate(F.chestX as number, F.chestY as number);
      canvas.rotate(F.bodyDeg as number, 0, 0);
      const back = C.layers.back;
      for (let j = 0; j < back.length; j++) {
        const L = back[j]!;
        if (L.cape && typeof F.cape === 'string') continue;
        canvas.save();
        if (L.spread !== 0 && typeof F.open === 'number') canvas.rotate(L.spread * (F.open as number), L.px, L.py);
        if (L.moved) {
          canvas.translate(L.tx, L.ty);
          canvas.rotate(L.deg, 0, 0);
        }
        canvas.drawPath(L.path, fillP);
        canvas.restore();
      }
      canvas.restore();
    }
    if (legs) canvas.drawPath(legs, edge ? P.gEdgeLegs! : P.gLegs!);
    if (torso) canvas.drawPath(torso, edge ? P.gEdgeTorso! : P.gTorso!);
    if (hem) canvas.drawPath(hem, fillP);
    if (arms) canvas.drawPath(arms, edge ? P.gEdgeArms! : P.gArms!);
    if (hands) canvas.drawPath(hands, fillP);
    if (head) canvas.drawPath(head, fillP);
    if (C) {
      canvas.save();
      canvas.translate(F.headX as number, F.headY as number);
      canvas.rotate(F.headDeg as number, 0, 0);
      const hl = C.layers.head;
      for (let j = 0; j < hl.length; j++) {
        if (!hl[j]!.moved) canvas.drawPath(hl[j]!.path, fillP);
      }
      canvas.restore();
    }
  };
  for (let i = 0; i < 2; i++) {
    const a = (i === 0 ? o0 : o1) as number;
    if (!(a > 0.01)) continue;
    const base = dim(P.gLayer!, a);
    canvas.saveLayer(P.gLayer!);
    canvas.translate(F['pwGhX' + i] as number, F['pwGhY' + i] as number);
    parts(true);
    parts(false);
    canvas.restore();
    P.gLayer!.setAlphaf(base);
  }
}

/** Magnet: the metal bits circling the figure, those behind it (front = false) or in front. */
function bits(canvas: SkCanvas, F: Frame, K: PowerKit, front: boolean) {
  'worklet';
  const P = K.p;
  const u = F.pwU as number;
  const t = F.pwT as number;
  const cx = F.pwCX as number;
  const cy = F.pwCY as number;
  for (let i = 0; i < 6; i++) {
    const a = TAU * (u + i / 6);
    if (Math.sin(a) > 0 !== front) continue;
    canvas.save();
    canvas.translate(cx + 23 * Math.cos(a), cy + 6 + 4.5 * Math.sin(a) + 1.5 * Math.sin(TAU * 2 * u + i));
    canvas.rotate(t * 240 + i * 60, 0, 0);
    const s = front ? 1.4 : 1.1;
    canvas.scale(s, s);
    const b = K.bits[i % 3]!;
    canvas.drawPath(b, P.bit!);
    canvas.drawPath(b, P.bitEdge!);
    canvas.restore();
  }
}

/** A point on the magnet's field line from one hand to the other, bowed through (cx, cy). */
function fieldAt(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, s: number, out: number[]) {
  'worklet';
  const k = 1 - s;
  out[0] = k * k * x0 + 2 * k * s * cx + s * s * x1;
  out[1] = k * k * y0 + 2 * k * s * cy + s * s * y1;
}


/** Power effects behind the figure (drawn right after its shadow). */
export function drawPowerBack(canvas: SkCanvas, F: Frame, K: PowerKit, C: CostumeKit | null) {
  'worklet';
  const P = K.p;
  const k = K.key;
  if (k === 'captain') {
    const trail = svg(F, 'pwTrail');
    glowPath(canvas, trail, P.trail!, P.trailCore!, 1);
  } else if (k === 'cards') {
    const trail = svg(F, 'pwTrail');
    if (trail) canvas.drawPath(trail, P.trail!);
  } else if (k === 'visor') {
    const o = (F.beamO as number) * (F.pwPulse as number);
    const beam = svg(F, 'beam');
    if (beam && o > 0.01) {
      const b = dim(P.beamWide!, o);
      canvas.drawPath(beam, P.beamWide!);
      P.beamWide!.setAlphaf(b);
    }
  } else if (k === 'panther') {
    const g = (F.pwGlow as number) * (0.8 + 0.2 * Math.sin((F.pwT as number) * 18));
    if (g > 0.01) {
      // The suit's outline glows with stored energy.
      const legs = svg(F, 'legs');
      const arms = svg(F, 'arms');
      const torso = svg(F, 'torso');
      const head = svg(F, 'head');
      const hands = svg(F, 'hands');
      const a = dim(P.limbs!, g);
      if (legs) canvas.drawPath(legs, P.limbs!);
      if (arms) canvas.drawPath(arms, P.limbs!);
      P.limbs!.setAlphaf(a);
      const b = dim(P.torso!, g);
      if (torso) canvas.drawPath(torso, P.torso!);
      P.torso!.setAlphaf(b);
      const c = dim(P.rim!, g);
      if (head) canvas.drawPath(head, P.rim!);
      if (hands) canvas.drawPath(hands, P.rim!);
      P.rim!.setAlphaf(c);
    }
    glowPath(canvas, svg(F, 'pwTrail'), P.trail!, P.trailCore!, 1);
    ghosts(canvas, F, K, C);
  } else if (k === 'wings') {
    const v = F.pwVel as number;
    if (Math.abs(v) > 0.05) {
      const cx = F.pwCX as number;
      const cy = F.pwCY as number;
      const side = v > 0 ? -1 : 1;
      const a = dim(P.streak!, Math.min(1, Math.abs(v) * 1.4));
      for (let i = 0; i < 4; i++) {
        const y = cy - 12 + i * 7;
        const x0 = cx + side * (11 + 3 * (i % 2));
        canvas.drawLine(x0, y, x0 + side * (8 + 6 * Math.abs(v) + 3 * ((i + 1) % 2)), y, P.streak!);
      }
      P.streak!.setAlphaf(a);
    }
    const d = F.pwDust as number;
    if (d >= 0 && d < 1) {
      const a = dim(P.dust!, 1 - d);
      for (let s = -1; s <= 1; s += 2) canvas.drawCircle(30 + s * (5 + 12 * d), 57.6 - 1.5 * d, 1.4 + 2.2 * d, P.dust!);
      P.dust!.setAlphaf(a);
    }
  } else if (k === 'horns') {
    ghosts(canvas, F, K, C);
  } else if (k === 'magnet') {
    const field = svg(F, 'pwField');
    if (field) canvas.drawPath(field, P.field!);
    bits(canvas, F, K, false);
  } else if (k === 'weather') {
    const u = F.pwU as number;
    const storm = F.pwStorm as number;
    for (let i = 0; i < 4; i++) {
      const x = 2 + 21 * i + 2.5 * Math.sin(TAU * u + i * 1.7);
      const y = 5 + 0.8 * Math.sin(TAU * 2 * u + i);
      canvas.drawCircle(x - 5, y + 1.2, 4.2, P.cloud!);
      canvas.drawCircle(x + 5, y + 1.2, 4.2, P.cloud!);
      canvas.drawCircle(x, y - 0.6, 5.4, P.cloud!);
      canvas.drawCircle(x - 1.2, y - 2.2, 3.4, P.cloudTop!);
      if (storm && F.pwBoltO) canvas.drawCircle(x, y, 5, P.cloudFlash!);
    }
    if (F.pwBoltO) {
      glowPath(canvas, svg(F, 'pwBolt'), P.boltGlow!, P.boltCore!, 1);
      canvas.drawOval(Skia.XYWHRect((F.pwBoltX as number) - 7, 57.3, 14, 2.6), P.ground!);
    }
    glowPath(canvas, svg(F, 'pwWindB'), P.windEdge!, P.wind!, 1);
  } else if (k === 'web') {
    glowPath(canvas, svg(F, 'pwLine'), P.lineEdge!, P.line!, F.pwLineO as number);
  }
}

/** Power effects in front of the figure (drawn last, before the pets). */
export function drawPowerFront(canvas: SkCanvas, F: Frame, K: PowerKit) {
  'worklet';
  const P = K.p;
  const k = K.key;
  const t = F.pwT as number;
  if (k === 'armour' || k === 'ironmask') {
    const x = F.pwX as number;
    const y = F.pwY as number;
    const beam = F.pwBeam as number;
    const ex = F.pwEndX as number;
    const ey = F.pwEndY as number;
    if (beam > 0.01) {
      if (k === 'armour') {
        const a = dim(P.beamGlow!, beam);
        canvas.drawLine(x, y, ex, ey, P.beamGlow!);
        P.beamGlow!.setAlphaf(a);
        const b = dim(P.beamMid!, beam);
        canvas.drawLine(x, y, ex, ey, P.beamMid!);
        P.beamMid!.setAlphaf(b);
        const c = dim(P.beamCore!, beam);
        canvas.drawLine(x, y, ex, ey, P.beamCore!);
        P.beamCore!.setAlphaf(c);
        for (let i = 0; i < 3; i++) {
          const o = F['pwRingO' + i] as number;
          if (o <= 0.01) continue;
          const r = F['pwRingR' + i] as number;
          canvas.save();
          canvas.translate(F['pwRingX' + i] as number, F['pwRingY' + i] as number);
          canvas.rotate(F.pwDeg as number, 0, 0);
          const ra = dim(P.ring!, o);
          canvas.drawOval(Skia.XYWHRect(-r * 0.32, -r, r * 0.64, r * 2), P.ring!);
          P.ring!.setAlphaf(ra);
          canvas.restore();
        }
      } else {
        const a = dim(P.beamGlow!, beam);
        canvas.drawLine(x, y, ex, ey, P.beamGlow!);
        P.beamGlow!.setAlphaf(a);
        for (let s = 0; s < 2; s++) glowPath(canvas, svg(F, 'pwStrand' + s), P.strandGlow!, P.strand!, beam);
      }
    }
    palm(canvas, P, x, y, F.pwCharge as number, beam <= 0.01 && (F.pwCharge as number) < 0.999, t);
    const fl = F.pwFlash as number;
    if (fl > 0.01) {
      const a = dim(P.glow!, fl);
      canvas.drawCircle(x, y, 3 + 3 * (1 - fl), P.glow!);
      P.glow!.setAlphaf(a);
      rays(canvas, k === 'armour' ? P.ring! : P.strand!, x, y, 1 - fl, 8, 6, 0.3);
    }
  } else if (k === 'captain') {
    const ting = F.pwTing as number;
    if (ting >= 0) {
      const x = F.pwTingX as number;
      const y = F.pwTingY as number;
      const a = dim(P.flash!, 1 - ting);
      canvas.drawCircle(x, y, 1.5 + 3 * (1 - ting), P.flash!);
      P.flash!.setAlphaf(a);
      rays(canvas, P.rays!, x, y, ting, 9, 8, 0.2);
    }
    const c = F.pwCatch as number;
    if (c >= 0) rays(canvas, P.rays!, F.handRX as number, F.handRY as number, c, 7, 5.5, 0.5);
  } else if (k === 'thunder') {
    const x = F.pwX as number;
    const y = F.pwY as number;
    const g = F.pwGlow as number;
    if (g > 0.01) {
      const a = dim(P.glow!, g);
      canvas.drawCircle(x, y, 3.6 + 0.8 * Math.sin(t * 30), P.glow!);
      P.glow!.setAlphaf(a);
      glowPath(canvas, svg(F, 'pwCrackle'), P.boltGlow!, P.crackle!, g * 0.8);
    }
    if (F.pwStrike) {
      glowPath(canvas, svg(F, 'pwBolt'), P.boltGlow!, P.boltCore!, 1);
      canvas.drawCircle(x, y, 4.2, P.flash!);
    }
    const bo = F.pwBlastO as number;
    if (bo > 0.01) {
      glowPath(canvas, svg(F, 'pwBlast'), P.boltGlow!, P.boltCore!, bo);
      const a = dim(P.flash!, bo);
      canvas.drawCircle(F.pwBlastX as number, F.pwBlastY as number, 2.6, P.flash!);
      P.flash!.setAlphaf(a);
    }
  } else if (k === 'cards') {
    const ch = F.pwCharge as number;
    if (ch > 0.01) {
      const x = F.cardX as number;
      const y = F.cardY as number;
      const a = dim(P.sparkle!, ch);
      for (let i = 0; i < 4; i++) {
        const an = t * 4 + (i * TAU) / 4;
        const r = 3.4 + 0.8 * Math.sin(t * 9 + i);
        sparkle(canvas, P.sparkle!, x + r * Math.cos(an), y + r * Math.sin(an), 0.7 + 0.3 * Math.sin(t * 13 + i));
      }
      P.sparkle!.setAlphaf(a);
    }
    const b = F.pwBoom as number;
    if (b >= 0) {
      const x = F.pwBoomX as number;
      const y = 30;
      const a = dim(P.flash!, 1 - b);
      canvas.drawCircle(x, y, 3 + 4 * (1 - b) * (1 - b), P.flash!);
      P.flash!.setAlphaf(a);
      const r = dim(P.ring!, 1 - b);
      canvas.drawCircle(x, y, 2 + 9 * Math.sqrt(b), P.ring!);
      P.ring!.setAlphaf(r);
      rays(canvas, P.rays!, x, y, b, 12, 10, 0.1);
      const s = dim(P.sparkle!, 1 - b);
      for (let i = 0; i < 6; i++) {
        const an = (i * TAU) / 6 + 0.5;
        const d = 3 + 10 * b * (0.7 + 0.3 * rnd(i));
        sparkle(canvas, P.sparkle!, x + d * Math.cos(an), y + d * Math.sin(an) + 3 * b * b, 0.9);
      }
      P.sparkle!.setAlphaf(s);
    }
  } else if (k === 'panther') {
    const g = F.pwGlow as number;
    if (g > 0.05) {
      // Sparks of kinetic energy jumping about the suit.
      const n = Math.floor(t * 12);
      const cx = F.pwCX as number;
      const cy = F.pwCY as number;
      const a = dim(P.spark!, g);
      for (let i = 0; i < 3; i++) {
        sparkle(canvas, P.spark!, cx - 9 + 18 * rnd(n * 3 + i), cy - 6 + 20 * rnd(n * 3 + i + 40), 0.8);
      }
      P.spark!.setAlphaf(a);
    }
    const b = F.pwBoom as number;
    if (b >= 0) {
      const x = F.pwBoomX as number;
      const r = 2 + 17 * Math.sqrt(b);
      const a = dim(P.ring!, 1 - b);
      canvas.drawOval(Skia.XYWHRect(x - r, 58.4 - r * 0.22, r * 2, r * 0.44), P.ring!);
      canvas.drawOval(Skia.XYWHRect(x - r * 0.6, 58.4 - r * 0.13, r * 1.2, r * 0.26), P.ring!);
      P.ring!.setAlphaf(a);
      rays(canvas, P.rays!, x, 56, b, 9, 9, -0.2);
    }
  } else if (k === 'horns') {
    const m = F.pwMagic as number;
    if (m > 0.01) {
      const x = F.pwX as number;
      const y = F.pwY as number;
      const a = dim(P.glow!, m);
      canvas.drawCircle(x, y, 2.4 + 0.5 * Math.sin(t * 11), P.glow!);
      P.glow!.setAlphaf(a);
      canvas.drawCircle(x, y, 0.9 * m, P.white!);
      const r = dim(P.ring!, m);
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(t * 160, 0, 0);
      canvas.drawOval(Skia.XYWHRect(-4, -1.6, 8, 3.2), P.ring!);
      canvas.restore();
      P.ring!.setAlphaf(r);
      const mo = dim(P.mote!, m);
      for (let i = 0; i < 3; i++) {
        const an = t * 6 + (i * TAU) / 3;
        canvas.drawCircle(x + 4 * Math.cos(an), y + 1.6 * Math.sin(an), 0.5, P.mote!);
      }
      P.mote!.setAlphaf(mo);
    }
    const dx = F.pwDx as number;
    const cx = F.pwCX as number;
    const cy = F.pwCY as number;
    for (let w = 0; w < 2; w++) {
      const q = F[w === 0 ? 'pwSplitIn' : 'pwPoof'] as number;
      if (q < 0) continue;
      const a = dim(P.sparkle!, 1 - q);
      for (let s = -1; s <= 1; s += 2) {
        for (let i = 0; i < 5; i++) {
          const an = (i * TAU) / 5 + s;
          const d = 2 + 9 * q;
          sparkle(canvas, P.sparkle!, cx + s * dx + d * Math.cos(an), cy - 2 + d * 1.3 * Math.sin(an), 0.6 + 0.6 * (1 - q));
        }
      }
      P.sparkle!.setAlphaf(a);
    }
  } else if (k === 'magnet') {
    const lx = F.handLX as number;
    const ly = F.handLY as number;
    const rx = F.handRX as number;
    const ry = F.handRY as number;
    // Rings pulsing out of both palms.
    for (let i = 0; i < 3; i++) {
      const q = (t * 1.25 + i / 3) % 1;
      const a = dim(P.ring!, 1 - q);
      canvas.drawCircle(lx, ly, 1.5 + 6 * q, P.ring!);
      canvas.drawCircle(rx, ry, 1.5 + 6 * q, P.ring!);
      P.ring!.setAlphaf(a);
    }
    // Sparks running along the field lines.
    const mid = (lx + rx) / 2;
    const pt = [0, 0];
    for (let i = 0; i < FIELD_BOWS.length; i++) {
      for (let j = 0; j < 2; j++) {
        fieldAt(lx, ly, mid, FIELD_BOWS[i]!, rx, ry, (t * 0.6 + j / 2 + i * 0.13) % 1, pt);
        canvas.drawCircle(pt[0]!, pt[1]!, 0.55, P.dot!);
      }
    }
    bits(canvas, F, K, true);
  } else if (k === 'weather') {
    glowPath(canvas, svg(F, 'pwWindF'), P.windEdge!, P.wind!, 1);
    if (F.pwBoltO) glowPath(canvas, svg(F, 'pwArc'), P.boltGlow!, P.boltCore!, 0.85);
  } else if (k === 'web') {
    if (F.pwShotO) {
      glowPath(canvas, svg(F, 'pwStrand'), P.lineEdge!, P.line!, 1);
      const x = F.pwShotX as number;
      const y = F.pwShotY as number;
      canvas.drawCircle(x, y, 1.5, P.ball!);
      canvas.drawCircle(x, y, 1.5, P.ballEdge!);
    }
    const sp = F.pwSplat as number;
    if (sp >= 0) {
      // Bursts open fast, holds, then fades.
      const grow = 1 - Math.pow(1 - Math.min(1, sp / 0.18), 3);
      const a = 1 - clamp01((sp - 0.6) / 0.4);
      canvas.save();
      canvas.translate(F.pwSplatX as number, F.pwSplatY as number);
      canvas.scale(0.35 + 0.65 * grow, 0.35 + 0.65 * grow);
      glowPath(canvas, K.bits[0]!, P.splatEdge!, P.splat!, a);
      const b = dim(P.ball!, a);
      canvas.drawCircle(0, 0, 1.4, P.ball!);
      P.ball!.setAlphaf(b);
      canvas.restore();
    }
    const th = F.pwThwip as number;
    if (th >= 0) rays(canvas, P.puff!, F.pwX as number, F.pwY as number, th, 6, 3.2, 0.4);
  } else if (k === 'four') {
    const x = F.pwX as number;
    const y = F.pwY as number;
    const sp = F.pwSpeed as number;
    if (Math.abs(sp) > 0.05) {
      // Lines along the arm, either side of it: behind the fist going out, ahead of it coming back.
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(F.pwDeg as number, 0, 0);
      const dir = sp > 0 ? -1 : 1;
      const a = Math.abs(sp);
      for (let i = 0; i < 3; i++) {
        const off = i === 0 ? -3 : i === 1 ? 3 : -4.8;
        const x0 = dir * (3 + 2 * i);
        const len = (i === 2 ? 4 : 7) * a;
        const e = dim(P.streakEdge!, a);
        canvas.drawLine(x0, off, x0 + dir * len, off, P.streakEdge!);
        P.streakEdge!.setAlphaf(e);
        const c = dim(P.streak!, a);
        canvas.drawLine(x0, off, x0 + dir * len, off, P.streak!);
        P.streak!.setAlphaf(c);
      }
      canvas.restore();
    }
    const h = F.pwHit as number;
    if (h >= 0) {
      // Just past the knuckles, so the squashed fist shows.
      const ax = x + 3.4 * Math.cos(((F.pwDeg as number) * Math.PI) / 180);
      const ay = y + 3.4 * Math.sin(((F.pwDeg as number) * Math.PI) / 180);
      const f = dim(P.flash!, 1 - h);
      canvas.drawCircle(ax + 1, ay, 1 + 1.6 * (1 - h) * (1 - h), P.flash!);
      P.flash!.setAlphaf(f);
      const r = dim(P.ring!, 1 - h);
      canvas.drawCircle(ax, ay, 2 + 6 * Math.sqrt(h), P.ring!);
      P.ring!.setAlphaf(r);
      rays(canvas, P.rays!, ax, ay, h, 8, 8, 0.2);
    }
  }
}
