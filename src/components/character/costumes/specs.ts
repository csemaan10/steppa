// Hero costumes for the character renderer, as plain data: what each one covers, its colours, and
// its fixed shapes. No Skia here, so the shapes can be checked in Node (scripts/costume-check).
//
// A costume replaces the outfit by dressing the look in a plain regular-fit long-sleeved top and
// trousers in the suit's colours (so no hood, skirt, baggy cut, sleeve, pattern or watch can show),
// and hides hair and glasses where its headgear covers them. The face always stays open (no full
// masks), so the character is still recognisably the user's own. Everything
// else is fixed shapes drawn in the rig's own frames (head, chest, hands, shins), so it moves with
// every pose like the glasses and watches do.
//
// Frames (rig units; the head is a circle of radius 8.5):
// - head: origin at the head's centre, eyes at (±3, 0.6), mouth at y ≈ 3.9, chin at y = 8.5.
// - body: origin at the chest (30, 37.8 in the rig); shoulders at (±4.5, -4.8); the torso is a
//   half circle of radius 5.5 round (0, -2.3) over a box down to the hem at y = 7.8 (6.7 sitting).
// - hand: origin at the fist (radius 1.95), +x straight on along the forearm.

import { baseMotion, type Motion } from '@/components/character/rig';
import type { CharacterLook } from '@/lib/character';
import type { CostumeKey } from '@/lib/costumes';

/** One fixed shape: an SVG path filled (or stroked, with `stroke` as its width) in one colour. */
export type Layer = {
  d: string;
  color: string;
  stroke?: number;
  alpha?: number;
  /** Square stroke ends instead of round. */
  butt?: boolean;
  /** Moved to (x, y) and turned by deg in its frame before drawing. */
  at?: [number, number, number];
  /** Swings out about (x, y) by `spread` degrees at the top of a cheer hop (capes, wings). */
  pivot?: [number, number];
  spread?: number;
  /** Part of a cape: a move with its own fluttering cape (hero, flight) draws that one instead. */
  cape?: boolean;
  /** Hangs down the back (capes, wings, coat tails): drawn shorter when sitting cross-legged. */
  hangs?: boolean;
  /** Only while that hand is free (holding the move's own prop otherwise), or only while it isn't. */
  when?: 'freeR' | 'busyR' | 'freeL' | 'busyL';
  /** Left out in these moves, which bring their own (the shield throw, the thunder hammer). */
  hideIn?: readonly Motion[];
};

/**
 * Where layers are drawn, back to front:
 * - back: body frame, behind everything (capes, a shield, wings, coat tails).
 * - headBack: head frame, behind the body (a hood's back).
 * - body: body frame over the torso, clipped to it (chest plates, belts, trims).
 * - hip: body frame over the torso, not clipped (a hammer on the belt).
 * - shoulders: body frame over the arms hanging behind (pauldrons).
 * - cuff: each hand's frame, before the fists (gauntlets, bracers).
 * - handR / handL: that hand's frame, before the fist, so it grips what it holds.
 * - head: head frame, over the face, hair and glasses (helmets, cowls, masks, visors, circlets).
 */
export const SLOTS = ['back', 'headBack', 'body', 'hip', 'shoulders', 'cuff', 'handR', 'handL', 'head'] as const;
export type Slot = (typeof SLOTS)[number];

export type CostumeSpec = {
  /**
   * Every costume leaves the face open, so the character is still recognisably them.
   * shell: a helmet or cowl over the scalp with the face open (no hair; the face shows).
   * open: nothing over the scalp; their own hair stays.
   */
  head: 'shell' | 'open';
  /** Whether their glasses stay on (off where a visor or goggles cover the eyes). */
  glasses: boolean;
  suit: { torso: string; sleeves: string; gloves: string; legs: string; shoes: string; boots?: string };
  /** The colour of the fluttering cape in moves that have one, if the costume has a cape. */
  cape?: string;
  /**
   * For shells, the face window left open (head frame): above `brow`, and outside ±`inner` above
   * `jaw`, the head must be under the shell.
   */
  window?: { brow: number; inner: number; jaw: number };
  layers: Partial<Record<Slot, Layer[]>>;
};

// ---------- Shape helpers (SVG path strings) ----------

const K = 0.5523;

function n(v: number): string {
  return String(Math.round(v * 100) / 100);
}

/** Both sides of a symmetric shape: `side` is -1 (their right, screen left) or 1. */
function sym(shape: (s: number) => string): string {
  return shape(-1) + shape(1);
}

function rect(x0: number, y0: number, x1: number, y1: number): string {
  return `M${n(x0)} ${n(y0)}H${n(x1)}V${n(y1)}H${n(x0)}Z`;
}

function rrect(x0: number, y0: number, x1: number, y1: number, r: number): string {
  return (
    `M${n(x0 + r)} ${n(y0)}H${n(x1 - r)}Q${n(x1)} ${n(y0)} ${n(x1)} ${n(y0 + r)}V${n(y1 - r)}Q${n(x1)} ${n(y1)} ${n(x1 - r)} ${n(y1)}` +
    `H${n(x0 + r)}Q${n(x0)} ${n(y1)} ${n(x0)} ${n(y1 - r)}V${n(y0 + r)}Q${n(x0)} ${n(y0)} ${n(x0 + r)} ${n(y0)}Z`
  );
}

function circ(x: number, y: number, r: number): string {
  return `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`;
}

function poly(pts: number[][]): string {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x!)} ${n(y!)}`).join('') + 'Z';
}

/** A shape's points turned by `deg` about (cx, cy). */
function turned(pts: number[][], deg: number, cx = 0, cy = 0): number[][] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x! - cx) * c - (y! - cy) * s, cy + (x! - cx) * s + (y! - cy) * c]);
}

/** Half an ellipse over the top, from (-rx, cy) to (rx, cy), its top at y = `top`. */
function dome(rx: number, cy: number, top: number): string {
  const ry = cy - top;
  return (
    `C${n(-rx)} ${n(cy - K * ry)} ${n(-K * rx)} ${n(top)} 0 ${n(top)}` +
    `C${n(K * rx)} ${n(top)} ${n(rx)} ${n(cy - K * ry)} ${n(rx)} ${n(cy)}`
  );
}

/** The face window's edge, from the right cheek guard up over the brow and down to the left one. */
function faceEdge(inner: number, brow: number, jaw: number, peak: number): string {
  const c = inner - 1.8;
  let d = `L${n(inner)} ${n(brow + 1.6)}Q${n(inner)} ${n(brow)} ${n(c)} ${n(brow)}`;
  d += peak ? `L1.6 ${n(brow)}L0 ${n(brow + peak)}L-1.6 ${n(brow)}L${n(-c)} ${n(brow)}` : `Q0 ${n(brow - 0.5)} ${n(-c)} ${n(brow)}`;
  return d + `Q${n(-inner)} ${n(brow)} ${n(-inner)} ${n(brow + 1.6)}L${n(-inner)} ${n(jaw)}`;
}

/**
 * A helmet or cowl over the scalp with the face open: a dome over the top, straight sides down to
 * cheek guards ending at `jaw`, and a window from ±`inner` up to the brow at `brow` (dipping to a
 * point in the middle by `peak`). Returns the shell and the window's rim (for a trim line).
 */
function openShell(rx: number, top: number, jaw: number, inner: number, brow: number, peak = 0) {
  const shell =
    `M${n(-rx)} ${n(jaw)}L${n(-rx)} 1` +
    dome(rx, 1, top) +
    `L${n(rx)} ${n(jaw)}Q${n((rx + inner) / 2)} ${n(jaw + 1.3)} ${n(inner)} ${n(jaw)}` +
    faceEdge(inner, brow, jaw, peak) +
    `Q${n(-(rx + inner) / 2)} ${n(jaw + 1.3)} ${n(-rx)} ${n(jaw)}Z`;
  const rim = `M${n(inner)} ${n(jaw)}` + faceEdge(inner, brow, jaw, peak);
  // The window's top: the brow curve's highest point, or the brow beside a peak.
  return { shell, rim, window: { brow: peak ? brow : brow - 0.25, inner, jaw } };
}

/** The torso's outline in the body frame, standing and sitting cross-legged (body layers are clipped to it). */
export const TORSO_CLIP = 'M-5.5 -2.3C-5.5 -5.34 -3.04 -7.8 0 -7.8C3.04 -7.8 5.5 -5.34 5.5 -2.3V7.8H-5.5Z';
export const TORSO_CLIP_SIT = 'M-5.5 -2.3C-5.5 -5.34 -3.04 -7.8 0 -7.8C3.04 -7.8 5.5 -5.34 5.5 -2.3V6.7H-5.5Z';
/** Where the costume boots start up the shin, from the foot (0) to the knee (1). */
export const BOOT_TOP = 0.55;
export const BOOT_WIDTH = 4.7;

/** A soft shadow down the torso's far side, so every suit has the same rounded body. */
const TORSO_SHADE: Layer = { d: 'M3.2 -6.8Q5.6 -5.4 5.6 -2.3V8H3.2Z', color: '#000000', alpha: 0.13 };
/** A belt across the waist, above the hem even sitting down. */
const belt = (color: string): Layer => ({ d: rect(-5.6, 5.2, 5.6, 6.6), color });
const buckle = (color: string, w = 1): Layer => ({ d: rrect(-w, 4.9, w, 6.9, 0.3), color });
/** A gauntlet or bracer on the forearm behind the fist. */
const cuff = (color: string, from = -3.6, half = 2.15): Layer => ({ d: rrect(from, -half, -0.9, half, 0.5), color });
/** A shine along the top left of a helmet. */
const shine = (color: string, alpha = 0.55): Layer => ({ d: 'M-6.8 -4.2Q-5 -7.6 -1.2 -8.5', color, stroke: 0.8, alpha });
/** A cape hanging from the shoulders to the calves, with two folds. */
function cape(color: string, fold: string, long = false): Layer[] {
  const hem = long ? 18.4 : 16.6;
  return [
    {
      d: `M-5.2 -6.4L5.2 -6.4Q8.6 4 9.2 ${hem}Q4.6 ${hem - 1.6} 0 ${hem + 1}Q-4.6 ${hem - 1.6} -9.2 ${hem}Q-8.6 4 -5.2 -6.4Z`,
      color,
      cape: true,
    },
    { d: `M-2.6 -4Q-3.6 6 -4.6 ${hem - 1.2}M2.8 -4Q3.8 6 4.6 ${hem - 1.2}`, color: fold, stroke: 0.55, alpha: 0.7, cape: true },
  ];
}

// The thunder hammer, in a hand's frame: a short handle out of the fist, then a block head.
const HAMMER: Omit<Layer, 'when' | 'at'>[] = [
  { d: rrect(-1.6, -0.55, 6.2, 0.55, 0.25), color: '#5D4037' },
  { d: circ(-1.9, 0, 0.75), color: '#B0BEC5' },
  { d: rrect(5.3, -2.75, 9.9, 2.75, 0.45), color: '#8C99A4' },
  { d: rrect(6, -2.05, 9.2, 2.05, 0.3), color: '#B4C0C9' },
  { d: rrect(5.3, -2.75, 9.9, 2.75, 0.45), color: '#55626D', stroke: 0.4 },
];

// Three plain-backed playing cards fanned out of a fist, in its frame.
const CARD = [
  [1.8, -1.15],
  [5, -1.15],
  [5, 1.15],
  [1.8, 1.15],
];
const CARD_IN = [
  [2.25, -0.7],
  [4.55, -0.7],
  [4.55, 0.7],
  [2.25, 0.7],
];
const fan = (deg: number): Layer[] => [
  { d: poly(turned(CARD, deg, 0.6, 0)), color: '#5B1440', when: 'freeL' },
  { d: poly(turned(CARD, deg, 0.6, 0)), color: '#F48FB1', stroke: 0.3, when: 'freeL' },
  { d: poly(turned(CARD_IN, deg, 0.6, 0)), color: '#F48FB1', stroke: 0.18, alpha: 0.7, when: 'freeL' },
];

// The iron mask, off and carried: a steel face plate (up is -y, centred on 0, 0) with eye slits, a
// mouth grille and rivets, placed by `at` in a hand's frame (or on the belt).
const IRON_MASK = 'M0 -4.4Q3.2 -4.4 3.3 -1.7L3 1.8Q2.5 3.8 0 4.4Q-2.5 3.8 -3 1.8L-3.3 -1.7Q-3.2 -4.4 0 -4.4Z';
function ironMask(at: [number, number, number], when: 'freeL' | 'busyL'): Layer[] {
  return [
    { d: IRON_MASK, color: '#9AA7B0' },
    { d: 'M-2.4 -2.3Q-1.9 -3.8 0 -3.95', color: '#DDE4E8', stroke: 0.5, alpha: 0.8 },
    {
      d: sym((s) =>
        poly([
          [s * 0.55, -1.15],
          [s * 2.45, -1.5],
          [s * 2.35, -0.55],
          [s * 0.6, -0.4],
        ])
      ),
      color: '#1E272C',
    },
    { d: 'M0 -3.85V-0.7', color: '#7B8A94', stroke: 0.4 },
    { d: rrect(-1.4, 1.2, 1.4, 3.25, 0.4), color: '#37474F' },
    { d: 'M-0.7 1.4V3.05M0 1.4V3.05M0.7 1.4V3.05', color: '#9AA7B0', stroke: 0.28, butt: true },
    { d: sym((s) => circ(s * 2.45, -2.5, 0.3) + circ(s * 2.2, 1.6, 0.3)), color: '#455A64' },
    { d: IRON_MASK, color: '#455A64', stroke: 0.35 },
  ].map((l) => ({ ...l, at, when }));
}

// The web mask, off and carried like the iron mask: red, with web lines and big white eye lenses.
const WEB_MASK = 'M0 -4.6C2.7 -4.6 3.5 -2.6 3.4 -0.4C3.3 2.2 2 4.4 0 4.6C-2 4.4 -3.3 2.2 -3.4 -0.4C-3.5 -2.6 -2.7 -4.6 0 -4.6Z';
const WEB_LENS = sym(
  (s) =>
    `M${n(s * 0.45)} 0.2C${n(s * 0.55)} -1.8 ${n(s * 1.9)} -2.6 ${n(s * 3)} -2.2C${n(s * 3.15)} -0.5 ${n(s * 2.2)} 0.9 ${n(s * 0.45)} 0.2Z`
);
/** Web lines round (cx, cy): `spokes` straight out to `len` (or to `edge`'s distance), and rings sagging between them. */
function webLines(cx: number, cy: number, spokes: number, rings: number[], edge: (a: number) => number, turn = 0): string {
  const at = (a: number, r: number) => `${n(cx + r * Math.cos(a))} ${n(cy + r * Math.sin(a))}`;
  let d = '';
  for (let i = 0; i < spokes; i++) {
    const a = turn + (i / spokes) * Math.PI * 2;
    d += `M${n(cx)} ${n(cy)}L${at(a, edge(a))}`;
  }
  for (const r of rings) {
    for (let i = 0; i < spokes; i++) {
      const a0 = turn + (i / spokes) * Math.PI * 2;
      const a1 = turn + ((i + 1) / spokes) * Math.PI * 2;
      const r0 = Math.min(r, edge(a0) - 0.15);
      const r1 = Math.min(r, edge(a1) - 0.15);
      d += `M${at(a0, r0)}Q${at((a0 + a1) / 2, ((r0 + r1) / 2) * 0.86)} ${at(a1, r1)}`;
    }
  }
  return d;
}
/** The mask's edge, as an ellipse round its web centre, for the spokes' lengths. */
const maskEdge = (a: number) => 0.97 / Math.hypot(Math.cos(a) / 3.3, Math.sin(a) / (Math.sin(a) < 0 ? 4.7 : 4.2));
function webMask(at: [number, number, number], when: 'freeL' | 'busyL'): Layer[] {
  return [
    { d: WEB_MASK, color: '#D32F2F' },
    { d: webLines(0, 0.1, 10, [1.5, 2.9], maskEdge, -Math.PI / 2), color: '#3A0A0A', stroke: 0.16, alpha: 0.75 },
    { d: 'M-2.5 -2.6Q-1.8 -4 0 -4.1', color: '#FF8A80', stroke: 0.45, alpha: 0.7 },
    { d: WEB_LENS, color: '#F7F9FA' },
    { d: WEB_LENS, color: '#111111', stroke: 0.5 },
    { d: WEB_MASK, color: '#7F1212', stroke: 0.35 },
  ].map((l) => ({ ...l, at, when }));
}

// ---------- The costumes ----------

const captainHelmet = openShell(9.4, -9.3, 5.6, 6.6, -2.8);
const cardsCowl = openShell(9.5, -9.6, 6, 6.9, -3.6);
const hornsHelmet = openShell(9.4, -9.4, 6, 6.6, -3);
const magnetHelmet = openShell(9.6, -9.9, 7, 6.4, -2.6, 1.2);
// Face-open versions of the three that used to be full masks, so the character is still them.
const armourHelmet = openShell(9.3, -9.4, 6.2, 6.6, -3);
const ironHood = openShell(9.8, -10.8, 7.4, 6.7, -3.1);
const pantherCowl = openShell(9.1, -9.2, 6, 6.5, -2.9, 1.1);

// The pointed cowl: fins sweeping up from the sides, a window dipping to a point between the eyes.
const CLAWS_COWL =
  'M-9.3 5.6L-9.3 -1.5L-11 -12.6Q-7.4 -9.4 -4.4 -9.1Q0 -10.6 4.4 -9.1Q7.4 -9.4 11 -12.6L9.3 -1.5L9.3 5.6' +
  'Q8.2 6.9 7 5.6L6.7 -0.6Q6.6 -2.6 4.8 -2.8L1.4 -2.7L0 -1.5L-1.4 -2.7L-4.8 -2.8Q-6.6 -2.6 -6.7 -0.6L-7 5.6Q-8.2 6.9 -9.3 5.6Z';
const CLAWS_RIM = 'M7 5.6L6.7 -0.6Q6.6 -2.6 4.8 -2.8L1.4 -2.7L0 -1.5L-1.4 -2.7L-4.8 -2.8Q-6.6 -2.6 -6.7 -0.6L-7 5.6';

export const COSTUME_SPECS: Record<CostumeKey, CostumeSpec> = {
  armour: {
    head: 'shell',
    glasses: true,
    window: armourHelmet.window,
    suit: { torso: '#B71C1C', sleeves: '#B71C1C', gloves: '#E8AE2E', legs: '#B71C1C', shoes: '#7F0000', boots: '#E8AE2E' },
    layers: {
      body: [
        TORSO_SHADE,
        { d: 'M-5.6 -6.6Q0 -4.8 5.6 -6.6L4.6 -1.4Q0 0.6 -4.6 -1.4Z', color: '#E8AE2E' },
        { d: 'M-5.6 -6.6Q0 -4.8 5.6 -6.6L4.6 -1.4Q0 0.6 -4.6 -1.4Z', color: '#A87A12', stroke: 0.4 },
        { d: rrect(-2.7, 1.5, 2.7, 4.9, 0.5), color: '#E8AE2E' },
        { d: 'M-2.7 3.2H2.7M0 1.5V4.9', color: '#A87A12', stroke: 0.4 },
        belt('#7F0000'),
      ],
      shoulders: [
        { d: sym((s) => circ(s * 4.7, -4.7, 2.5)), color: '#8E1414' },
        { d: sym((s) => circ(s * 4.7, -4.7, 2.5)), color: '#E8AE2E', stroke: 0.5 },
      ],
      cuff: [cuff('#E8AE2E', -3.8), { d: 'M-2.4 -2.15V2.15', color: '#A87A12', stroke: 0.4, butt: true }],
      head: [
        // The faceplate is up: a red helmet with gold cheek plates framing their face.
        { d: armourHelmet.shell, color: '#B71C1C' },
        shine('#E57373'),
        {
          d: sym(
            (s) =>
              `M${s * 9.3} 6.2L${s * 9.3} 0.4Q${s * 9.2} -3.6 ${s * 6.8} -4.8L${s * 5.6} -3.2Q${s * 6.6} -2.4 ${s * 6.6} 0.4L${s * 6.6} 6.2Q${s * 8} 7.1 ${s * 9.3} 6.2Z`
          ),
          color: '#E8AE2E',
        },
        { d: 'M-3.4 -3.2L3.4 -3.2L2.6 -6.6Q0 -7.4 -2.6 -6.6Z', color: '#E8AE2E' },
        { d: armourHelmet.rim, color: '#A87A12', stroke: 0.45 },
        { d: 'M-3.4 -3.2L3.4 -3.2L2.6 -6.6Q0 -7.4 -2.6 -6.6Z', color: '#A87A12', stroke: 0.4 },
      ],
    },
  },
  captain: {
    head: 'shell',
    glasses: true,
    suit: { torso: '#1C2B5A', sleeves: '#1C2B5A', gloves: '#C62828', legs: '#1C2B5A', shoes: '#4E342E', boots: '#5D4037' },
    window: captainHelmet.window,
    layers: {
      // The shield slung on the back: rings only, its edge showing round the body.
      back: [
        { d: circ(0, 0.4, 9.2), color: '#CFD8DC', hideIn: ['shield'] },
        { d: circ(0, 0.4, 8.5), color: '#C62828', hideIn: ['shield'] },
        { d: circ(0, 0.4, 7), color: '#E6EBEE', hideIn: ['shield'] },
        { d: circ(0, 0.4, 5.6), color: '#1C2B5A', hideIn: ['shield'] },
        { d: circ(0, 0.4, 9.2), color: '#7E8D97', stroke: 0.45, hideIn: ['shield'] },
      ],
      body: [
        TORSO_SHADE,
        { d: 'M-1.5 -7.6V5.2M1.5 -7.6V5.2', color: '#2E4180', stroke: 0.5 },
        { d: 'M4.6 -6.8L-4.8 5.4', color: '#6D4C41', stroke: 1.2, butt: true },
        belt('#6D4C41'),
        buckle('#CFD8DC'),
      ],
      cuff: [
        { d: 'M-4 -2.7L-0.9 -2.15V2.15L-4 2.7Z', color: '#C62828' },
        { d: 'M-4 -2.7V2.7', color: '#8E1B1B', stroke: 0.4 },
      ],
      head: [
        { d: captainHelmet.shell, color: '#1C2B5A' },
        shine('#3F5AA6', 0.7),
        { d: 'M0 -3.3V-9.2', color: '#CFD8DC', stroke: 0.6 },
        { d: captainHelmet.rim, color: '#CFD8DC', stroke: 0.55 },
        { d: sym((s) => circ(s * 8.4, 2.4, 1.15)), color: '#CFD8DC' },
      ],
    },
  },
  thunder: {
    head: 'open',
    glasses: true,
    suit: { torso: '#2B313B', sleeves: '#2B313B', gloves: '#1F2329', legs: '#20252C', shoes: '#151515', boots: '#3A2E28' },
    cape: '#B71C1C',
    layers: {
      back: cape('#B71C1C', '#7F0000'),
      body: [
        TORSO_SHADE,
        {
          // Rows of little scales over the chest.
          d: [-5.2, -3, -0.8, 1.4, 3.6]
            .map((y, row) =>
              Array.from({ length: 6 }, (_, i) => -5.4 + i * 2 + (row % 2) * 1)
                .map((x) => `M${n(x)} ${n(y)}q1 1.2 2 0`)
                .join('')
            )
            .join(''),
          color: '#8A99A6',
          stroke: 0.35,
          alpha: 0.85,
        },
        belt('#78909C'),
        buckle('#CFD8DC', 1.2),
      ],
      hip: HAMMER.map((l) => ({
        ...l,
        at: [6.2, 5.4, 92] as [number, number, number],
        when: 'busyR' as const,
        hideIn: ['thunder'] as const,
      })),
      shoulders: [{ d: sym((s) => circ(s * 4.1, -5.6, 1.25)), color: '#B0BEC5' }],
      cuff: [cuff('#B0BEC5', -4.2), { d: 'M-3.2 -2.15V2.15M-2 -2.15V2.15', color: '#78909C', stroke: 0.35, butt: true }],
      handR: HAMMER.map((l) => ({ ...l, when: 'freeR' as const })),
    },
  },
  claws: {
    head: 'shell',
    glasses: false,
    suit: { torso: '#F9C22E', sleeves: '#1F2A55', gloves: '#1F2A55', legs: '#F9C22E', shoes: '#16204A', boots: '#1F2A55' },
    window: { brow: -2.8, inner: 7, jaw: 5.6 },
    layers: {
      body: [
        {
          d: sym((s) =>
            poly([
              [s * 5.8, -8],
              [s * 1.6, -8],
              [s * 3.4, 5.2],
              [s * 5.8, 5.2],
            ])
          ),
          color: '#1F2A55',
        },
        TORSO_SHADE,
        belt('#8E1B1B'),
        buckle('#CFD8DC'),
      ],
      cuff: [cuff('#16204A')],
      handR: [
        { d: 'M1.6 -0.9L8.6 -1.3M1.6 0L9.2 0M1.6 0.9L8.6 1.3', color: '#78909C', stroke: 0.9, alpha: 0.5, when: 'freeR' },
        { d: 'M1.6 -0.9L8.6 -1.3M1.6 0L9.2 0M1.6 0.9L8.6 1.3', color: '#CFD8DC', stroke: 0.55, when: 'freeR' },
      ],
      head: [
        { d: CLAWS_COWL, color: '#F9C22E' },
        {
          d: sym((s) =>
            poly([
              [s * 1.4, -2.7],
              [s * 4.8, -2.8],
              [s * 6.7, -0.6],
              [s * 7, 1.8],
              [s * 9.3, 0],
              [s * 9.3, -1.5],
              [s * 11, -12.6],
              [s * 7.4, -8.2],
              [s * 3.4, -4.8],
            ])
          ),
          color: '#1F2A55',
        },
        shine('#FFE082', 0.7),
        { d: CLAWS_RIM, color: '#16204A', stroke: 0.5 },
      ],
    },
  },
  visor: {
    head: 'open',
    glasses: false,
    suit: { torso: '#1B2A5E', sleeves: '#1B2A5E', gloves: '#F2B632', legs: '#1B2A5E', shoes: '#C79100', boots: '#F2B632' },
    layers: {
      body: [
        { d: 'M-6 -8.2Q0 -4.6 6 -8.2L6 -4.4Q0 -1.4 -6 -4.4Z', color: '#F2B632' },
        { d: 'M-4.5 -3.2V5.2M4.5 -3.2V5.2', color: '#F2B632', stroke: 0.8, butt: true },
        TORSO_SHADE,
        belt('#F2B632'),
        buckle('#C62828', 1.3),
      ],
      cuff: [cuff('#F2B632')],
      head: [
        { d: sym((s) => rrect(s > 0 ? 7 : -9.1, -1.7, s > 0 ? 9.1 : -7, 2.9, 0.6)), color: '#F2B632' },
        { d: 'M-7.6 -1.1Q0 -1.9 7.6 -1.1L7.4 2.2Q0 3 -7.4 2.2Z', color: '#FF5252', stroke: 1.4, alpha: 0.35 },
        // Ruby quartz, see-through: their eyes show behind it.
        { d: 'M-7.6 -1.1Q0 -1.9 7.6 -1.1L7.4 2.2Q0 3 -7.4 2.2Z', color: '#E53935', alpha: 0.5 },
        { d: 'M-7.6 -1.1Q0 -1.9 7.6 -1.1L7.4 2.2Q0 3 -7.4 2.2Z', color: '#B8860B', stroke: 0.45 },
        { d: 'M-5.6 -0.2Q0 -0.9 5.6 -0.2', color: '#FFFFFF', stroke: 0.4, alpha: 0.6 },
      ],
    },
  },
  ironmask: {
    head: 'shell',
    glasses: true,
    window: ironHood.window,
    suit: { torso: '#8D9DA6', sleeves: '#8D9DA6', gloves: '#5F7280', legs: '#566A76', shoes: '#37474F', boots: '#7B8D98' },
    cape: '#2E7D32',
    layers: {
      back: cape('#2E7D32', '#1B5E20', true),
      headBack: [{ d: circ(0, 0.8, 10.6), color: '#2B7530' }],
      body: [
        { d: 'M-3.6 0.6H3.6M-3.6 3H3.6M0 -3V4.4', color: '#5F7280', stroke: 0.35 },
        { d: sym((s) => rect(s * 5.8, -4, s * 3.7, 8)), color: '#2E7D32' },
        { d: 'M-6.2 -8.4Q0 -4.8 6.2 -8.4L6.2 -3.6Q0 -1 -6.2 -3.6Z', color: '#2E7D32' },
        TORSO_SHADE,
        belt('#4E342E'),
        { d: sym((s) => circ(s * 3.2, -3.4, 0.85)), color: '#C9A227' },
      ],
      // The iron mask, taken off: carried in the left hand, or hooked on the belt while it's busy.
      hip: ironMask([-4.6, 8, 8], 'busyL'),
      cuff: [cuff('#5F7280')],
      handL: ironMask([2.2, 3.7, -90], 'freeL'),
      head: [
        // The green hood over a steel frame round the face: their face shows inside the iron.
        { d: ironHood.shell, color: '#2E7D32' },
        { d: 'M-7.8 -4.4Q-5.4 -9 0 -10.2', color: '#4CAF50', stroke: 0.8, alpha: 0.5 },
        { d: ironHood.rim, color: '#AEBBC3', stroke: 1.5 },
        { d: ironHood.rim, color: '#607D8B', stroke: 0.35 },
        { d: 'M-4.6 -3.4H4.6', color: '#AEBBC3', stroke: 1.2 },
        { d: sym((s) => circ(s * 6.7, 4.4, 0.35) + circ(s * 6.7, 0.6, 0.35) + circ(s * 4, -3.4, 0.35)), color: '#455A64' },
      ],
    },
  },
  cards: {
    head: 'shell',
    glasses: true,
    suit: { torso: '#7B5233', sleeves: '#7B5233', gloves: '#1A1A1A', legs: '#2A2433', shoes: '#3E2723', boots: '#3B2A20' },
    window: cardsCowl.window,
    layers: {
      back: [
        // Trench coat tails, split at the back, down past the knees.
        { d: 'M-6 4.6L6 4.6L7.6 16.4Q3.8 17.2 0.6 16L0 9.8L-0.6 16Q-3.8 17.2 -7.6 16.4Z', color: '#6B4529', hangs: true },
        { d: 'M-3.4 6.4L-4.2 16.4M3.4 6.4L4.2 16.4', color: '#4E321D', stroke: 0.45, alpha: 0.8, hangs: true },
        // The staff across the back while that hand is busy.
        { d: rrect(-11, -0.55, 11, 0.55, 0.3), color: '#4E342E', at: [0, 2, -58], when: 'busyR' },
        { d: rect(-11, -0.7, -9.6, 0.7) + rect(9.6, -0.7, 11, 0.7), color: '#B0BEC5', at: [0, 2, -58], when: 'busyR' },
      ],
      body: [
        { d: 'M-1.9 -8H1.9V8H-1.9Z', color: '#2A2433' },
        {
          d: sym((s) =>
            poly([
              [s * 1.9, -7.4],
              [s * 3.9, -6.6],
              [s * 1.9, -1.2],
            ])
          ),
          color: '#5A3B22',
        },
        TORSO_SHADE,
        { d: rect(-5.6, 3.4, -1.9, 4.6) + rect(1.9, 3.4, 5.6, 4.6), color: '#5A3B22' },
      ],
      cuff: [cuff('#5A3B22', -3.4, 2.3)],
      handR: [
        { d: rrect(-9, -0.55, 9, 0.55, 0.3), color: '#5D4037', at: [0, 0, -18], when: 'freeR' },
        { d: rect(-9, -0.7, -7.7, 0.7) + rect(7.7, -0.7, 9, 0.7), color: '#B0BEC5', at: [0, 0, -18], when: 'freeR' },
      ],
      handL: [{ d: circ(3.4, 0, 4.2), color: '#FF4FD8', alpha: 0.28, when: 'freeL' }, ...fan(-26), ...fan(26), ...fan(0)],
      head: [
        { d: cardsCowl.shell, color: '#1A1A1A' },
        { d: cardsCowl.rim, color: '#C2185B', stroke: 1.9 },
        {
          d: sym(
            (s) =>
              `M${s * 9.5} 5.6L${s * 9.5} -1Q${s * 9.4} -5.4 ${s * 6.4} -7.6L${s * 4.6} -5.2Q${s * 7.6} -3.6 ${s * 7.8} 1L${s * 7.6} 5.6Z`
          ),
          color: '#C2185B',
        },
        shine('#5A5A5A', 0.8),
      ],
    },
  },
  panther: {
    head: 'shell',
    glasses: true,
    window: pantherCowl.window,
    suit: { torso: '#17171C', sleeves: '#17171C', gloves: '#101014', legs: '#17171C', shoes: '#0B0B0E', boots: '#1D1D24' },
    layers: {
      body: [
        TORSO_SHADE,
        {
          d: 'M-4.4 -6.6Q0 -3.6 4.4 -6.6M-5.6 -4.6L0 0.8L5.6 -4.6M-2.4 2V5.2M2.4 2V5.2M-2.4 3.6H2.4M-5.6 5.9H5.6',
          color: '#C5CAD3',
          stroke: 0.3,
          alpha: 0.9,
        },
      ],
      cuff: [{ d: 'M-3 -2V2M-1.9 -2V2', color: '#C5CAD3', stroke: 0.3, alpha: 0.9, butt: true }],
      head: [
        {
          d: sym((s) =>
            poly([
              [s * 7.4, -5],
              [s * 7.2, -11],
              [s * 3.6, -8.4],
            ])
          ),
          color: '#17171C',
        },
        // A cat-eared cowl dipping to a point between the eyes, the face open below.
        { d: pantherCowl.shell, color: '#17171C' },
        shine('#4A4A58', 0.9),
        { d: pantherCowl.rim, color: '#C5CAD3', stroke: 0.35, alpha: 0.9 },
        { d: 'M0 -4.3V-9.1M-7.6 -1.6L-9 -0.4M7.6 -1.6L9 -0.4', color: '#C5CAD3', stroke: 0.3, alpha: 0.9 },
      ],
    },
  },
  wings: {
    head: 'open',
    glasses: false,
    suit: { torso: '#C62828', sleeves: '#ECECEC', gloves: '#C62828', legs: '#E4E4E4', shoes: '#8E1B1B', boots: '#C62828' },
    layers: {
      // Folded flat down the back; they open out a little at the top of each cheer hop.
      back: [-1, 1].flatMap((s): Layer[] => [
        {
          d: poly([
            [s * 2.2, -5.8],
            [s * 7.8, -3.6],
            [s * 9.8, 5.6],
            [s * 9, 14.2],
            [s * 6, 9.8],
            [s * 3.6, 2],
          ]),
          color: '#9EA7B0',
          pivot: [s * 2.2, -5.8],
          spread: -s * 24,
        },
        {
          d: `M${s * 7.6} -2.4L${s * 9.2} 8.6M${s * 6} -1.6L${s * 7.8} 10.4M${s * 4.4} -0.6L${s * 6.2} 9`,
          color: '#6B7681',
          stroke: 0.4,
          pivot: [s * 2.2, -5.8],
          spread: -s * 24,
        },
      ]),
      body: [{ d: 'M-6 -7L0 -1.6L6 -7L6 -3.8L0 1.8L-6 -3.8Z', color: '#F2F2F2' }, TORSO_SHADE, belt('#3A3A3A'), buckle('#B0BEC5')],
      cuff: [cuff('#F2F2F2')],
      head: [
        // The strap stops at the rims, so it never shows through the tinted lenses.
        { d: rrect(-8.9, -0.4, -5, 1.6, 0.5) + rect(-1.2, -0.1, 1.2, 1.1) + rrect(5, -0.4, 8.9, 1.6, 0.5), color: '#2B2B2B' },
        { d: sym((s) => circ(s * 3.1, 0.6, 2.1)), color: '#E53935', alpha: 0.4 },
        { d: sym((s) => circ(s * 3.1, 0.6, 2.1)), color: '#9EA7B0', stroke: 0.7 },
        { d: 'M-0.8 0.3Q0 -0.2 0.8 0.3', color: '#9EA7B0', stroke: 0.7 },
        {
          d: sym((s) => `M${s * 3.1 - 1.2} 0.1Q${s * 3.1 - 0.6} -0.8 ${s * 3.1 + 0.3} -0.9`),
          color: '#FFFFFF',
          stroke: 0.4,
          alpha: 0.7,
        },
      ],
    },
  },
  horns: {
    head: 'shell',
    glasses: true,
    suit: { torso: '#2E7D32', sleeves: '#1B5E20', gloves: '#1B5E20', legs: '#22301F', shoes: '#1B1B1B', boots: '#1B5E20' },
    cape: '#2E7D32',
    window: hornsHelmet.window,
    layers: {
      back: cape('#2E7D32', '#1B5E20'),
      body: [
        TORSO_SHADE,
        { d: 'M-6 -6.6L-1.5 -0.8L1.5 -0.8L6 -6.6L6 -4.2L1.8 0.9H-1.8L-6 -4.2Z', color: '#E0B23A' },
        { d: 'M0 0.9V5.2', color: '#E0B23A', stroke: 0.7, butt: true },
        belt('#E0B23A'),
        buckle('#1B5E20'),
      ],
      shoulders: [
        { d: sym((s) => circ(s * 4.7, -4.8, 2.2)), color: '#E0B23A' },
        { d: sym((s) => circ(s * 4.7, -4.8, 2.2)), color: '#A67C00', stroke: 0.4 },
      ],
      cuff: [cuff('#E0B23A')],
      head: [
        { d: hornsHelmet.shell, color: '#E0B23A' },
        shine('#FFE7A0', 0.8),
        { d: hornsHelmet.rim, color: '#A67C00', stroke: 0.5 },
        { d: 'M0 -3.5V-9.3', color: '#A67C00', stroke: 0.45 },
        { d: sym((s) => `M${s * 5.4} -6.4Q${s * 10.2} -8.6 ${s * 10} -15.4Q${s * 8.6} -10.4 ${s * 3.4} -8.6Z`), color: '#E0B23A' },
        {
          d: sym((s) => `M${s * 5.4} -6.4Q${s * 10.2} -8.6 ${s * 10} -15.4Q${s * 8.6} -10.4 ${s * 3.4} -8.6Z`),
          color: '#A67C00',
          stroke: 0.4,
        },
      ],
    },
  },
  magnet: {
    head: 'shell',
    glasses: true,
    suit: { torso: '#A51C30', sleeves: '#A51C30', gloves: '#5E2B8C', legs: '#A51C30', shoes: '#3F1C61', boots: '#5E2B8C' },
    cape: '#5E2B8C',
    window: magnetHelmet.window,
    layers: {
      back: cape('#5E2B8C', '#3F1C61', true),
      body: [
        TORSO_SHADE,
        { d: 'M-3.4 -7.6L0 -3.4L3.4 -7.6', color: '#5E2B8C', stroke: 1.1 },
        { d: 'M-3.6 0.4H3.6M-3.6 2.8H3.6', color: '#6E0F1E', stroke: 0.35, alpha: 0.8 },
        belt('#5E2B8C'),
        buckle('#3F1C61'),
      ],
      cuff: [cuff('#5E2B8C')],
      head: [
        { d: magnetHelmet.shell, color: '#A51C30' },
        shine('#D9536A', 0.8),
        { d: 'M0 -1.4V-9.9', color: '#6E0F1E', stroke: 0.45 },
        { d: magnetHelmet.rim, color: '#6E0F1E', stroke: 0.6 },
        { d: sym((s) => `M${s * 9.6} -1L${s * 7.9} -1.6`), color: '#6E0F1E', stroke: 0.45 },
      ],
    },
  },
  weather: {
    head: 'open',
    glasses: true,
    suit: { torso: '#1A1A1F', sleeves: '#1A1A1F', gloves: '#1A1A1F', legs: '#1A1A1F', shoes: '#0E0E10', boots: '#26262D' },
    cape: '#F5F5F5',
    layers: {
      // Two halves, so the cape opens out like wings on a cheer.
      back: [
        ...[-1, 1].map((s): Layer => ({
          d: `M0 -6.6L${s * 5.4} -6.4Q${s * 9.4} 4 ${s * 10.4} 17.8Q${s * 5.2} 18.6 0 18Z`,
          color: '#F5F5F5',
          pivot: [s * 4.2, -6.2],
          spread: -s * 38,
          cape: true,
        })),
        ...[-1, 1].map((s): Layer => ({
          d: `M${s * 3} -4Q${s * 5} 6 ${s * 6.4} 17M${s * 6} -3Q${s * 8} 6 ${s * 9} 16.6`,
          color: '#C9CED4',
          stroke: 0.5,
          pivot: [s * 4.2, -6.2],
          spread: -s * 38,
          cape: true,
        })),
      ],
      body: [
        TORSO_SHADE,
        { d: 'M-4.6 -6.2Q0 -3.6 4.6 -6.2', color: '#CFD8DC', stroke: 0.5 },
        { d: rect(-5.6, 5.4, 5.6, 6.3), color: '#CFD8DC' },
      ],
      cuff: [cuff('#26262D')],
      head: [
        { d: 'M-7.3 -3.7Q0 -7.2 7.3 -3.7L7.2 -2.7Q0 -6.1 -7.2 -2.7Z', color: '#D7DEE3' },
        { d: 'M-7.3 -3.7Q0 -7.2 7.3 -3.7', color: '#FFFFFF', stroke: 0.3, alpha: 0.8 },
        { d: 'M-1 -5.2L0 -6.5L1 -5.2L0 -4.3Z', color: '#ECEFF1' },
        { d: 'M-7.3 -3.7Q0 -7.2 7.3 -3.7L7.2 -2.7Q0 -6.1 -7.2 -2.7Z', color: '#90A4AE', stroke: 0.3 },
      ],
    },
  },
  web: {
    head: 'open',
    glasses: true,
    suit: { torso: '#D32F2F', sleeves: '#D32F2F', gloves: '#D32F2F', legs: '#1F4FA8', shoes: '#8E1B1B', boots: '#D32F2F' },
    layers: {
      body: [
        // Web lines over the red, out from the middle of the chest; blue down the sides.
        { d: webLines(0, -2.2, 12, [2.4, 4.8, 7.2, 9.6, 12], () => 14), color: '#2A0707', stroke: 0.2, alpha: 0.6 },
        { d: sym((s) => `M${s * 6} -4.8L${s * 5} -4.8Q${s * 2.5} 0.6 ${s * 2.3} 8.2L${s * 6} 8.2Z`), color: '#1F4FA8' },
        { d: sym((s) => `M${s * 5} -4.8Q${s * 2.5} 0.6 ${s * 2.3} 8.2`), color: '#2A0707', stroke: 0.3, alpha: 0.6 },
        TORSO_SHADE,
        // A round little spider of our own: body, head and three short legs a side.
        { d: circ(0, -1.3, 1.1) + circ(0, -2.95, 0.72), color: '#141414' },
        {
          d: sym(
            (s) =>
              `M${s * 0.5} -2.5Q${s * 1.7} -3.5 ${s * 2.1} -4.5M${s * 0.9} -1.7Q${s * 2.2} -2 ${s * 2.8} -2.8M${s * 0.8} -0.8Q${s * 1.9} -0.1 ${s * 2.2} 0.9`
          ),
          color: '#141414',
          stroke: 0.42,
        },
      ],
      // The mask, taken off: carried in the left hand, or hooked on the belt while it's busy.
      hip: webMask([-4.6, 8, 8], 'busyL'),
      cuff: [cuff('#D32F2F', -3.8), { d: 'M-3.8 -1.2L-0.9 0L-3.8 1.2M-2.4 -2.15V2.15', color: '#2A0707', stroke: 0.2, alpha: 0.7 }],
      handL: webMask([2.2, 3.7, -90], 'freeL'),
    },
  },
  four: {
    head: 'open',
    glasses: true,
    suit: { torso: '#1F63C9', sleeves: '#1F63C9', gloves: '#1B1E24', legs: '#1F63C9', shoes: '#121418', boots: '#1B1E24' },
    layers: {
      body: [
        TORSO_SHADE,
        // A black collar with white piping, a white disc with our own "4" on it, a black belt.
        { d: 'M-6 -8.4Q0 -5 6 -8.4L6 -5.8Q0 -2.6 -6 -5.8Z', color: '#1B1E24' },
        { d: 'M-6 -5.8Q0 -2.6 6 -5.8', color: '#FFFFFF', stroke: 0.4 },
        { d: 'M-4.6 -3.6V5.2M4.6 -3.6V5.2', color: '#FFFFFF', stroke: 0.3, alpha: 0.8 },
        { d: circ(0, -0.9, 2.3), color: '#FFFFFF' },
        { d: circ(0, -0.9, 2.3), color: '#1B1E24', stroke: 0.4 },
        { d: 'M0.45 -2.5L-1.05 -0.4H1.25M0.45 -2.5V0.75', color: '#1B1E24', stroke: 0.6 },
        belt('#1B1E24'),
        { d: 'M-5.6 5.4H5.6M-5.6 6.4H5.6', color: '#FFFFFF', stroke: 0.25, alpha: 0.85 },
      ],
      cuff: [cuff('#1B1E24', -3.8)],
    },
  },
};

// ---------- Rules ----------

/** Moves whose right hand is holding the move's own prop (or is at the face, on a hip, tucked away). */
const BUSY_RIGHT: readonly Motion[] = [
  'tennis',
  'guitar',
  'shield',
  'cardthrow',
  'construct',
  'boxing',
  'weights',
  'archery',
  'knit',
  'claws',
  'webswing',
  'thunder',
  'p-peace',
  'p-salute',
  'p-crossed',
  'p-hips',
  'hero',
  'basket',
  'vbset',
  'vbbump',
  'vbspike',
  'jumprope',
  'spell',
  'eyebeam',
  'yoga',
  'meditate',
  'run',
  'speedster',
  'e-zip',
  'e-chute',
  'e-cards',
  'e-web',
  'e-lantern',
];
/** The same for the left hand. */
const BUSY_LEFT: readonly Motion[] = [
  'archery',
  'knit',
  'cardthrow',
  'tennis',
  'weights',
  'boxing',
  'claws',
  'yoga',
  'spell',
  'vbset',
  'vbbump',
  'vbspike',
  'basket',
  'jumprope',
  'p-crossed',
  'p-hips',
  'p-peace',
  'hero',
  'guitar',
  'e-zip',
  'e-chute',
  'e-carpet',
  'meditate',
  'e-horse',
  'run',
  'speedster',
  'eyebeam',
];

/** Whether a hand is free to hold a costume's own prop in this move. */
export function handFree(motion: Motion, side: 'L' | 'R'): boolean {
  // A power move built on a hero idle holds what that idle holds.
  return !(side === 'R' ? BUSY_RIGHT : BUSY_LEFT).includes(baseMotion(motion));
}

/** Whether a layer is drawn in this move. */
export function layerShown(layer: Layer, motion: Motion): boolean {
  if (layer.hideIn && (layer.hideIn.includes(motion) || layer.hideIn.includes(baseMotion(motion)))) return false;
  if (layer.when === 'freeR') return handFree(motion, 'R');
  if (layer.when === 'busyR') return !handFree(motion, 'R');
  if (layer.when === 'freeL') return handFree(motion, 'L');
  if (layer.when === 'busyL') return !handFree(motion, 'L');
  return true;
}

/** Whether the costume keeps the face (eyes, mouth, cheeks, brows) showing: every one does. */
export function showsFace(key: CostumeKey): boolean {
  return key in COSTUME_SPECS;
}

/**
 * The look as the renderer draws it in a costume: the outfit swapped for the suit (a regular-fit
 * long-sleeved top and trousers in its colours, no pattern or watch), and hair, glasses, facial
 * hair, and glasses taken off where the headgear covers them. The face (skin, eyes, mouth, facial
 * hair, freckles) always stays.
 */
export function dressLook(look: CharacterLook, key: CostumeKey): CharacterLook {
  const spec = COSTUME_SPECS[key];
  return {
    ...look,
    hair: spec.head === 'open' ? look.hair : 'bald',
    glasses: spec.glasses ? look.glasses : 'none',
    glassesColor: spec.glasses ? look.glassesColor : null,
    top: 'longsleeve',
    topFit: 'regular',
    topColor: spec.suit.torso,
    sleeveColor: spec.suit.sleeves,
    pattern: 'none',
    bottom: 'trousers',
    bottomFit: 'regular',
    pantsColor: spec.suit.legs,
    shoeColor: spec.suit.shoes,
    watch: 'none',
  };
}
