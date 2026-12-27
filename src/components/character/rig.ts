// The character rig: every animated shape of a podium scene, worked out for a moment in time.
// All functions are worklets so they run on the UI thread each frame. A scene is 120 × 60 units
// (viewBox "-30 0 120 60"): the character stands in x 0–60 on y = 58.5, pets use the sides.
// Ported one-to-one from the approved web preview.

import {
  CARPET,
  HORSE_LAUNCH,
  UFO,
  ZIP,
  gallopPhase,
  jumpLimbs,
  type EntranceKind,
  type EntrancePose,
} from '@/components/character/entrance';
import type { Bottom, Expression, Fit, HairStyle, Idle, Pet, Top } from '@/lib/character';
import type { CostumeKey } from '@/lib/costumes';

/** Poses struck for a journey postcard. */
export type PostcardPose = 'p-peace' | 'p-salute' | 'p-crossed' | 'p-hips';

/** A hero costume's power move (see POWER_MOTION). */
export type PowerMotion = `pw-${CostumeKey}`;

/**
 * A podium idle, 'walk' (the Today screen's walker), a recap reaction ('cheer' on the podium,
 * 'sad' off it), an entrance, a postcard pose, or a hero costume's power move.
 */
export type Motion = Idle | 'walk' | 'cheer' | 'sad' | EntrancePose | PostcardPose | PowerMotion | 'unmask';

/**
 * Mr Doom's reveal, played once from t = 0: the iron mask held over the face, then pulled away and
 * down to the side, where the costume carries it. It ends in the iron mask power move's first pose.
 */
export const UNMASK_SECONDS = 1.6;
/** The unmask's beats, in seconds: holding the mask on, then pulling it away. */
const UNMASK_HOLD = 0.45;
const UNMASK_PULL = 1.25;

/** Each hero costume's own power move: a loop with its effects, drawn in the scene. */
export const POWER_MOTION: Record<CostumeKey, PowerMotion> = {
  armour: 'pw-armour',
  captain: 'pw-captain',
  thunder: 'pw-thunder',
  claws: 'pw-claws',
  visor: 'pw-visor',
  ironmask: 'pw-ironmask',
  cards: 'pw-cards',
  panther: 'pw-panther',
  wings: 'pw-wings',
  horns: 'pw-horns',
  magnet: 'pw-magnet',
  weather: 'pw-weather',
  web: 'pw-web',
  four: 'pw-four',
};

/** Seconds per loop of each power move. Each starts from a standing pose at t = 0. */
export const POWER_SECONDS: Record<PowerMotion, number> = {
  'pw-armour': 2.2,
  'pw-captain': 2.4,
  'pw-thunder': 2.6,
  'pw-claws': 3,
  'pw-visor': 2.2,
  'pw-ironmask': 2.4,
  'pw-cards': 2.4,
  'pw-panther': 2.6,
  'pw-wings': 3.2,
  'pw-horns': 2.8,
  'pw-magnet': 2.4,
  'pw-weather': 2.4,
  'pw-web': 4.2,
  'pw-four': 2.4,
};

/**
 * Power moves built on a hero idle: they play its pose and props (on the same loop, but always
 * from its start) and add their own effects on top.
 */
const POWER_BASE: Partial<Record<PowerMotion, Idle>> = {
  'pw-captain': 'shield',
  'pw-claws': 'claws',
  'pw-visor': 'eyebeam',
  'pw-cards': 'cardthrow',
};

/** The power move for a costume. */
export function powerFor(costume: CostumeKey): PowerMotion {
  return POWER_MOTION[costume];
}

export function isPowerMotion(m: Motion): m is PowerMotion {
  'worklet';
  return m.startsWith('pw-');
}

/** The move whose pose and props a motion plays: a power move's hero idle, or itself. */
export function baseMotion(m: Motion): Motion {
  'worklet';
  return (isPowerMotion(m) && POWER_BASE[m]) || m;
}

/** The entrances whose motion is a jump (crouch, spring, land), by their rig motion. */
const JUMP_ENTRANCES: Partial<Record<Motion, EntranceKind>> = {
  'e-jump': 'bigjump',
  'e-cards': 'cards',
  'e-cars': 'cars',
  'e-horse': 'horseride',
  'e-carpet': 'carpet',
  'e-ufo': 'ufo',
  'e-zip': 'zipline',
};

/** `facing` turns the face toward where they're walking: -1 left, 0 ahead, 1 right. */
export type RigLook = {
  hair: HairStyle;
  top: Top;
  bottom: Bottom;
  topFit?: Fit;
  bottomFit?: Fit;
  expression: Expression;
  idle: Motion;
  pets: Pet[];
  facing?: number;
};
export type Frame = Record<string, number | string>;

const TAU = Math.PI * 2;
const HIP = { x: 30, y: 45 };
const NECK = { x: 30, y: 31 };
const HEAD = { x: 30, y: 23, r: 8.5 };
const SHOULDER_L = { x: 25.5, y: 33 };
const SHOULDER_R = { x: 34.5, y: 33 };
const HIP_L = { x: 27.5, y: 45 };
const HIP_R = { x: 32.5, y: 45 };
const UPPER = 6.5;
const FORE = 6;
const LEG = 12;
export const YARN_BALL = { x: 45.5, y: 55.9 };
/** Where each cat sits: first cat, second cat. */
export const CAT_X = [-4, -14];
export const DOG_X = 66;
/**
 * Close enough that the horse's tail stays over its own podium block, and far enough that its nose
 * (about 16 in front, grazing) clears the character's outstretched right arm (reaches x ≈ 47).
 */
export const HORSE_X = 64;
/** Where the web swing hangs from: above the top of the scene. */
const WEB_PIVOT = { x: 30, y: -20 };
/** Where the web power's swing hangs from: above its raised hand. */
const WEB_ANCHOR = { x: 43, y: -20 };
/** Where the web power's shot splats: out to the right, in view. */
const WEB_SPLAT = { x: 77, y: 25 };
/** Walk cycles per second (two steps each). */
const WALK_HZ = 1;
/** Seconds per hop of the podium cheer. */
export const CHEER_HOP = 0.8;

type Pt = { x: number; y: number };
type Arm = { a: number; f: number };
type Ball = { kind: 'soccer' | 'volley' | 'basket' | 'tennis'; x: number; y: number; spin: number; opacity?: number };
type Pose = {
  angle: number;
  pivot?: Pt;
  lie?: boolean;
  bob: number;
  tilt: number;
  shadow?: number;
  armsFront?: boolean;
  armL: Arm;
  armR: Arm;
  legL: number;
  legR: number;
  kneeL?: number;
  kneeR?: number;
  liftL?: number;
  liftR?: number;
  eyes: number;
  mouth: { w: number; curve: number; open?: number };
  bicep?: number;
  zzz?: number;
  ball?: Ball;
  knit?: boolean;
  /** Archery: string pulled back (1) or released (0), how far the arrow has flown, its opacity. */
  bow?: { drawn: number; fly: number; arrowO: number };
  /** Guitar: progress of a music note floating up (0 → 1). */
  guitar?: number;
  /** Jump rope: the rope's angle around the body (radians). */
  rope?: number;
  /** Skateboard: how high the board has popped and its tilt (degrees). */
  board?: { lift: number; deg: number };
  /** Meditate: the aura's pulse (0 → 1). */
  aura?: number;
  /** Tennis: a racket in the right hand. */
  racket?: boolean;
  /** Web swing: how far the web has shot from the right hand toward its anchor (0 → 1), and its opacity. */
  web?: { reach: number; o: number };
  /** Card throw: the glowing card (in the hand until thrown) and its burst at the end. */
  card?: {
    spring: number;
    held: boolean;
    charge: number;
    x: number;
    y: number;
    deg: number;
    o: number;
    burstR: number;
    burstO: number;
  };
  /** Hero pose: the cape's flutter time. */
  cape?: number;
  /** Power construct: the glowing hammer's angle and opacity, and the shockwave where it lands. */
  construct?: { deg: number; o: number; rise: number; rippleR: number; rippleO: number };
  /** Shield throw: where the shield is (in the hand when `held`), its spin, and whether it shows. */
  shield?: { held: boolean; x: number; y: number; spin: number };
  /** Thunder strike: the hammer in the raised hand, and the lightning bolt's flash (0 = none). */
  thunder?: { bolt: number; seed: number };
  /** Claws: how far the blades are out of the fists (0 → 1). */
  claws?: number;
  /** Claw slash effects: each swing's progress, how far the strike is (0 → 1) and the claw tips' path; the "snikt" flash (0 → 1, -1 = off). */
  clawFx?: { swings: { v: number; lam: number; pts: number[] }[]; snikt: number };
  /** Eye beam: the eyes' charge glow (0 → 1), the beam's strength (0 = off) and its up/down sweep. */
  eyebeam?: { charge: number; beam: number; sweep: number };
  /** Spell circle: how much the circle shows (0 → 1). */
  spell?: number;
  /** Speedster: which crackle pattern of lightning to show this moment. */
  sparks?: number;
  /** How far the head hangs toward the chest. */
  headDrop?: number;
  /** Sitting cross-legged (meditating, on the magic carpet): the top stops at the waist and a skirt spreads over the lap. */
  crossLegged?: boolean;
  /** Sad brows, plus a tear's progress down the cheek (0 → 1). */
  tear?: number;
  /** Two fingers up in a V from the right hand. */
  peace?: boolean;
  /** Hands hidden (tucked under folded arms). */
  tuckHands?: boolean;
  /** How high in the air a hop is (0 → 1), for costume capes and wings that open on a cheer. */
  air?: number;
  /** Moves the whole figure sideways (a pounce, a swoop). */
  shiftX?: number;
  /** How far costume wings and split capes swing open (1 = as on a cheer's top). */
  open?: number;
  /**
   * A rubbery right arm: how many times its own length it's stretched to, how far its middle bows
   * out sideways (a wobble), and how much the fist squashes flat against what it hits (0 → 1).
   */
  stretchR?: { k: number; bow: number; squash: number };
};

function f(n: number): string {
  'worklet';
  return n.toFixed(2);
}

/** A repeatable pseudo-random number in [0, 1) for an integer (for flickering lightning). */
function hash01(n: number): number {
  'worklet';
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** Smoothstep of a value clamped to 0 → 1. */
function sm01(v: number): number {
  'worklet';
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
}

function clamp01(v: number): number {
  'worklet';
  return Math.min(1, Math.max(0, v));
}

// After clamp01: a worklet captures what it calls where it's defined, so its helpers come first.
/** How far the mask is still on the face in the unmask (1 on, 0 in the hand), by its time. */
function unmaskOn(t: number): number {
  'worklet';
  const k = clamp01((t - UNMASK_HOLD) / (UNMASK_PULL - UNMASK_HOLD));
  return 1 - k * k * (3 - 2 * k);
}

function mix(a: number, b: number, k: number): number {
  'worklet';
  return a + (b - a) * k;
}

function rot(p: Pt, c: Pt, a: number): Pt {
  'worklet';
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return { x: c.x + (p.x - c.x) * cos - (p.y - c.y) * sin, y: c.y + (p.x - c.x) * sin + (p.y - c.y) * cos };
}

/** Limb angle convention: 0 = straight down, positive = outward from the body. */
function limb(from: Pt, side: number, angle: number, len: number): Pt {
  'worklet';
  return { x: from.x + side * Math.sin(angle) * len, y: from.y + Math.cos(angle) * len };
}

function blink(t: number, seed: number): number {
  'worklet';
  const period = 3.4;
  const phase = ((t + seed * 1.7) % period) / period;
  const d = Math.abs(phase - 0.5) * period;
  return d < 0.08 ? Math.max(0.1, d / 0.08) : 1;
}

/** 0 → 1 → 0 over a 4 s cycle: closed smile, open into a toothy grin, hold, close. */
function grin(t: number, seed: number): number {
  'worklet';
  const u = ((t + seed * 2.3) % 4) / 4;
  const ease = (v: number) => v * v * (3 - 2 * v);
  if (u < 0.35) return 0;
  if (u < 0.45) return ease((u - 0.35) / 0.1);
  if (u < 0.85) return 1;
  if (u < 0.95) return ease(1 - (u - 0.85) / 0.1);
  return 0;
}

function pose(idle: Motion, t: number, seed: number): Pose {
  'worklet';
  const s = (hz: number, off = 0) => Math.sin(TAU * (hz * t + off + seed));
  if (idle === 'walk') {
    // Seen from the front: feet lift in turn, the body rocks over the planted foot, arms swing.
    const w = s(WALK_HZ);
    const up = Math.max(0, w);
    const down = Math.max(0, -w);
    return {
      angle: 0.035 * w,
      pivot: { x: 30, y: 57 },
      bob: -0.8 * Math.abs(w),
      tilt: -0.04 * w,
      armL: { a: 0.2 + 0.22 * down, f: 0.25 + 0.5 * down },
      armR: { a: 0.2 + 0.22 * up, f: 0.25 + 0.5 * up },
      legL: 0.07 + 0.05 * up,
      legR: 0.07 + 0.05 * down,
      liftL: 3 * up,
      liftR: 3 * down,
      eyes: blink(t, seed),
      mouth: { w: 4.2, curve: 2.2 },
    };
  }
  if (idle === 'archery') {
    // Bow out to the left: draw the string back to the shoulder, aim, loose, reload.
    const u = ((t + seed * 2.4) % 2.4) / 2.4;
    const ease = (v: number) => v * v * (3 - 2 * v);
    // After the shot the drawing hand eases back to its starting spot.
    const pull = u < 0.35 ? ease(u / 0.35) : u < 0.6 ? 1 : u < 0.9 ? 1 - ease((u - 0.6) / 0.3) : 0;
    const flick = u >= 0.6 && u < 0.75 ? Math.sin((Math.PI * (u - 0.6)) / 0.15) : 0;
    // A faint tremble in the bow arm while aiming. Not on the head: shaking its tilt made long
    // hair (which turns with the head) twitch.
    const shake = u >= 0.35 && u < 0.6 ? 0.012 * Math.sin(t * 22) : 0;
    return {
      angle: 0,
      bob: 0,
      tilt: -0.08,
      armL: { a: 1.52 + shake, f: 1.55 + shake },
      armR: { a: mix(0.6, 1.6, pull) + 0.35 * flick, f: mix(-1.4, -1.6, pull) - 0.3 * flick },
      legL: 0.18,
      legR: 0.18,
      eyes: pull > 0.5 ? 0.45 : blink(t, seed),
      mouth: { w: 3.6, curve: pull > 0.5 ? 0.6 : 2 },
      bow: {
        drawn: u < 0.6 ? 1 : 0,
        fly: u < 0.6 ? 0 : ((u - 0.6) / 0.4) * 110,
        arrowO: u < 0.6 ? clamp01(u / 0.08) : 1 - clamp01((u - 0.75) / 0.1),
      },
    };
  }
  if (idle === 'guitar') {
    // Strumming across the body, nodding along, a note drifting up now and then. Both arms sit
    // behind the guitar; the strumming forearm and hand are drawn again in front of it.
    const strum = Math.sin(TAU * 2.2 * (t + seed));
    return {
      angle: 0,
      bob: 0.5 * Math.abs(s(1.1)),
      tilt: 0.08 * s(0.55),
      armL: { a: 1.0, f: 1.4 + 0.05 * s(0.55) },
      armR: { a: 0.35, f: -0.9 + 0.3 * strum },
      legL: 0.1,
      legR: 0.1,
      eyes: blink(t, seed),
      mouth: { w: 4.2, curve: 2.2 },
      guitar: ((t + seed) * 0.55) % 1,
    };
  }
  if (idle === 'jumprope') {
    // The rope swings over the head and under the feet; a hop as it passes underneath.
    const phi = TAU * 1.3 * (t + seed);
    const under = Math.max(0, Math.cos(phi));
    const hop = under * under;
    const turn = 0.12 * Math.sin(phi);
    return {
      angle: 0,
      bob: -3.6 * hop,
      tilt: 0,
      shadow: 1 - 0.3 * hop,
      armL: { a: 0.55 + turn, f: 0.25 + turn },
      armR: { a: 0.55 - turn, f: 0.25 - turn },
      legL: 0.05,
      legR: 0.05,
      kneeL: 0.4 * hop,
      kneeR: 0.4 * hop,
      eyes: blink(t, seed),
      mouth: { w: 4.4, curve: 2.4 },
      rope: phi,
    };
  }
  if (idle === 'yoga') {
    // Tree pose: one foot on the other leg, palms together in front of the chest, eyes closed,
    // a slow sway to keep balance.
    const breathe = s(0.2);
    return {
      angle: 0.03 * s(0.27),
      pivot: { x: 27.5, y: 57 },
      bob: 0.2 * breathe,
      tilt: 0.02 * breathe,
      armsFront: true,
      armL: { a: 0.5 + 0.02 * breathe, f: -1.2 },
      armR: { a: 0.5 + 0.02 * breathe, f: -1.2 },
      legL: 0.04,
      legR: 1.3,
      kneeR: -2.5,
      eyes: 0.12,
      mouth: { w: 3.2, curve: 1.4 },
    };
  }
  if (idle === 'run') {
    // Running on the spot: quick high steps, bent arms pumping, a bounce on every stride.
    const w = s(1.8);
    const up = Math.max(0, w);
    const down = Math.max(0, -w);
    return {
      angle: 0.03 * w,
      pivot: { x: 30, y: 57 },
      bob: -1.4 * Math.abs(w),
      tilt: -0.05 * w,
      armL: { a: 0.3 + 0.35 * down, f: -1 + 0.6 * down },
      armR: { a: 0.3 + 0.35 * up, f: -1 + 0.6 * up },
      legL: 0.06 + 0.08 * up,
      legR: 0.06 + 0.08 * down,
      liftL: 5 * up,
      liftR: 5 * down,
      eyes: blink(t, seed),
      mouth: { w: 4.6, curve: 2.4 },
    };
  }
  if (idle === 'skate') {
    // Riding a skateboard: arms out for balance, a gentle carve, and an ollie every few seconds.
    const u = ((t + seed * 3) % 3) / 3;
    const k = u > 0.72 ? (u - 0.72) / 0.28 : -1;
    const air = k >= 0 ? Math.sin(Math.PI * k) : 0;
    const pop = k >= 0 ? Math.sin(TAU * k) : 0;
    return {
      angle: 0.04 * s(0.33),
      pivot: { x: 30, y: 57 },
      bob: -4.8 - 8 * air,
      tilt: -0.04 * s(0.33),
      armL: { a: 1.05 + 0.15 * s(0.5) + 0.4 * air, f: 1.3 + 0.3 * air },
      armR: { a: 1.05 - 0.15 * s(0.5) + 0.4 * air, f: 1.3 + 0.3 * air },
      legL: 0.16,
      legR: 0.16,
      shadow: 1.6 - 0.6 * air,
      eyes: blink(t, seed),
      mouth: { w: 4.8, curve: 2.6 },
      board: { lift: 8 * air, deg: -16 * pop },
    };
  }
  if (idle === 'boxing') {
    // Bouncing in a guard, throwing a jab out to each side in turn.
    const u = ((t + seed) % 1.2) / 1.2;
    const jab = (v: number) => (v >= 0 && v < 0.2 ? Math.sin((Math.PI * v) / 0.2) : 0);
    const pl = jab(u);
    const pr = jab(u - 0.5);
    return {
      angle: 0,
      bob: -0.8 * Math.abs(s(1.7)),
      tilt: 0.06 * (pr - pl),
      armsFront: true,
      armL: { a: mix(0.35, 1.5, pl), f: mix(-2.3, 1.55, pl) },
      armR: { a: mix(0.35, 1.5, pr), f: mix(-2.3, 1.55, pr) },
      legL: 0.2,
      legR: 0.2,
      eyes: blink(t, seed),
      mouth: { w: 3.8, curve: 1.2 },
    };
  }
  if (idle === 'tennis') {
    // A serve: toss with the left hand, racket cocked behind the head, swing through, hit.
    const u = ((t + seed * 2.6) % 2.6) / 2.6;
    const ease = (v: number) => v * v * (3 - 2 * v);
    // The racket arm and body at any point in the serve, so the ball can be aimed at the racket.
    const serve = (v: number) => {
      const cock = v < 0.45 ? ease(v / 0.45) : 1;
      const swing = ease(clamp01((v - 0.48) / 0.12));
      const back = ease(clamp01((v - 0.7) / 0.3));
      return {
        swing,
        back,
        bob: -1.2 * Math.sin(Math.PI * swing) * (1 - back),
        a: mix(mix(mix(0.4, 2.5, cock), 0.9, swing), 0.4, back),
        f: mix(mix(mix(0.6, Math.PI + 1, cock), 1.1, swing), 0.6, back),
      };
    };
    const now = serve(u);
    // Contact near the top of the swing: the ball meets the middle of the racket head.
    const HIT = 0.52;
    const at = serve(HIT);
    const hitElbow = limb(SHOULDER_R, 1, at.a, UPPER);
    const hitHand = limb(hitElbow, 1, at.f, FORE);
    const hit = {
      x: hitHand.x + ((hitHand.x - hitElbow.x) / FORE) * 7.4,
      y: hitHand.y + ((hitHand.y - hitElbow.y) / FORE) * 7.4 + at.bob,
    };
    const tossAt = (v: number) => (v < 0.3 ? ease(v / 0.3) : v < 0.55 ? 1 : 1 - ease(clamp01((v - 0.55) / 0.3)));
    const tossHand = (k: number) => limb(limb(SHOULDER_L, -1, mix(0.3, 2.8, k), UPPER), -1, mix(0.3, 2.9, k), FORE);
    const toss = tossAt(u);
    const handL = tossHand(toss);
    // Released from the hand where it is at the moment of the toss.
    const released = tossHand(tossAt(0.12));
    const start = { x: released.x, y: released.y - 1.5 };
    let ball: Ball;
    if (u < 0.12) ball = { kind: 'tennis', x: handL.x, y: handL.y - 1.5, spin: 0 };
    else if (u < HIT) {
      // Tossed up from the left hand, peaking above the contact point, dropping onto the strings.
      const k = (u - 0.12) / (HIT - 0.12);
      ball = { kind: 'tennis', x: mix(start.x, hit.x, k), y: mix(start.y, hit.y, k) - 20 * Math.sin(Math.PI * k), spin: t * 3 };
    } else {
      const k = clamp01((u - HIT) / 0.25);
      ball = {
        kind: 'tennis',
        x: mix(hit.x, 96, k),
        y: mix(hit.y, hit.y + 26, k),
        spin: t * 9,
        opacity: 1 - clamp01((k - 0.7) / 0.3),
      };
    }
    return {
      angle: 0,
      bob: now.bob,
      tilt: -0.1 * toss + 0.08 * now.swing * (1 - now.back),
      armL: { a: mix(0.3, 2.8, toss), f: mix(0.3, 2.9, toss) },
      armR: { a: now.a, f: now.f },
      legL: 0.14,
      legR: 0.14,
      eyes: blink(t, seed),
      mouth: { w: 4, curve: 1.8 },
      ball,
      racket: true,
    };
  }
  if (idle === 'meditate') {
    // Floating cross-legged, hands on the knees, eyes closed, in a softly pulsing glow.
    const fl = s(0.25);
    return {
      angle: 0,
      bob: -5 + 1.2 * fl,
      tilt: 0.02 * s(0.2),
      shadow: 0.55 - 0.1 * fl,
      armL: { a: 0.62, f: 0.05 },
      armR: { a: 0.62, f: 0.05 },
      legL: 1.35,
      legR: 1.35,
      kneeL: 2.7,
      kneeR: -2.7,
      crossLegged: true,
      eyes: 0.1,
      mouth: { w: 3.4, curve: 1.4 },
      aura: (fl + 1) / 2,
    };
  }
  if (idle === 'webswing') {
    // Aim up, shoot a web to a point high above, jump and swing back and forth on it, land back
    // on the same spot, and let the web go.
    const u = ((t + seed * 4.2) % 4.2) / 4.2;
    const ease = (v: number) => v * v * (3 - 2 * v);
    const raise = ease(clamp01(u / 0.14)) * (1 - ease(clamp01((u - 0.9) / 0.1)));
    // A quick wrist flick as it fires.
    const flick = u > 0.14 && u < 0.22 ? Math.sin((Math.PI * (u - 0.14)) / 0.08) : 0;
    const reach = ease(clamp01((u - 0.15) / 0.1));
    // The swing: off the ground, the arc grows and dies away so it starts and lands at rest.
    const k = clamp01((u - 0.28) / 0.56);
    const lift = ease(clamp01(k / 0.12)) * (1 - ease(clamp01((k - 0.88) / 0.12)));
    const sw = Math.sin(TAU * 1.5 * k) * Math.sin(Math.PI * k);
    return {
      angle: 0.32 * sw,
      pivot: WEB_PIVOT,
      bob: -6 * lift,
      tilt: -0.15 * sw,
      shadow: 1 - 0.5 * lift,
      armL: { a: mix(0.3, 1.2 + 0.2 * sw, lift), f: mix(0.4, 1.6, lift) },
      armR: { a: mix(0.35, 2.75, raise), f: mix(0.4, 2.95 - 0.5 * flick, raise) },
      legL: mix(0.08, 0.25, lift),
      legR: mix(0.08, 0.1, lift),
      kneeL: 1.2 * lift,
      kneeR: 0.6 * lift,
      eyes: blink(t, seed),
      mouth: { w: 4.8, curve: 2.6 },
      web: { reach, o: 1 - clamp01((u - 0.86) / 0.06) },
    };
  }
  if (idle === 'cardthrow') {
    // Spring cards from the left hand to the right in an arc, charge one until it glows, flick it
    // out to the right, and it bursts at the edge.
    const u = ((t + seed * 2.4) % 2.4) / 2.4;
    const ease = (v: number) => v * v * (3 - 2 * v);
    // Hands spread wide while the cards spring across, then come in to charge, then the throw.
    const spread = u < 0.06 ? ease(u / 0.06) : u < 0.3 ? 1 : 1 - ease(clamp01((u - 0.3) / 0.1));
    const wind = u < 0.3 ? 0 : u < 0.42 ? ease((u - 0.3) / 0.12) : u < 0.52 ? 1 : 0;
    const thr = u < 0.42 ? 0 : u < 0.52 ? ease((u - 0.42) / 0.1) : 1 - ease(clamp01((u - 0.62) / 0.3));
    const fly = clamp01((u - 0.52) / 0.28);
    const burst = clamp01((u - 0.8) / 0.15);
    return {
      angle: 0,
      bob: 0,
      tilt: 0.06 * thr - 0.05 * wind,
      armL: { a: mix(0.45, 0.9, spread), f: mix(-1.3, 1, spread) },
      armR: {
        a: mix(mix(mix(0.35, 0.9, spread), 0.2, wind), 1.55, thr),
        f: mix(mix(mix(0.5, 1, spread), -1.9, wind), 1.6, thr),
      },
      legL: 0.18,
      legR: 0.18,
      eyes: blink(t, seed),
      mouth: { w: 4.2, curve: 1.6 },
      card: {
        // 0 → 1 while the cards stream across (before the throw); -1 otherwise.
        spring: u >= 0.05 && u < 0.3 ? (u - 0.05) / 0.25 : -1,
        held: u < 0.52,
        charge: u < 0.52 ? wind : 1,
        x: mix(46.8, 84, fly),
        y: mix(35, 30, fly),
        deg: fly * 900,
        o: u < 0.8 ? 1 : 0,
        burstR: 1 + 7 * burst,
        burstO: u >= 0.8 && u < 0.95 ? 1 - burst : 0,
      },
    };
  }
  if (idle === 'hero') {
    // Hands on hips, chest out, cape flying behind.
    const br = s(0.3);
    return {
      angle: 0,
      bob: 0.3 * br,
      tilt: 0.05 + 0.02 * s(0.25),
      armL: { a: 0.75, f: -0.9 },
      armR: { a: 0.75, f: -0.9 },
      legL: 0.22,
      legR: 0.22,
      eyes: blink(t, seed),
      mouth: { w: 4.6, curve: 2.2 },
      cape: t + seed * 5,
    };
  }
  if (idle === 'construct') {
    // Raise the ring hand; a solid green hammer rises out of the ground into it, slams down, sends
    // out a shockwave, and fades.
    const u = ((t + seed * 2.4) % 2.4) / 2.4;
    const ease = (v: number) => v * v * (3 - 2 * v);
    const raise = ease(clamp01(u / 0.2)) * (1 - ease(clamp01((u - 0.85) / 0.15)));
    const form = u >= 0.12 ? 1 : 0;
    // 1 while still underground, 0 once it's up in the hand.
    const rise = 1 - ease(clamp01((u - 0.12) / 0.26));
    const slam = ease(clamp01((u - 0.42) / 0.1));
    const fade = clamp01((u - 0.72) / 0.18);
    const ripple = clamp01((u - 0.52) / 0.3);
    return {
      angle: 0,
      bob: 0.8 * slam * (1 - fade),
      tilt: 0.08 * slam * (1 - fade),
      armL: { a: 0.3, f: 0.4 },
      armR: { a: mix(0.3, 1.5 - 0.25 * slam, raise), f: mix(0.4, 1.55 - 0.2 * slam, raise) },
      legL: 0.2,
      legR: 0.2,
      eyes: blink(t, seed),
      mouth: { w: 4.4, curve: 1.8 },
      construct: {
        deg: mix(-90, 48, slam),
        o: form * (1 - fade),
        rise,
        rippleR: 2 + 14 * ripple,
        rippleO: u >= 0.52 && u < 0.82 ? 1 - ripple : 0,
      },
    };
  }
  if (idle === 'flight') {
    // Hovering off the ground, one fist up, ready to take off, cape streaming below.
    const h = s(0.5);
    return {
      angle: 0,
      bob: -8 + 1.6 * h,
      tilt: 0.04 * s(0.3),
      shadow: 0.45 + 0.08 * h,
      armL: { a: 0.35, f: 0.3 },
      armR: { a: 2.9, f: 3.05 },
      legL: 0.03,
      legR: 0.08,
      liftR: 1.5,
      eyes: blink(t, seed),
      mouth: { w: 4.6, curve: 2.4 },
      cape: t * 1.6 + seed * 5,
    };
  }
  if (idle === 'shield') {
    // Wind up, hurl a round shield out to the right; it curves back and is caught.
    const u = ((t + seed * 2.4) % 2.4) / 2.4;
    const ease = (v: number) => v * v * (3 - 2 * v);
    const wind = u < 0.25 ? ease(u / 0.25) : u < 0.36 ? 1 : 0;
    const thr = u < 0.25 ? 0 : u < 0.36 ? ease((u - 0.25) / 0.11) : u < 0.78 ? 1 : 1 - ease(clamp01((u - 0.78) / 0.12));
    const k = clamp01((u - 0.34) / 0.46);
    // Out and back along an arc that rises in the middle; caught where it left the hand.
    const out = Math.sin(Math.PI * k);
    return {
      angle: 0,
      bob: 0,
      tilt: 0.06 * thr - 0.05 * wind,
      armL: { a: 0.3, f: 0.4 },
      armR: { a: mix(mix(0.35, 0.25, wind), 1.5, thr), f: mix(mix(0.5, -1.9, wind), 1.55, thr) },
      legL: 0.2,
      legR: 0.2,
      eyes: blink(t, seed),
      mouth: { w: 4.4, curve: 2 },
      shield: { held: u < 0.34 || u > 0.8, x: mix(47, 84, out), y: 34 - 9 * out, spin: t * 18 },
    };
  }
  if (idle === 'thunder') {
    // Raise a hammer to the sky; lightning strikes it in a few flickering flashes; lower it.
    const u = ((t + seed * 2.6) % 2.6) / 2.6;
    const ease = (v: number) => v * v * (3 - 2 * v);
    const raise = ease(clamp01(u / 0.25)) * (1 - ease(clamp01((u - 0.8) / 0.2)));
    const strike = u > 0.35 && u < 0.6 ? Math.floor(t * 18) % 3 !== 0 : false;
    return {
      angle: 0,
      bob: strike ? 0.4 : 0,
      tilt: -0.05 * raise,
      armL: { a: 0.45 + 0.2 * raise, f: 0.5 + 0.2 * raise },
      armR: { a: mix(0.35, 2.85, raise), f: mix(0.4, 3.1, raise) },
      legL: 0.22,
      legR: 0.22,
      eyes: strike ? 0.6 : blink(t, seed),
      mouth: { w: 4.8, curve: strike ? 3 : 2 },
      thunder: { bolt: strike ? 1 : 0, seed: Math.floor(t * 18) },
    };
  }
  if (idle === 'claws') {
    // Crouch with fists up, SNIKT: blades shoot out of both fists, a chop with each arm across the
    // body leaving three glowing claw marks, then both arms together in a big X, blades go back.
    // The arms swing straight from the shoulders, so the marks follow the claw tips.
    const u = ((t + seed * 3) % 3) / 3;
    const ease = (v: number) => v * v * (3 - 2 * v);
    const guard = ease(clamp01(u / 0.14)) * (1 - ease(clamp01((u - 0.92) / 0.08)));
    const ext = ease(clamp01((u - 0.18) / 0.04)) * (1 - ease(clamp01((u - 0.9) / 0.04)));
    const gA = mix(0.3, 0.25, guard);
    const gF = mix(0.4, Math.PI - 0.35, guard);
    const W = 0.16;
    // Progress through a swing that starts at `at`: 0 → 1, or -1 when it isn't swinging.
    const win = (at: number) => (u >= at && u < at + W ? (u - at) / W : -1);
    // Guard → raise the arm to `from` → strike through to `to` → back to guard.
    const lam = (v: number) => ease(clamp01((v - 0.3) / 0.35));
    const swingArm = (v: number, from: number, to: number) => {
      if (v < 0) return { a: gA, f: gF };
      const wind = ease(clamp01(v / 0.3));
      const back = ease(clamp01((v - 0.85) / 0.15));
      const m = (g: number) => mix(mix(mix(g, from, wind), to, lam(v)), g, back);
      return { a: m(gA), f: m(gF) };
    };
    // The claw tips' path through a swing (body coordinates), for the glowing marks.
    const trail = (side: number, from: number, to: number) => {
      const sh = side < 0 ? SHOULDER_L : SHOULDER_R;
      const pts: number[] = [];
      for (let i = 0; i <= 12; i++) {
        const g = mix(from, to, i / 12);
        const tip = limb(limb(sh, side, g, UPPER + FORE), side, g, 5);
        pts.push(tip.x, tip.y);
      }
      return pts;
    };
    const vR = win(0.34);
    const vL = win(0.52);
    const vX = win(0.7);
    const bump = (v: number) => (v >= 0 ? Math.sin(Math.PI * v) : 0);
    const swings: { v: number; lam: number; pts: number[] }[] = [];
    if (vR >= 0) swings.push({ v: vR, lam: lam(vR), pts: trail(1, 2.7, -0.5) });
    if (vL >= 0) swings.push({ v: vL, lam: lam(vL), pts: trail(-1, 2.7, -0.5) });
    if (vX >= 0) {
      swings.push({ v: vX, lam: lam(vX), pts: trail(1, 2.9, -0.9) });
      swings.push({ v: vX, lam: lam(vX), pts: trail(-1, 2.9, -0.9) });
    }
    const armR = vX >= 0 ? swingArm(vX, 2.9, -0.9) : swingArm(vR, 2.7, -0.5);
    const armL = vX >= 0 ? swingArm(vX, 2.9, -0.9) : swingArm(vL, 2.7, -0.5);
    const sn = u >= 0.18 && u < 0.3 ? (u - 0.18) / 0.12 : -1;
    return {
      angle: 0,
      bob: 1.2 * guard + 0.8 * bump(vX),
      tilt: 0.06 * (bump(vL) - bump(vR)),
      armsFront: true,
      armL,
      armR,
      legL: 0.28,
      legR: 0.28,
      eyes: blink(t, seed),
      mouth: { w: 3.4, curve: -0.9 },
      claws: ext,
      clawFx: { swings, snikt: sn },
    };
  }
  if (idle === 'eyebeam') {
    // Hand to the temple, the eyes charge up red, a beam fires from them off to the right while the
    // head kicks back and sweeps it a little, then the glow cools.
    const u = ((t + seed * 2.2) % 2.2) / 2.2;
    const ease = (v: number) => v * v * (3 - 2 * v);
    const raise = ease(clamp01(u / 0.18)) * (1 - ease(clamp01((u - 0.85) / 0.15)));
    const blast = u >= 0.45 && u < 0.66;
    const kick = blast ? Math.sin((Math.PI * (u - 0.45)) / 0.21) : 0;
    const charge = u < 0.45 ? clamp01((u - 0.18) / 0.27) : blast ? 1 : Math.max(0, 1 - (u - 0.66) / 0.12);
    return {
      angle: 0,
      bob: 0,
      tilt: -0.1 * kick,
      armsFront: true,
      armL: { a: 0.3, f: 0.4 },
      armR: { a: mix(0.35, 2.4, raise), f: mix(0.4, Math.PI + 0.21, raise) },
      legL: 0.22,
      legR: 0.22,
      eyes: charge > 0.3 ? 0.5 : blink(t, seed),
      mouth: { w: 3.8, curve: 0.6 },
      eyebeam: { charge, beam: blast ? 1 - 0.3 * kick : 0, sweep: blast ? Math.sin(TAU * 2 * (u - 0.45)) : 0 },
    };
  }
  if (idle === 'spell') {
    // Hands circling in front of the chest, a glowing rune circle turning between them.
    const c = Math.cos(TAU * 0.5 * (t + seed));
    const sn = Math.sin(TAU * 0.5 * (t + seed));
    return {
      angle: 0,
      bob: 0.3 * sn,
      tilt: 0.04 * c,
      armsFront: true,
      armL: { a: 0.75 + 0.1 * sn, f: -0.95 + 0.15 * c },
      armR: { a: 0.75 - 0.1 * sn, f: -0.95 - 0.15 * c },
      legL: 0.2,
      legR: 0.2,
      eyes: blink(t, seed),
      mouth: { w: 3.6, curve: 1.2 },
      spell: 0.75 + 0.25 * sn,
    };
  }
  if (idle === 'weights') {
    // Alternating dumbbell curls: each forearm comes up to the shoulder in turn; a little effort
    // squint at the top of every rep.
    const u = ((t + seed * 2.4) % 2.4) / 2.4;
    const rep = (v: number) => (v >= 0 && v < 0.5 ? Math.sin((Math.PI * v) / 0.5) : 0);
    const cl = rep(u);
    const cr = rep(u - 0.5);
    const effort = Math.max(cl, cr);
    return {
      angle: 0,
      bob: 0.4 * effort,
      tilt: 0.04 * (cr - cl),
      armL: { a: 0.15, f: mix(0.15, Math.PI - 0.1, cl) },
      armR: { a: 0.15, f: mix(0.15, Math.PI - 0.1, cr) },
      legL: 0.2,
      legR: 0.2,
      eyes: effort > 0.8 ? 0.45 : blink(t, seed),
      mouth: { w: 3.8, curve: effort > 0.8 ? 0.4 : 1.6 },
    };
  }
  if (idle === 'speedster') {
    // Running so fast it's a blur: quick strides, a forward lean, lightning crackling around.
    const w = s(3.4);
    const up = Math.max(0, w);
    const down = Math.max(0, -w);
    return {
      angle: 0.03 * w,
      pivot: { x: 30, y: 57 },
      bob: -1.6 * Math.abs(w),
      tilt: -0.06 * w,
      armL: { a: 0.35 + 0.5 * down, f: -1.1 + 0.8 * down },
      armR: { a: 0.35 + 0.5 * up, f: -1.1 + 0.8 * up },
      legL: 0.06 + 0.1 * up,
      legR: 0.06 + 0.1 * down,
      liftL: 6 * up,
      liftR: 6 * down,
      eyes: blink(t, seed),
      mouth: { w: 4.8, curve: 2.6 },
      sparks: Math.floor(t * 12),
    };
  }
  if (idle === 'e-carpet' && t < CARPET.hop) {
    // Flying in cross-legged on the carpet: one hand on a knee, the other waving, a big grin.
    const wave = Math.sin(t * 9);
    return {
      angle: 0,
      bob: 0,
      tilt: 0.03 * Math.sin(t * 3),
      shadow: 0,
      crossLegged: true,
      armL: { a: 0.62, f: 0.05 },
      armR: { a: 2.4 + 0.15 * wave, f: 2.9 + 0.3 * wave },
      legL: 1.35,
      legR: 1.35,
      kneeL: 2.7,
      kneeR: -2.7,
      eyes: blink(t, seed),
      mouth: { w: 5.6, curve: 2.8, open: 1 },
    };
  }
  if (idle === 'e-ufo' && t < UFO.touchdown) {
    // Floating down the beam: arms out and paddling, legs dangling, mouth open in amazement.
    const f = Math.sin(t * 5);
    return {
      angle: 0,
      bob: 0,
      tilt: 0.04 * f,
      shadow: 0,
      armL: { a: 1.25 + 0.15 * f, f: 1.5 + 0.2 * f },
      armR: { a: 1.25 - 0.15 * f, f: 1.5 - 0.2 * f },
      legL: 0.2,
      legR: 0.2,
      kneeL: 0.2,
      kneeR: -0.2,
      eyes: 1,
      mouth: { w: 2.6, curve: 0, open: 1 },
    };
  }
  if (idle === 'e-zip' && t < ZIP.release) {
    // Hanging from the handle with both hands, legs swinging, grinning all the way down.
    const sw = Math.sin(t * 6);
    return {
      angle: 0,
      bob: 0,
      tilt: 0.03 * sw,
      shadow: 0,
      armL: { a: 2.75, f: 2.95 },
      armR: { a: 2.75, f: 2.95 },
      legL: 0.1 + 0.08 * sw,
      legR: 0.1 - 0.08 * sw,
      kneeL: 0.4,
      kneeR: 0.4,
      eyes: blink(t, seed),
      mouth: { w: 5.6, curve: 2.8, open: 1 },
    };
  }
  if (idle === 'e-horse' && t < HORSE_LAUNCH) {
    // Riding in sideways on the horse, facing us: sitting on its back with the legs dangling down
    // its side and bouncing with the gallop, one hand holding on, the other waving overhead.
    const g = Math.sin(gallopPhase(t));
    const wave = Math.sin(t * 11);
    return {
      angle: 0,
      bob: 0,
      tilt: 0.03 * g,
      shadow: 0,
      armL: { a: 0.45, f: 1.25 },
      armR: { a: 2.45 + 0.2 * wave, f: 2.95 + 0.3 * wave },
      legL: 0.14 + 0.06 * g,
      legR: 0.14 - 0.06 * g,
      kneeL: 0.35,
      kneeR: 0.35,
      liftL: 1.2,
      liftR: 1.2,
      eyes: blink(t, seed),
      mouth: { w: 5.6, curve: 2.8, open: 1 },
    };
  }
  const kind = JUMP_ENTRANCES[idle];
  if (kind) {
    // Podium entrances that jump: crouch, spring up with the arms thrown high and the knees
    // tucked, and absorb the landing. (The container carries them through the air.)
    const { air, squat } = jumpLimbs(kind, t);
    // Before the card launch: a glowing card raised in the right hand, then flicked at the floor.
    const aim = kind === 'cards' ? sm01(t / 0.35) * (1 - sm01((t - 0.5) / 0.1)) : 0;
    const flick = kind === 'cards' ? sm01((t - 0.5) / 0.1) * (1 - sm01((t - 0.72) / 0.1)) : 0;
    const a = mix(mix(0.3, 0.9, squat), 2.7, air);
    const fa = mix(mix(0.4, 0.7, squat), 3, air);
    return {
      angle: 0,
      bob: 2.2 * squat,
      tilt: 0,
      shadow: 0,
      armL: { a, f: fa },
      armR: {
        a: mix(mix(a, 2.4, aim), 1.2, flick),
        f: mix(mix(fa, 2.8, aim), 1.5, flick),
      },
      legL: 0.06 + 0.35 * squat + 0.12 * air,
      legR: 0.06 + 0.35 * squat + 0.12 * air,
      kneeL: 0.9 * air,
      kneeR: 0.9 * air,
      eyes: air > 0 ? 0.8 : blink(t, seed),
      mouth: { w: 5.6, curve: 2.8, open: air },
    };
  }
  if (idle === 'e-fly') {
    // The hovering flight pose, fist up and cape streaming, settling onto the block at the end.
    const land = sm01((t - 1.05) / 0.45);
    return {
      angle: 0,
      bob: (-8 + 1.6 * Math.sin(t * 9)) * (1 - land),
      tilt: 0.04 * Math.sin(t * 5),
      shadow: 0,
      armL: { a: 0.35, f: 0.3 },
      armR: { a: 2.9, f: 3.05 },
      legL: 0.03,
      legR: 0.08,
      liftR: 1.5 * (1 - land),
      eyes: blink(t, seed),
      mouth: { w: 4.6, curve: 2.4 },
      cape: t * 1.6 + seed * 5,
    };
  }
  if (idle === 'e-pop') {
    // Arriving in a flash: arms flung out and up, a big grin.
    return {
      angle: 0,
      bob: 0,
      tilt: 0,
      shadow: 0,
      armL: { a: 2.3, f: 2.6 },
      armR: { a: 2.3, f: 2.6 },
      legL: 0.12,
      legR: 0.12,
      eyes: blink(t, seed),
      mouth: { w: 5.6, curve: 2.8, open: 1 },
    };
  }
  if (idle === 'e-jet') {
    // Rocketing up on a pack: arms down and out, legs together, hair-raising grin.
    return {
      angle: 0,
      bob: -2,
      tilt: 0,
      shadow: 0,
      armL: { a: 0.55, f: 0.6 },
      armR: { a: 0.55, f: 0.6 },
      legL: 0.05,
      legR: 0.05,
      kneeL: 0.25,
      kneeR: 0.15,
      liftL: 0.8,
      liftR: 0.4,
      eyes: 0.9,
      mouth: { w: 5, curve: 2.6, open: 1 },
    };
  }
  if (idle === 'e-chute') {
    // Hanging from the lines overhead, legs swinging.
    const sw = Math.sin(t * 5);
    return {
      angle: 0,
      bob: 0,
      tilt: 0.03 * sw,
      shadow: 0,
      armL: { a: 2.75, f: 2.95 },
      armR: { a: 2.75, f: 2.95 },
      legL: 0.14 + 0.1 * sw,
      legR: 0.14 - 0.1 * sw,
      kneeL: 0.3,
      kneeR: 0.3,
      eyes: blink(t, seed),
      mouth: { w: 5, curve: 2.4, open: 1 },
    };
  }
  if (idle === 'e-lantern') {
    // Rising on a column of green light: arms straight down and a little out, fists clenched,
    // legs together, chin up.
    return {
      angle: 0,
      bob: 0,
      tilt: -0.03,
      shadow: 0,
      armL: { a: 0.22, f: 0.2 },
      armR: { a: 0.22, f: 0.2 },
      legL: 0.02,
      legR: 0.02,
      kneeL: 0.12,
      kneeR: 0.12,
      liftL: 0.6,
      liftR: 0.6,
      eyes: 0.85,
      mouth: { w: 4.2, curve: 1.6 },
    };
  }
  if (idle === 'e-web') {
    // Aim the right hand at the anchor above and shoot, then hang from the line while swinging up
    // (legs trailing), and let go with the arms flung wide.
    const aim = sm01(t / 0.18);
    const free = sm01((t - 1.45) / 0.12);
    return {
      angle: 0,
      bob: 0,
      tilt: 0,
      shadow: 0,
      armsFront: true,
      armL: { a: mix(mix(0.3, 0.5, aim), 1.7, free), f: mix(mix(0.4, 0.9, aim), 1.7, free) },
      armR: { a: mix(mix(0.3, 2.6, aim), 1.7, free), f: mix(mix(0.4, 2.9, aim), 1.7, free) },
      legL: 0.2 + 0.25 * aim,
      legR: 0.1,
      kneeL: 0.5 * aim,
      kneeR: 0.9 * aim,
      eyes: 0.9,
      mouth: { w: 4.6, curve: 2.2, open: free },
    };
  }
  if (idle === 'cheer') {
    // Jumping for joy: arms thrown up, pumping, a hop every beat.
    const u = ((t + seed * CHEER_HOP) % CHEER_HOP) / CHEER_HOP;
    const air = u < 0.55 ? Math.sin((Math.PI * u) / 0.55) : 0;
    const crouch = u >= 0.55 ? Math.sin((Math.PI * (u - 0.55)) / 0.45) : 0;
    const pump = 0.18 * Math.sin(TAU * u);
    return {
      angle: 0,
      bob: -6 * air + crouch,
      tilt: 0.08 * s(0.7),
      shadow: 1 - 0.4 * air,
      armL: { a: 2.55 + pump, f: 2.85 + pump },
      armR: { a: 2.55 - pump, f: 2.85 - pump },
      legL: 0.08 + 0.12 * crouch,
      legR: 0.08 + 0.12 * crouch,
      kneeL: 0.8 * air,
      kneeR: 0.8 * air,
      eyes: blink(t, seed),
      mouth: { w: 5.6, curve: 2.8, open: 1 },
      air,
    };
  }
  if (idle === 'sad') {
    // Slumped and sniffling: head hangs, arms dangle, a tear rolls down now and then.
    const sigh = s(0.22);
    return {
      angle: 0,
      bob: 0.3 + 0.2 * sigh,
      tilt: 0.1 + 0.03 * s(0.15),
      headDrop: 1.4 + 0.3 * sigh,
      armL: { a: 0.06, f: 0.02 },
      armR: { a: 0.06, f: 0.02 },
      legL: 0.05,
      legR: 0.05,
      eyes: 0.55 * blink(t, seed),
      mouth: { w: 3.6, curve: -1.4 },
      tear: ((t + seed * 2.6) % 2.6) / 2.6,
    };
  }
  if (idle === 'wave') {
    const w = s(1.6);
    return {
      angle: 0,
      bob: 0.3 * s(0.6),
      tilt: 0.12 + 0.04 * s(0.6),
      armL: { a: 0.18, f: 0.18 },
      armR: { a: 2.2, f: Math.PI - 0.55 + 0.4 * w },
      legL: 0.07,
      legR: 0.07,
      eyes: blink(t, seed),
      mouth: { w: 4.8, curve: 2.6 },
    };
  }
  if (idle === 'dance') {
    const p1 = (s(1.2) + 1) / 2;
    const p2 = 1 - p1;
    return {
      angle: 0.13 * s(0.6),
      pivot: { x: 30, y: 57 },
      bob: -0.9 * Math.abs(s(1.2)),
      tilt: -0.1 * s(0.6),
      armL: { a: 0.5 + 1.6 * p1, f: 0.5 + 1.6 * p1 + 0.9 },
      armR: { a: 0.5 + 1.6 * p2, f: 0.5 + 1.6 * p2 + 0.9 },
      legL: 0.08 + 0.2 * p1,
      legR: 0.08 + 0.2 * p2,
      eyes: blink(t, seed),
      mouth: { w: 5, curve: 3 },
    };
  }
  if (idle === 'jump') {
    const u = ((t + seed * 1.1) % 1.1) / 1.1;
    const air = u < 0.45 ? Math.sin((Math.PI * u) / 0.45) : 0;
    const crouch = u >= 0.45 ? Math.sin((Math.PI * (u - 0.45)) / 0.55) : 0;
    return {
      angle: 0,
      bob: -9 * air + 1.2 * crouch,
      tilt: 0,
      shadow: 1 - 0.45 * air,
      armL: { a: 0.35 + 2.2 * air, f: 0.35 + 2.4 * air },
      armR: { a: 0.35 + 2.2 * air, f: 0.35 + 2.4 * air },
      legL: 0.06 + 0.18 * crouch,
      legR: 0.06 + 0.18 * crouch,
      eyes: blink(t, seed),
      mouth: { w: 5, curve: 2.8 },
    };
  }
  if (idle === 'sleep') {
    const breathe = s(0.25);
    return {
      angle: -1.45,
      lie: true,
      bob: 0.3 * breathe,
      tilt: -0.12,
      armL: { a: 1.13, f: Math.PI + 0.36 },
      armR: { a: 0.3 + 0.03 * breathe, f: 0.35 },
      legL: 0.05,
      legR: 0.14,
      eyes: 0.08,
      mouth: { w: 2, curve: 0.5 },
      zzz: (t * 0.45 + seed) % 1,
    };
  }
  if (idle === 'soccer') {
    // A ball drops onto the foot, two keepy-uppies, then a big kick.
    const T = 0.9;
    const ct = (t + seed * 3.6) % (4 * T);
    const beat = Math.floor(ct / T);
    const u = (ct % T) / T;
    const touch = u < 0.12 ? 1 - u / 0.12 : u > 0.88 ? (u - 0.88) / 0.12 : 0;
    let legR = 0.25 + 0.25 * touch;
    let liftR = 3.5 * touch;
    let ball: Ball;
    if (beat === 0) {
      ball = { kind: 'soccer', x: 37, y: -6 + 55.6 * u * u, spin: t * 3, opacity: clamp01(u * 4) };
    } else if (beat === 3) {
      const swing = Math.sin(Math.PI * clamp01(u / 0.45));
      legR = mix(0.5, 1.35, swing);
      liftR = 3.5 * (1 - clamp01(u / 0.12)) + 4 * swing;
      const k = clamp01(u / 0.45);
      ball = {
        kind: 'soccer',
        x: mix(37, 92, k),
        y: mix(49.6, 26, k) - 10 * Math.sin(Math.PI * k),
        spin: t * 14,
        opacity: 1 - clamp01((k - 0.6) / 0.4),
      };
    } else {
      ball = { kind: 'soccer', x: 37, y: 49.6 - 13 * 4 * u * (1 - u), spin: t * 6 };
    }
    return {
      angle: 0,
      bob: 0.3 * touch,
      tilt: 0.08,
      armL: { a: 0.55, f: 0.75 },
      armR: { a: 0.55, f: 0.75 },
      legL: 0.06,
      legR,
      liftR,
      eyes: blink(t, seed),
      mouth: { w: 4.4, curve: 2.2 },
      ball,
    };
  }
  if (idle === 'basket') {
    // Four dribbles, then a jump shot.
    const cyc = (t + seed * 3.6) % 3.6;
    if (cyc < 2.2) {
      const v = Math.abs(Math.sin((Math.PI * cyc) / 0.55));
      return {
        angle: 0,
        bob: 0.4 * (1 - v),
        tilt: 0.06,
        armL: { a: 0.2, f: 0.25 },
        armR: { a: 0.42, f: 0.95 - 0.35 * v },
        legL: 0.12,
        legR: 0.12,
        eyes: blink(t, seed),
        mouth: { w: 4.4, curve: 2.2 },
        ball: { kind: 'basket', x: 42, y: 54.5 - 10.3 * v, spin: t * 4, opacity: clamp01(cyc / 0.3) },
      };
    }
    const u = (cyc - 2.2) / 1.4;
    const gather = clamp01(u / 0.2);
    const lift = clamp01((u - 0.2) / 0.2);
    const air = u > 0.25 && u < 0.75 ? Math.sin((Math.PI * (u - 0.25)) / 0.5) : 0;
    const release = clamp01((u - 0.45) / 0.35);
    const land = clamp01((u - 0.78) / 0.2);
    // 0 at both ends of the shot, so it blends out of and back into the dribble without a snap.
    const settle = gather * (1 - land);
    let ball: Ball;
    if (u < 0.45) {
      // Scooped up from the floor, where the last dribble left it.
      const cx = mix(42, 30, gather);
      const cy = mix(54.5, 36, gather);
      ball = { kind: 'basket', x: cx, y: mix(cy, 12, lift) - 6 * air, spin: t * 2 };
    } else {
      ball = {
        kind: 'basket',
        x: mix(30, 86, release),
        y: mix(6, 20, release) - 18 * Math.sin(Math.PI * release),
        spin: t * 5,
        opacity: 1 - clamp01((release - 0.7) / 0.3),
      };
    }
    const up = lift * (1 - land);
    return {
      angle: 0,
      bob: -6 * air + 0.4 * (1 - settle) + 1.2 * (1 - clamp01(u / 0.1)) * gather,
      tilt: 0.06 * (1 - settle),
      armsFront: up > 0.3,
      armL: { a: mix(mix(0.2, 0.28, settle), 2.85, up), f: mix(mix(0.25, -1.1, settle), Math.PI + 0.3 - 0.4 * release, up) },
      armR: { a: mix(mix(0.42, 0.28, settle), 2.85, up), f: mix(mix(0.95, -1.1, settle), Math.PI + 0.3 - 0.4 * release, up) },
      legL: mix(0.12, 0.1, settle),
      legR: mix(0.12, 0.1, settle),
      kneeL: 1.6 * air,
      kneeR: 1.6 * air,
      eyes: blink(t, seed),
      mouth: { w: 4.4, curve: 2.4 },
      ball,
    };
  }
  if (idle === 'vbset') {
    // A ball drops into the hands, two straight sets, then a set out to the side.
    const T = 1.1;
    const ct = (t + seed * 4.4) % (4 * T);
    const touch = Math.floor(ct / T);
    const u = (ct % T) / T;
    const push = u < 0.15 ? 1 - u / 0.15 : u > 0.85 ? (u - 0.85) / 0.15 : 0;
    const side = touch === 3 ? (u < 0.2 ? 1 - u / 0.2 : 0) : touch === 2 && u > 0.85 ? (u - 0.85) / 0.15 : 0;
    let ball: Ball;
    if (touch === 0) {
      ball = { kind: 'volley', x: 30, y: -6 + 22 * u * u, spin: t * 2.5, opacity: clamp01(u * 4) };
    } else if (touch === 3) {
      ball = {
        kind: 'volley',
        x: 30 + 46 * u,
        y: 16 - 16 * Math.sin(Math.PI * u) + 10 * u * u,
        spin: t * 4,
        opacity: 1 - clamp01((u - 0.6) / 0.4),
      };
    } else {
      ball = { kind: 'volley', x: 30, y: 16 + 0.9 * push - 13 * 4 * u * (1 - u), spin: t * 2.5 };
    }
    return {
      angle: 0,
      bob: 0.9 * push,
      tilt: 0.12 * side,
      armsFront: true,
      armL: { a: 2.85 + 0.3 * side, f: Math.PI + 0.3 - 0.35 * push + 0.25 * side },
      armR: { a: 2.85 - 0.3 * side, f: Math.PI + 0.3 - 0.35 * push - 0.25 * side },
      legL: 0.1,
      legR: 0.1,
      eyes: blink(t, seed),
      mouth: { w: 3.6, curve: 1.6 },
      ball,
    };
  }
  if (idle === 'vbbump') {
    // Two bumps, then a super-high one that leaves the top of the frame.
    const cyc = (t + seed * 4.8) % 4.8;
    const big = cyc >= 2.4;
    const u = big ? (cyc - 2.4) / 2.4 : (cyc % 1.2) / 1.2;
    const edge = big ? 0.06 : 0.12;
    const hit = u < edge ? 1 - u / edge : u > 1 - edge ? (u - (1 - edge)) / edge : 0;
    // A contact belongs to the bump it launches: the end of the second small bump already hits
    // big, and the big one ends on a small hit, so the switch never snaps.
    const nextBig = !big && cyc >= 1.2;
    const power = u < 0.5 ? (big ? 1 : 0) : nextBig ? 1 : 0;
    return {
      angle: 0,
      bob: (1.5 + 1.2 * power) * hit,
      tilt: 0,
      armL: { a: -0.05 + (0.2 + 0.5 * power) * hit, f: -0.55 + 0.2 * power * hit },
      armR: { a: -0.05 + (0.2 + 0.5 * power) * hit, f: -0.55 + 0.2 * power * hit },
      legL: 0.16,
      legR: 0.16,
      kneeL: 0.5 * power * hit,
      kneeR: 0.5 * power * hit,
      eyes: blink(t, seed),
      mouth: { w: 3.8 + power, curve: 1.8 + 0.8 * power },
      ball: { kind: 'volley', x: 30, y: 38 + 1.5 * hit - (big ? 90 : 30) * 4 * u * (1 - u), spin: t * (big ? 6 : 3) },
    };
  }
  if (idle === 'vbspike') {
    // Ball drops in, jump with a wind-up, left arm whips through and follows the ball down-left.
    const u = ((t + seed * 1.6) % 1.6) / 1.6;
    const air = u > 0.2 && u < 0.7 ? Math.sin((Math.PI * (u - 0.2)) / 0.5) : 0;
    const cock = clamp01((u - 0.12) / 0.22);
    const swing = clamp01((u - 0.4) / 0.12);
    const follow = clamp01((u - 0.5) / 0.14);
    const relax = clamp01((u - 0.75) / 0.2);
    let ball: Ball;
    if (u < 0.22) ball = { kind: 'volley', x: 13, y: -4, spin: 0, opacity: 0 };
    else if (u < 0.49) {
      const k = (u - 0.22) / 0.27;
      ball = { kind: 'volley', x: mix(13, 21.4, k), y: mix(-2, 12.3, k), spin: -t * 3, opacity: clamp01(k * 4) };
    } else {
      const k = clamp01((u - 0.49) / 0.16);
      ball = { kind: 'volley', x: mix(21.4, -10, k), y: mix(12.3, 44, k), spin: -t * 9, opacity: 1 - k };
    }
    return {
      angle: 0,
      bob: -8 * air,
      tilt: -0.05 * air,
      armL: {
        a: mix(mix(mix(mix(0.3, 2.45, cock), 2.2, swing), 0.95, follow), 0.3, relax),
        f: mix(mix(mix(mix(0.3, Math.PI + 1.35, cock), Math.PI + 0.25, swing), 1.25, follow), 0.3, relax),
      },
      armR: { a: mix(0.25, 2.3, air), f: mix(0.3, Math.PI - 0.25, air) },
      legL: 0.07 + 0.1 * air,
      legR: 0.07 + 0.1 * air,
      kneeL: 1.9 * air,
      kneeR: 1.7 * air,
      eyes: blink(t, seed),
      mouth: { w: 4.6, curve: 2.6 },
      ball,
    };
  }
  if (idle === 'knit') {
    return {
      angle: 0,
      bob: 0.2 * s(0.4),
      tilt: 0.05 + 0.03 * s(0.3),
      armL: { a: 0.28, f: -1.25 + 0.12 * s(1.6) },
      armR: { a: 0.28, f: -1.25 + 0.12 * s(1.6, 0.5) },
      legL: 0.07,
      legR: 0.07,
      eyes: blink(t, seed),
      mouth: { w: 3.4, curve: 1.6 },
      knit: true,
    };
  }
  if (idle === 'flex') {
    const p = (s(0.9) + 1) / 2;
    return {
      angle: 0,
      bob: -0.9 * p,
      tilt: 0.06 * s(0.45),
      armL: { a: 1.5 + 0.1 * p, f: Math.PI - 0.35 + 0.45 * p },
      armR: { a: 1.5 + 0.1 * p, f: Math.PI - 0.35 + 0.45 * p },
      legL: 0.2,
      legR: 0.2,
      eyes: blink(t, seed),
      mouth: { w: 5.4, curve: 2.8 },
      bicep: p,
    };
  }
  if (idle === 'lounge') {
    const kick = (s(0.5) + 1) / 2;
    return {
      angle: -1.3,
      lie: true,
      bob: 0.25 * s(0.35),
      tilt: -0.3 + 0.04 * s(0.35),
      armL: { a: 1.13, f: Math.PI + 0.36 },
      armR: { a: 0.32 + 0.04 * s(0.35), f: 0.4 },
      legL: 0.04,
      legR: 0.12 + 0.32 * kick,
      eyes: blink(t, seed),
      mouth: { w: 4, curve: 1.8 },
    };
  }
  // Postcard poses: held for the photo, just breathing.
  if (idle === 'p-peace') {
    // A peace sign up beside the face (drawn in front, so it isn't lost behind the head), the other
    // hand on the hip, head tipped toward it.
    const br = s(0.3);
    return {
      angle: 0,
      bob: 0.25 * br,
      tilt: 0.1 + 0.02 * br,
      armsFront: true,
      armL: { a: 0.75, f: -0.9 },
      armR: { a: 2.3, f: 2.75 },
      legL: 0.12,
      legR: 0.12,
      eyes: blink(t, seed),
      mouth: { w: 5.2, curve: 3 },
      peace: true,
    };
  }
  if (idle === 'p-salute') {
    // Standing tall, the elbow up and out and the hand at the brow, the other arm straight down.
    return {
      angle: 0,
      bob: 0.15 * s(0.3),
      tilt: -0.02,
      armsFront: true,
      armL: { a: 0.08, f: 0.04 },
      armR: { a: 2.45, f: 3.53 },
      legL: 0.05,
      legR: 0.05,
      eyes: blink(t, seed),
      mouth: { w: 3.6, curve: 1.3 },
    };
  }
  if (idle === 'unmask') {
    // The left hand at the jaw, holding the mask over the face; a beat; then it pulls the mask away
    // and down to the side, the head lifting a little as it comes off. It settles in the iron mask
    // power move's first pose, so that can follow on without a jump.
    const on = unmaskOn(t);
    const lift = Math.sin(Math.PI * (1 - on)) * (t < UNMASK_PULL ? 1 : 0);
    return {
      angle: 0,
      bob: 0.15 * s(0.3),
      tilt: -0.05 * lift,
      armsFront: true,
      armL: { a: mix(0.3, 1.9, on), f: mix(0.6, 3.78, on) },
      armR: { a: 0.35, f: 0.4 },
      legL: 0.22,
      legR: 0.22,
      eyes: blink(t, seed),
      mouth: { w: 3.4, curve: 0.8 },
    };
  }
  if (idle === 'p-crossed') {
    // Arms folded across the chest: elbows out, forearms level (the left a little higher), hands
    // tucked away under the arms; feet apart, a smirk.
    return {
      angle: 0,
      bob: 0.2 * s(0.3),
      tilt: -0.06,
      armsFront: true,
      tuckHands: true,
      armL: { a: 0.35, f: -1.62 },
      armR: { a: 0.35, f: -1.5 },
      legL: 0.18,
      legR: 0.18,
      eyes: blink(t, seed),
      mouth: { w: 3.4, curve: 0.9 },
    };
  }
  if (idle === 'p-hips') {
    // Hands on hips, chest out (the hero stance, without the cape).
    return {
      angle: 0,
      bob: 0.25 * s(0.3),
      tilt: 0.04,
      armL: { a: 0.75, f: -0.9 },
      armR: { a: 0.75, f: -0.9 },
      legL: 0.22,
      legR: 0.22,
      eyes: blink(t, seed),
      mouth: { w: 4.8, curve: 2.4 },
    };
  }
  // smile
  const g = grin(t, seed);
  return {
    angle: 0,
    bob: 0.5 * s(0.6),
    tilt: 0.09 * s(0.3),
    armL: { a: 0.2 + 0.05 * s(0.6), f: 0.2 + 0.05 * s(0.6) },
    armR: { a: 0.2 + 0.05 * s(0.6, 0.5), f: 0.2 + 0.05 * s(0.6, 0.5) },
    legL: 0.07,
    legR: 0.07,
    eyes: blink(t, seed),
    mouth: { w: 4.6 + 0.8 * g, curve: 2.4, open: g },
  };
}

// ---------- Power moves ----------

/** Where a power move is in its loop, 0 → 1, counted from its start at t = 0. */
function powerPhase(m: PowerMotion, t: number): number {
  'worklet';
  const per = POWER_SECONDS[m];
  return (((t % per) + per) % per) / per;
}

/** The leg angle, knee fold and drop of a crouch `c` deep (0 standing, 1 low): feet stay on the ground. */
function crouch(c: number): { leg: number; knee: number; drop: number } {
  'worklet';
  const leg = mix(0.08, 0.8, c);
  const knee = 1.6 * c;
  return { leg, knee, drop: (LEG / 2) * (2 * Math.cos(0.08) - Math.cos(leg) - Math.cos(leg - knee)) };
}

/** How low the panther crouches and how high it is, through its loop: [crouch, height]. */
function pantherArc(u: number): [number, number] {
  'worklet';
  const leap = clamp01((u - 0.2) / 0.26);
  const back = clamp01((u - 0.62) / 0.18);
  if (u < 0.2) return [sm01(u / 0.16), 0];
  if (u < 0.46) return [1 - 0.55 * Math.sin(Math.PI * leap), 8 * Math.sin(Math.PI * leap)];
  if (u < 0.62) return [1, 0];
  if (u < 0.8) return [1 - 0.4 * Math.sin(Math.PI * back), 4 * Math.sin(Math.PI * back)];
  return [1 - sm01((u - 0.8) / 0.15), 0];
}

/** How much of the way to the edge the captain's shield and the cards fly (their bursts stay in view). */
const POWER_REACH = 0.8;

/** How far right the panther pounces. */
const PANTHER_LEAP = 20;

/** The panther's sideways shift through its loop. */
function pantherShift(u: number): number {
  'worklet';
  if (u < 0.2) return 0;
  if (u < 0.46) return PANTHER_LEAP * sm01((u - 0.2) / 0.26);
  if (u < 0.62) return PANTHER_LEAP;
  return PANTHER_LEAP * (1 - sm01((u - 0.62) / 0.18));
}

/** The power moves with a pose of their own (the rest play a hero idle's, see POWER_BASE). */
function powerPose(m: PowerMotion, t: number, seed: number): Pose {
  'worklet';
  const u = powerPhase(m, t);
  const win = (a: number, b: number) => clamp01((u - a) / (b - a));
  const eyes = blink(t, seed);
  if (m === 'pw-armour') {
    // Arm out to the right, palm open: the repulsor charges, fires a beam with a kick, cools.
    const raise = sm01(win(0, 0.14)) * (1 - sm01(win(0.84, 0.98)));
    const kick = u >= 0.4 && u < 0.52 ? Math.sin(Math.PI * win(0.4, 0.52)) : 0;
    return {
      angle: 0,
      bob: 0.5 * kick,
      tilt: -0.06 * kick,
      armL: { a: mix(0.3, 0.55, raise), f: mix(0.4, 0.2, raise) },
      armR: { a: mix(0.35, 1.55 - 0.06 * kick, raise), f: mix(0.4, 1.6 + 0.1 * kick, raise) },
      legL: 0.2,
      legR: 0.26,
      eyes,
      mouth: { w: 3.8, curve: u > 0.36 && u < 0.7 ? 0.6 : 1.8 },
    };
  }
  if (m === 'pw-thunder') {
    // Hammer to the sky, lightning strikes it, swing it round to point right and loose the
    // lightning, lower it.
    const up = sm01(win(0, 0.16));
    const aim = sm01(win(0.48, 0.56));
    const down = sm01(win(0.84, 0.98));
    const strike = u >= 0.2 && u < 0.46 && Math.floor(t * 18) % 3 !== 0;
    const fire = u >= 0.56 && u < 0.8;
    const kick = u >= 0.56 && u < 0.66 ? Math.sin(Math.PI * win(0.56, 0.66)) : 0;
    const k = (rest: number, high: number, aimed: number) => mix(mix(mix(rest, high, up), aimed, aim), rest, down);
    return {
      // In front, so the raised hammer shows over the hair.
      angle: 0,
      bob: strike ? 0.4 : 0.5 * kick,
      tilt: -0.05 * up * (1 - aim) - 0.05 * kick,
      armsFront: true,
      armL: { a: k(0.35, 0.8, 0.6), f: k(0.4, 1, 0.7) },
      armR: { a: k(0.35, 2.3, 1.55), f: k(0.4, 2.75, 1.6 + 0.3 * kick) },
      legL: 0.24,
      legR: 0.24,
      eyes: strike ? 0.6 : eyes,
      mouth: { w: 4.4, curve: 2.4, open: fire ? 1 : 0 },
    };
  }
  if (m === 'pw-ironmask') {
    // The iron mask stays in the left hand; the right comes up, gathers green sorcery and looses it
    // in a stream to the right, then lowers.
    const raise = sm01(win(0, 0.16)) * (1 - sm01(win(0.84, 0.98)));
    const kick = u >= 0.42 && u < 0.54 ? Math.sin(Math.PI * win(0.42, 0.54)) : 0;
    return {
      angle: 0,
      bob: 0.4 * kick,
      tilt: -0.05 * kick + 0.03 * raise,
      armL: { a: 0.3, f: 0.6 },
      armR: { a: mix(0.35, 1.45 - 0.1 * kick, raise), f: mix(0.4, 1.75 + 0.3 * kick, raise) },
      legL: 0.22,
      legR: 0.22,
      eyes,
      mouth: { w: 3.4, curve: 0.8 },
    };
  }
  if (m === 'pw-panther') {
    // Crouch while the suit charges, pounce to the right, slam down in a burst of kinetic energy,
    // hop back.
    const [c, h] = pantherArc(u);
    const air = u >= 0.2 && u < 0.46 ? Math.sin((Math.PI * (u - 0.2)) / 0.26) : 0;
    const hop = u >= 0.62 && u < 0.8 ? Math.sin((Math.PI * (u - 0.62)) / 0.18) : 0;
    const slam = u >= 0.44 && u < 0.62 ? Math.sin((Math.PI * (u - 0.44)) / 0.18) : 0;
    const cr = crouch(c);
    const arm = (rest: number, low: number, up: number, down: number) => mix(mix(mix(rest, low, c), up, air), down, slam);
    return {
      angle: 0.55 * air - 0.2 * hop,
      bob: cr.drop - h,
      tilt: 0.05 * c,
      shadow: 1 - 0.05 * h,
      shiftX: pantherShift(u),
      armL: { a: arm(0.3, 0.75, 2.5, 0.4), f: arm(0.35, 1.9, 2.5, 0.25) },
      armR: { a: arm(0.3, 0.75, 2.5, 0.4), f: arm(0.35, 1.9, 2.3, 0.25) },
      legL: cr.leg,
      legR: cr.leg,
      kneeL: cr.knee,
      kneeR: -cr.knee,
      eyes: c > 0.5 ? 0.7 : eyes,
      mouth: { w: 3.4, curve: c > 0.5 ? 0.4 : 1.6 },
    };
  }
  if (m === 'pw-wings') {
    // Crouch, spread the wings and launch on a few beats, swoop out right and over to the left,
    // glide down, land and fold them.
    const c = u < 0.12 ? Math.sin((Math.PI * u) / 0.12) : u >= 0.86 && u < 0.98 ? 0.8 * Math.sin((Math.PI * (u - 0.86)) / 0.12) : 0;
    const k = win(0.26, 0.74);
    const swoop = u >= 0.26 && u < 0.74;
    const h = u < 0.26 ? 5 * sm01(win(0.1, 0.26)) : swoop ? 5 + Math.sin(TAU * 2 * k) : 5 * (1 - sm01(win(0.74, 0.88)));
    // Spread up and out in a V (4 ≈ 30° above level), beating hard on take-off and landing.
    const flap = (0.2 + 0.5 * (1 - Math.sin(Math.PI * k))) * Math.sin(TAU * 9 * u);
    const open =
      u < 0.1 ? 2.6 * sm01(u / 0.1) : u < 0.88 ? mix(2.6, 4 + flap, sm01(win(0.1, 0.14))) : (4 + flap) * (1 - sm01(win(0.88, 0.97)));
    const fly = sm01(win(0.08, 0.2)) * (1 - sm01(win(0.8, 0.9)));
    const lean = swoop ? 0.3 * Math.cos(TAU * k) * sm01(k / 0.12) * (1 - sm01((k - 0.88) / 0.12)) : 0;
    const cr = crouch(0.6 * c);
    return {
      angle: lean,
      bob: cr.drop - h,
      tilt: 0.03 * Math.sin(TAU * 2 * u),
      shadow: 1 - 0.08 * h,
      shiftX: swoop ? 14 * Math.sin(TAU * k) : 0,
      open,
      armL: { a: mix(0.3, 1.0, fly), f: mix(0.35, 1.2, fly) },
      armR: { a: mix(0.3, 1.0, fly), f: mix(0.35, 1.2, fly) },
      legL: mix(cr.leg, 0.04, fly),
      legR: mix(cr.leg, 0.1, fly),
      kneeL: cr.knee,
      kneeR: mix(-cr.knee, 0.3, fly),
      eyes,
      mouth: { w: 4.6, curve: 2.4 },
    };
  }
  if (m === 'pw-horns') {
    // A hand up, green magic gathering in it: two illusions of them slide out either side,
    // flicker, and burst into sparkles.
    const raise = sm01(win(0, 0.16)) * (1 - sm01(win(0.86, 0.98)));
    const sway = Math.sin(TAU * u);
    return {
      angle: 0.02 * sway,
      pivot: { x: 30, y: 57 },
      bob: 0.3 * sway,
      tilt: 0.05 * raise,
      armL: { a: mix(0.3, 0.9, raise), f: mix(0.35, 1.3, raise) },
      armR: { a: mix(0.35, 2.15, raise), f: mix(0.4, 2.6, raise) },
      legL: 0.18,
      legR: 0.18,
      eyes,
      mouth: { w: 3.6, curve: 1.2 },
    };
  }
  if (m === 'pw-magnet') {
    // Floating, arms spread, cape stirring: field lines arc between the hands and metal bits circle.
    const sw = Math.sin(TAU * u);
    const sw2 = Math.sin(TAU * 2 * u);
    return {
      angle: 0,
      bob: -3 + 0.8 * sw,
      tilt: 0.03 * sw2,
      shadow: 0.7 - 0.05 * sw,
      armL: { a: 1.7 + 0.08 * sw2, f: 2 + 0.08 * sw2 },
      armR: { a: 1.7 - 0.08 * sw2, f: 2 - 0.08 * sw2 },
      legL: 0.06,
      legR: 0.1,
      kneeR: 0.2,
      eyes,
      mouth: { w: 3.6, curve: 1 },
      cape: u * 4.8,
    };
  }
  if (m === 'pw-weather') {
    // Rising off the ground, arms up: storm clouds gather, wind whips round, lightning strikes
    // either side, the cape billows.
    const sw = Math.sin(TAU * u);
    const sw2 = Math.sin(TAU * 2 * u);
    return {
      angle: 0,
      bob: -4 + 0.8 * sw,
      tilt: -0.04 + 0.02 * sw2,
      shadow: 0.65 - 0.05 * sw,
      open: 0.85 + 0.35 * Math.sin(TAU * 4 * u),
      armL: { a: 2.05 + 0.08 * sw2, f: 2.45 + 0.1 * sw2 },
      armR: { a: 2.05 - 0.08 * sw2, f: 2.45 - 0.1 * sw2 },
      legL: 0.06,
      legR: 0.1,
      kneeR: 0.25,
      eyes,
      mouth: { w: 3.8, curve: 1.4, open: 0.4 },
    };
  }
  if (m === 'pw-web') {
    // Point right and flick a web shot that splats out by the edge; then aim up, shoot a line to a
    // point high above, swing back and forth on it, land and let go. The left hand keeps the mask.
    const aim = sm01(win(0, 0.08));
    const up = sm01(win(0.2, 0.3));
    const down = sm01(win(0.9, 1));
    const flick = u > 0.1 && u < 0.16 ? Math.sin(Math.PI * win(0.1, 0.16)) : 0;
    const flick2 = u > 0.3 && u < 0.35 ? Math.sin(Math.PI * win(0.3, 0.35)) : 0;
    // The swing, as the web swing idle's: the arc grows and dies away so it starts and lands at rest.
    const k = win(0.36, 0.9);
    const lift = sm01(k / 0.12) * (1 - sm01((k - 0.88) / 0.12));
    const sw = Math.sin(TAU * 1.5 * k) * Math.sin(Math.PI * k);
    return {
      // The arm goes up and out, so the hand clears even big hair, under an anchor above it.
      angle: 0.32 * sw,
      pivot: WEB_ANCHOR,
      bob: -6 * lift,
      tilt: -0.15 * sw - 0.04 * flick,
      shadow: 1 - 0.5 * lift,
      armL: { a: mix(0.3, 1.2 + 0.2 * sw, lift), f: mix(0.6, 1.6, lift) },
      armR: {
        a: mix(mix(mix(0.35, 1.45, aim), 2.4, up), 0.35, down),
        f: mix(mix(mix(0.4, 1.78 - 0.4 * flick, aim), 2.5 - 0.35 * flick2, up), 0.4, down),
      },
      legL: mix(0.12, 0.25, lift),
      legR: mix(0.12, 0.1, lift),
      kneeL: 1.2 * lift,
      kneeR: 0.6 * lift,
      eyes,
      mouth: { w: 4.8, curve: 2.6, open: lift },
    };
  }
  if (m === 'pw-four') {
    // Wind up and punch: the right arm stretches out like rubber to over three times its length,
    // the fist squashes flat on the hit and the arm wobbles, then it snaps back with a bounce.
    const wind = sm01(win(0, 0.14));
    const out = sm01(win(0.13, 0.19));
    const back = sm01(win(0.8, 0.96));
    // Out fast with a little overshoot (an ease-out-back), and back faster (an ease-in).
    // Starts once the arm is straight, so it never stretches bent.
    const x = win(0.19, 0.29) - 1;
    const ext = u < 0.19 ? 0 : 1 + 2.70158 * x * x * x + 1.70158 * x * x;
    const snap = win(0.5, 0.58);
    // After snapping back the arm squishes short and bounces to its own length.
    const r = win(0.58, 0.8);
    const recoil = u >= 0.58 && u < 0.8 ? 0.18 * Math.sin(TAU * 1.5 * r) * (1 - r) : 0;
    const k = 1 + 2.7 * ext * (1 - snap * snap) - recoil;
    // A trailing bend on the way out, a wobble after the hit, a drag on the way back.
    const q = win(0.28, 0.5);
    const bow =
      u < 0.28
        ? 0.9 * Math.sin(Math.PI * win(0.19, 0.28))
        : u < 0.5
          ? 1.5 * Math.sin(TAU * 2.5 * q) * (1 - q)
          : -1.4 * Math.sin(Math.PI * snap);
    const squash = u >= 0.26 && u < 0.42 ? Math.sin(Math.PI * win(0.26, 0.42)) : 0;
    const guard = wind * (1 - back);
    const jolt = u >= 0.56 && u < 0.7 ? Math.sin(Math.PI * win(0.56, 0.7)) : 0;
    return {
      angle: 0,
      bob: 0.5 * jolt,
      tilt: 0.07 * wind * (1 - out) - 0.05 * out * (1 - back) + 0.05 * jolt,
      armL: { a: mix(0.3, 0.55, guard), f: mix(0.4, 2.3, guard) },
      armR: { a: mix(mix(mix(0.35, 0.8, wind), 1.5, out), 0.35, back), f: mix(mix(mix(0.4, -0.5, wind), 1.5, out), 0.4, back) },
      // Only while it's off its own length: bent at the elbow it's drawn as usual.
      stretchR: Math.abs(k - 1) > 0.004 || squash > 0 ? { k, bow: k > 1.05 ? bow : 0, squash } : undefined,
      legL: mix(0.12, 0.26, guard),
      legR: mix(0.12, 0.22, guard),
      eyes: squash > 0.3 ? 0.7 : eyes,
      mouth: { w: 4.2, curve: 2.2, open: ext > 0.5 && snap < 1 ? 1 : 0 },
    };
  }
  return pose('smile', t, seed);
}

/** How high the magnet's field lines bow between the hands (scene y of their control points). */
export const FIELD_BOWS = [-8, -15, -22, 76];

/** A jagged bolt from (x0, y0) to (x1, y1) in `n` steps, kicked up to `amp` either side. */
function jagged(x0: number, y0: number, x1: number, y1: number, n: number, amp: number, sd: number): string {
  'worklet';
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = -(y1 - y0) / len;
  const ny = (x1 - x0) / len;
  let d = 'M' + f(x0) + ' ' + f(y0);
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const o = (hash01(sd * 13.7 + i) - 0.5) * 2 * amp * Math.sqrt(Math.sin(Math.PI * k));
    d += 'L' + f(mix(x0, x1, k) + nx * o) + ' ' + f(mix(y0, y1, k) + ny * o);
  }
  return d + 'L' + f(x1) + ' ' + f(y1);
}

/**
 * The effects of a power move for this moment, as frame keys (all named pw…), from the posed
 * figure: `B` maps body coordinates to the scene.
 */
function powerFrame(F: Frame, m: PowerMotion, u: number, t: number, B: (x: number, y: number) => Pt) {
  'worklet';
  const win = (a: number, b: number) => clamp01((u - a) / (b - a));
  const hx = F.handRX as number;
  const hy = F.handRY as number;
  const ra = ((F.handRDeg as number) * Math.PI) / 180;
  const dx = Math.cos(ra);
  const dy = Math.sin(ra);
  F.pwT = t;
  F.pwU = u;
  const chest = B(30, 38);
  F.pwCX = chest.x;
  F.pwCY = chest.y;
  if (m === 'pw-armour' || m === 'pw-ironmask') {
    // A palm blast: charge, then a beam out along the forearm (armour: rings travel down it;
    // ironmask: two strands of sorcery braid along it).
    const armour = m === 'pw-armour';
    const c0 = armour ? 0.14 : 0.16;
    const fire = armour ? 0.4 : 0.42;
    const mx = hx + dx * 2.2;
    const my = hy + dy * 2.2;
    F.pwX = mx;
    F.pwY = my;
    F.pwDeg = F.handRDeg as number;
    F.pwCharge = u < c0 ? 0 : u < fire ? sm01((u - c0) / (fire - c0)) : u < fire + 0.26 ? 1 : 1 - clamp01((u - fire - 0.26) / 0.12);
    const reach = sm01((u - fire) / 0.05);
    const beam = u >= fire && u < fire + 0.3 ? (u < fire + 0.2 ? 1 : 1 - (u - fire - 0.2) / 0.1) : 0;
    F.pwBeam = beam;
    F.pwFlash = u >= fire && u < fire + 0.1 ? 1 - (u - fire) / 0.1 : 0;
    const L = 64 * reach;
    F.pwEndX = mx + dx * L;
    F.pwEndY = my + dy * L;
    if (armour) {
      for (let i = 0; i < 3; i++) {
        const k = (u - fire - 0.05 * i) / 0.22;
        const on = k > 0 && k < 1 && beam > 0;
        const along = 4 + 40 * Math.pow(Math.max(0, k), 0.8);
        F['pwRingX' + i] = mx + dx * along;
        F['pwRingY' + i] = my + dy * along;
        F['pwRingR' + i] = 3 + 2.6 * Math.max(0, k);
        F['pwRingO' + i] = on ? 1 - k : 0;
      }
    } else if (beam > 0) {
      for (let s = 0; s < 2; s++) {
        let d = '';
        for (let j = 0; j <= 20; j++) {
          const q = j / 20;
          const w = 1.9 * Math.min(1, q * 5) * Math.sin(TAU * q * 3.4 - t * 16 + s * Math.PI);
          d += (j ? 'L' : 'M') + f(mx + dx * L * q - dy * w) + ' ' + f(my + dy * L * q + dx * w);
        }
        F['pwStrand' + s] = d;
      }
    }
  } else if (m === 'pw-captain') {
    // The shield's trail as it flies, a ring off the far edge, and the catch.
    const k = clamp01((u - 0.34) / 0.46);
    const at = (q: number): Pt => ({
      x: mix(47, 47 + 37 * POWER_REACH, Math.sin(Math.PI * q)),
      y: 34 - 9 * Math.sin(Math.PI * q) - 4 * Math.sin(TAU * q),
    });
    if (u > 0.35 && u < 0.8) {
      let d = '';
      for (let j = 0; j <= 8; j++) {
        const p = at(Math.max(0, k - (0.2 * j) / 8));
        d += (j ? 'L' : 'M') + f(p.x) + ' ' + f(p.y);
      }
      F.pwTrail = d;
    }
    F.pwTing = k > 0.47 && k < 0.8 ? (k - 0.47) / 0.33 : -1;
    F.pwTingX = 47 + 37 * POWER_REACH + 2.5;
    F.pwTingY = 25;
    F.pwCatch = u >= 0.8 && u < 0.92 ? (u - 0.8) / 0.12 : -1;
  } else if (m === 'pw-thunder') {
    // The hammer head, lightning striking it from the sky, crackling round it, then loosed from it.
    const head = { x: hx + dx * 7.6, y: hy + dy * 7.6 };
    F.pwX = head.x;
    F.pwY = head.y;
    const flash = Math.floor(t * 18);
    const strike = u >= 0.2 && u < 0.46 && flash % 3 !== 0;
    F.pwStrike = strike ? 1 : 0;
    if (strike) {
      const top = { x: head.x + dx * 2.6, y: head.y + dy * 2.6 };
      F.pwBolt =
        jagged(top.x + 7, -3, top.x, top.y, 7, 3.4, flash) +
        jagged(mix(top.x + 7, top.x, 0.45), mix(-3, top.y, 0.45), top.x + 13, mix(-3, top.y, 0.75), 4, 2, flash + 50);
    }
    const glow = u < 0.2 ? 0 : u < 0.8 ? (strike ? 1 : 0.75) : 1 - clamp01((u - 0.8) / 0.06);
    F.pwGlow = glow;
    let crackle = '';
    if (glow > 0) {
      for (let i = 0; i < 3; i++) {
        const a = TAU * hash01(flash * 3 + i);
        const r0 = 3;
        const r1 = 6 + 2 * hash01(flash * 5 + i);
        crackle += jagged(
          head.x + Math.cos(a) * r0,
          head.y + Math.sin(a) * r0,
          head.x + Math.cos(a) * r1,
          head.y + Math.sin(a) * r1,
          3,
          1.2,
          flash * 7 + i
        );
      }
    }
    F.pwCrackle = crackle || 'M0 0';
    const fire = u >= 0.56 && u < 0.8;
    F.pwBlastO = fire ? (u < 0.74 ? 1 : 1 - (u - 0.74) / 0.06) : 0;
    if (fire) {
      const reach = sm01((u - 0.56) / 0.04);
      const sx = head.x + dx * 3;
      const sy = head.y + dy * 3;
      const L = 60 * reach;
      F.pwBlast =
        jagged(sx, sy, sx + dx * L, sy + dy * L, 9, 3.2, flash) +
        jagged(sx, sy, sx + dx * L * 0.8, sy + dy * L * 0.8, 6, 3.6, flash + 99);
      F.pwBlastX = sx;
      F.pwBlastY = sy;
    }
  } else if (m === 'pw-cards') {
    // The flying card trails sparks; its burst goes off big.
    const fly = clamp01((u - 0.52) / 0.28);
    if (u > 0.53 && u < 0.8) {
      let d = '';
      for (let j = 0; j <= 6; j++) {
        const q = Math.max(0, fly - (0.3 * j) / 6);
        d += (j ? 'L' : 'M') + f(mix(46.8, 46.8 + 37.2 * POWER_REACH, q)) + ' ' + f(mix(35, 30, q));
      }
      F.pwTrail = d;
    }
    F.pwCharge = u >= 0.3 && u < 0.52 ? sm01((u - 0.3) / 0.12) : 0;
    F.pwBoom = u >= 0.8 && u < 0.98 ? (u - 0.8) / 0.18 : -1;
    F.burstX = 46.8 + 37.2 * POWER_REACH;
    F.pwBoomX = F.burstX;
  } else if (m === 'pw-visor') {
    // Nothing extra in the frame: the beam is the eye beam's, drawn wider and pulsing.
    F.pwPulse = 0.85 + 0.15 * Math.sin(t * 40);
  } else if (m === 'pw-panther') {
    // The suit's charge, the trace of the pounce, and the burst where it lands.
    F.pwGlow = u < 0.2 ? sm01(u / 0.18) : u < 0.5 ? 1 : 1 - sm01((u - 0.5) / 0.22);
    const leap = clamp01((u - 0.2) / 0.26);
    if (u > 0.21 && u < 0.58) {
      const tail = mix(Math.max(0, leap - 0.45), leap, clamp01((u - 0.46) / 0.12));
      let d = '';
      for (let j = 0; j <= 10; j++) {
        const q = mix(leap, tail, j / 10);
        const uq = 0.2 + 0.26 * q;
        const [c, h] = pantherArc(uq);
        d += (j ? 'L' : 'M') + f(30 + pantherShift(uq)) + ' ' + f(36 + crouch(c).drop - h);
      }
      F.pwTrail = d;
    }
    // Two afterimages following along the pounce.
    const at = (uq: number): Pt => {
      const [c, h] = pantherArc(uq);
      return { x: 30 + pantherShift(uq), y: 38 + crouch(c).drop - h };
    };
    const now = at(u);
    const show = u >= 0.2 && u < 0.52 ? Math.min(1, (u - 0.2) / 0.04) * (1 - clamp01((u - 0.46) / 0.06)) : 0;
    for (let i = 0; i < 2; i++) {
      const was = at(Math.max(0.2, u - 0.035 * (i + 1)));
      F['pwGhX' + i] = was.x - now.x;
      F['pwGhY' + i] = was.y - now.y;
      F['pwGhO' + i] = show * (i === 0 ? 0.7 : 0.4);
    }
    F.pwBoom = u >= 0.46 && u < 0.7 ? (u - 0.46) / 0.24 : -1;
    F.pwBoomX = 30 + PANTHER_LEAP;
  } else if (m === 'pw-wings') {
    // Speed lines behind the swoop; dust where they take off and land.
    const k = clamp01((u - 0.26) / 0.48);
    const env = u >= 0.26 && u < 0.74 ? sm01(k / 0.1) * (1 - sm01((k - 0.9) / 0.1)) : 0;
    F.pwVel = Math.cos(TAU * k) * env;
    F.pwDust = u >= 0.08 && u < 0.32 ? (u - 0.08) / 0.24 : u >= 0.86 && u < 1 ? (u - 0.86) / 0.14 : -1;
  } else if (m === 'pw-horns') {
    // The magic in the raised hand, the two illusions and where they burst.
    F.pwX = hx + dx * 1.6;
    F.pwY = hy + dy * 1.6;
    F.pwMagic = sm01(win(0.06, 0.2)) * (1 - sm01(win(0.84, 0.96)));
    // They slide out, hold, and burst where they stand.
    const split = sm01(win(0.22, 0.36)) * (1 - sm01(win(0.72, 0.8)));
    const dxg = 21 * sm01(win(0.22, 0.36));
    F.pwDx = dxg;
    const flick = Math.floor(t * 12);
    F.pwGhX0 = -dxg;
    F.pwGhY0 = 0;
    F.pwGhO0 = split * (hash01(flick) > 0.25 ? 1 : 0.45);
    F.pwGhX1 = dxg;
    F.pwGhY1 = 0;
    F.pwGhO1 = split * (hash01(flick + 31) > 0.25 ? 1 : 0.45);
    F.pwPoof = u >= 0.72 && u < 0.9 ? (u - 0.72) / 0.18 : -1;
    F.pwSplitIn = u >= 0.22 && u < 0.38 ? (u - 0.22) / 0.16 : -1;
  } else if (m === 'pw-magnet') {
    // Field lines bowed from one hand to the other, over the head and under the feet.
    const lx = F.handLX as number;
    const ly = F.handLY as number;
    let d = '';
    for (let i = 0; i < FIELD_BOWS.length; i++) {
      d += 'M' + f(lx) + ' ' + f(ly) + 'Q' + f((lx + hx) / 2) + ' ' + f(FIELD_BOWS[i]!) + ' ' + f(hx) + ' ' + f(hy);
    }
    F.pwField = d;
  } else if (m === 'pw-weather') {
    // Wind streaks whirling round the body: those behind it and those in front.
    let back = '';
    let front = '';
    for (let i = 0; i < 4; i++) {
      const a0 = TAU * 2 * u + (i * TAU) / 4;
      const rx = 18 + 2 * (i % 2);
      const ry = 5 + (i % 2);
      let d = '';
      for (let j = 0; j <= 6; j++) {
        const a = a0 + (0.9 * j) / 6;
        d += (j ? 'L' : 'M') + f(chest.x + rx * Math.cos(a)) + ' ' + f(chest.y + 7 + ry * Math.sin(a) - 9 * (i % 2));
      }
      if (Math.sin(a0 + 0.45) > 0) front += d;
      else back += d;
    }
    F.pwWindB = back || 'M0 0';
    F.pwWindF = front || 'M0 0';
    // Lightning out of the clouds on the left, then the right, with crackles up from the hands.
    const flash = Math.floor(t * 16);
    const left = u >= 0.12 && u < 0.28;
    const right = u >= 0.6 && u < 0.76;
    const on = (left || right) && flash % 3 !== 0;
    F.pwBoltO = on ? 1 : 0;
    F.pwStorm = left || right ? 1 : 0;
    const gx = left ? -6 : 66;
    F.pwBoltX = gx;
    if (on) {
      F.pwBolt = jagged(left ? 2 : 58, 7, gx, 58.5, 8, 3.6, flash) + jagged(left ? 2 : 58, 7, left ? -2 : 62, 4, 3, 1.6, flash + 9);
      const hl = { x: F.handLX as number, y: F.handLY as number };
      F.pwArc = jagged(hx, hy - 1.5, hx + 3, 8, 4, 1.6, flash + 3) + jagged(hl.x, hl.y - 1.5, hl.x - 3, 8, 4, 1.6, flash + 5);
    }
  } else if (m === 'pw-web') {
    // The web shot: a ball of web flying from the wrist on a strand, splatting out by the edge.
    const fx = hx + dx * 2;
    const fy = hy + dy * 2;
    const fly = win(0.1, 0.24);
    const ease = 1 - (1 - fly) * (1 - fly);
    const bx = mix(fx, WEB_SPLAT.x, ease);
    const by = mix(fy, WEB_SPLAT.y, ease) - 3 * Math.sin(Math.PI * fly);
    F.pwShotO = u >= 0.1 && u < 0.24 ? 1 : 0;
    F.pwShotX = bx;
    F.pwShotY = by;
    // The strand trails the ball, its far end catching up until it lets go.
    const tail = mix(fx, bx, clamp01((fly - 0.45) / 0.55));
    F.pwStrand = 'M' + f(tail) + ' ' + f(mix(fy, by, clamp01((fly - 0.45) / 0.55))) + 'L' + f(bx) + ' ' + f(by);
    F.pwSplat = u >= 0.24 && u < 0.56 ? win(0.24, 0.56) : -1;
    F.pwSplatX = WEB_SPLAT.x;
    F.pwSplatY = WEB_SPLAT.y;
    // A puff at the wrist each time it fires.
    F.pwThwip = u >= 0.1 && u < 0.17 ? win(0.1, 0.17) : u >= 0.3 && u < 0.37 ? win(0.3, 0.37) : -1;
    F.pwX = fx;
    F.pwY = fy;
    // The swing line: shot from the wrist up to its anchor, held through the swing, let go.
    const reach = sm01(win(0.3, 0.35));
    F.pwLineO = u >= 0.3 && u < 0.93 ? 1 - clamp01((u - 0.88) / 0.05) : 0;
    F.pwLine = 'M' + f(fx) + ' ' + f(fy) + 'L' + f(mix(fx, WEB_ANCHOR.x, reach)) + ' ' + f(mix(fy, WEB_ANCHOR.y, reach));
  } else if (m === 'pw-four') {
    // Speed lines along the stretching arm (behind the fist going out, ahead of it coming back),
    // and a burst where the punch lands.
    F.pwX = hx;
    F.pwY = hy;
    F.pwDeg = F.handRDeg as number;
    F.pwSpeed =
      u >= 0.19 && u < 0.31 ? Math.sin(Math.PI * win(0.19, 0.31)) : u >= 0.5 && u < 0.62 ? -Math.sin(Math.PI * win(0.5, 0.62)) : 0;
    F.pwHit = u >= 0.26 && u < 0.46 ? win(0.26, 0.46) : -1;
  }
}

// ---------- Shapes as point commands, drawn through a point transform ----------
// ['M', x, y] ['L', x, y] ['Q', x1, y1, x, y] ['C', x1, y1, x2, y2, x, y]
// ['A', rx, ry, x, y] (half an ellipse over the top, from the current point across its width)
// ['O', cx, cy, r] (a circle) ['Z']
type Cmd = (string | number)[];

function shapePath(cmds: Cmd[], T: (x: number, y: number) => Pt): string {
  'worklet';
  let d = '';
  // The current point before transforming, for arcs.
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < cmds.length; i++) {
    const c = cmds[i]!;
    const k = c[0] as string;
    if (k === 'M' || k === 'L') {
      const p = T(c[1] as number, c[2] as number);
      d += k + f(p.x) + ' ' + f(p.y);
      cx = c[1] as number;
      cy = c[2] as number;
    } else if (k === 'Q') {
      const a = T(c[1] as number, c[2] as number);
      const b = T(c[3] as number, c[4] as number);
      d += 'Q' + f(a.x) + ' ' + f(a.y) + ' ' + f(b.x) + ' ' + f(b.y);
      cx = c[3] as number;
      cy = c[4] as number;
    } else if (k === 'C') {
      const a = T(c[1] as number, c[2] as number);
      const b = T(c[3] as number, c[4] as number);
      const e = T(c[5] as number, c[6] as number);
      d += 'C' + f(a.x) + ' ' + f(a.y) + ' ' + f(b.x) + ' ' + f(b.y) + ' ' + f(e.x) + ' ' + f(e.y);
      cx = c[5] as number;
      cy = c[6] as number;
    } else if (k === 'A') {
      // Half an ellipse as two quarter curves through T, so it stays locked to the head. An SVG arc
      // between the ends of its diameter is ill-conditioned: rounding moved its centre each frame
      // and the hair twitched against the head.
      const rx = c[1] as number;
      const ry = c[2] as number;
      const mx = (cx + (c[3] as number)) / 2;
      const K = 0.5523; // Quarter-circle Bézier handle length.
      const q = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
        const a = T(x1, y1);
        const b = T(x2, y2);
        const e = T(x3, y3);
        return 'C' + f(a.x) + ' ' + f(a.y) + ' ' + f(b.x) + ' ' + f(b.y) + ' ' + f(e.x) + ' ' + f(e.y);
      };
      d += q(mx - rx, cy - K * ry, mx - K * rx, cy - ry, mx, cy - ry);
      d += q(mx + K * rx, cy - ry, mx + rx, cy - K * ry, mx + rx, cy);
      cx = c[3] as number;
      cy = c[4] as number;
    } else if (k === 'O') {
      // Clockwise like the hair caps, so overlapping pieces fill instead of cancelling.
      const p = T(c[1] as number, c[2] as number);
      const r = c[3] as number;
      d +=
        'M' +
        f(p.x - r) +
        ' ' +
        f(p.y) +
        'a' +
        r +
        ' ' +
        r +
        ' 0 1 1 ' +
        f(r * 2) +
        ' 0a' +
        r +
        ' ' +
        r +
        ' 0 1 1 ' +
        f(-r * 2) +
        ' 0';
    } else if (k === 'Z') {
      d += 'Z';
    }
  }
  return d;
}

function hairShape(style: HairStyle): Cmd[] {
  'worklet';
  const x = HEAD.x;
  const y = HEAD.y;
  const r = HEAD.r;
  const w = r + 0.9;
  const capH = r + 2.2;
  const cap: Cmd[] = [
    ['M', x - w, y + 1],
    ['A', w, capH, x + w, y + 1],
  ];
  const fringe: Cmd[] = [['Q', x + r - 2.2, y - 3.4, x + 3, y - 3.8], ['Q', x - 1.5, y - 2.6, x - w, y + 1], ['Z']];
  if (style === 'short') return cap.concat(fringe);
  if (style === 'buzz') {
    return [
      ['M', x - r - 0.4, y - 0.5],
      ['A', r + 0.4, r + 0.9, x + r + 0.4, y - 0.5],
      ['Q', x + 1, y - 6.2, x - r - 0.4, y - 0.5],
      ['Z'],
    ];
  }
  // Swept to one side from a part on the right.
  if (style === 'sidepart')
    return cap.concat([['Q', x + r - 1.4, y - 4.6, x - 1, y - 5.6], ['Q', x - 5.5, y - 4.6, x - w, y + 1], ['Z']]);
  if (style === 'quiff') {
    return cap.concat(fringe, [
      ['O', x - 1.6, y - r - 2.1, 3.3],
      ['O', x + 2, y - r - 2.8, 3.1],
      ['O', x + 4.6, y - r - 1.4, 2.4],
    ]);
  }
  // Shaved sides, a crest down the middle.
  if (style === 'mohawk') {
    return [
      ['O', x, y - r + 0.6, 2.4],
      ['O', x, y - r - 1.8, 2.6],
      ['O', x + 0.4, y - r - 4.3, 2.3],
      ['O', x + 0.8, y - r - 6.4, 1.6],
    ];
  }
  // Short afro: a hairline in front; the round mass is drawn behind the head (hairBackShape).
  if (style === 'afro') return [['M', x - w, y - 1], ['A', w, capH - 0.4, x + w, y - 1], ['Q', x, y - 7.4, x - w, y - 1], ['Z']];
  if (style === 'long') {
    return cap.concat([
      ['L', x + w + 0.4, y + 11],
      ['Q', x + r, y + 12.4, x + r - 1.3, y + 10.6],
      ['L', x + r - 1.1, y + 1.5],
      ['Q', x + r - 2.6, y - 3.4, x + 3, y - 3.8],
      ['Q', x - 1.5, y - 2.6, x - r + 1.1, y + 1.5],
      ['L', x - r + 1.3, y + 10.6],
      ['Q', x - r, y + 12.4, x - w - 0.4, y + 11],
      ['Z'],
    ]);
  }
  if (style === 'bun') return cap.concat(fringe, [['O', x, y - capH - 1.2, 3.5]]);
  if (style === 'curly' || style === 'longcurly') {
    const out: Cmd[] = [['M', x - w, y - 1.5], ['A', w, capH - 0.8, x + w, y - 1.5], ['Q', x, y - 11, x - w, y - 1.5], ['Z']];
    for (let i = 0; i <= 12; i++) {
      const ang = Math.PI + (i / 12) * Math.PI;
      out.push(['O', x + Math.cos(ang) * (r + 0.5), y - 2.2 + Math.sin(ang) * (r + 1.3), 2.3]);
    }
    const fringeY = style === 'curly' ? y - 5.6 : y - 4.6;
    const dxs = [-5.2, -2.6, 0, 2.6, 5.2];
    for (let i = 0; i < dxs.length; i++) out.push(['O', x + dxs[i]!, fringeY + 0.06 * dxs[i]! * dxs[i]!, 2]);
    if (style === 'longcurly') {
      for (let sd = -1; sd <= 1; sd += 2) {
        for (let j = 0; j < 6; j++) out.push(['O', x + sd * (r + 0.4 + (j % 2) * 0.9), y + 1.2 + j * 2.4, 2.2]);
      }
    }
    return out;
  }
  // Short curly curtains: a low, close layer of curls over the top, parted in the middle, the
  // fringe curls sweeping out to each side and stopping level with the eyes.
  if (style === 'curtains') {
    const out: Cmd[] = [['M', x - w, y - 1.5], ['A', w, capH - 1.8, x + w, y - 1.5], ['Q', x, y - 11, x - w, y - 1.5], ['Z']];
    for (let i = 1; i <= 11; i++) {
      const ang = Math.PI + (i / 12) * Math.PI;
      out.push(['O', x + Math.cos(ang) * (r + 0.3), y - 2.4 + Math.sin(ang) * (r - 0.1), 1.9]);
    }
    const fringe = [
      [1.5, -6.6, 1.8],
      [3.4, -5.8, 1.9],
      [5.2, -4.6, 1.9],
      [6.5, -3.3, 1.7],
      [7.4, -1.4, 1.7],
    ];
    for (let sd = -1; sd <= 1; sd += 2) {
      for (let i = 0; i < fringe.length; i++) out.push(['O', x + sd * fringe[i]![0]!, y + fringe[i]![1]!, fringe[i]![2]!]);
    }
    return out;
  }
  if (style === 'spiky') {
    const pts: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const ang = Math.PI * 0.96 + (i / 10) * Math.PI * 1.08;
      const rr = i % 2 ? r + 4 : r + 0.9;
      pts.push({ x: x + Math.cos(ang) * rr, y: y - 0.8 + Math.sin(ang) * rr });
    }
    const out: Cmd[] = [['M', pts[0]!.x, pts[0]!.y]];
    for (let i = 1; i < pts.length; i++) out.push(['L', pts[i]!.x, pts[i]!.y]);
    out.push(['Q', x, y - 3.4, pts[0]!.x, pts[0]!.y], ['Z']);
    return out;
  }
  return [];
}

function hairBackShape(style: HairStyle): Cmd[] {
  'worklet';
  const x = HEAD.x;
  const y = HEAD.y;
  const r = HEAD.r;
  if (style === 'longcurly') {
    const back: Cmd[] = [];
    for (let row = 0; row < 4; row++) {
      for (let i = -3; i <= 3; i++) back.push(['O', x + i * 2.9 + (row % 2) * 1.45, y + 3 + row * 3.2, 2.5]);
    }
    return back;
  }
  if (style === 'afro') return [['O', x, y - 3.2, r + 4]];
  if (style === 'long') {
    return [
      ['M', x - r - 2, y],
      ['A', r + 2, r + 3, x + r + 2, y],
      ['L', x + r + 2.6, y + 14],
      ['Q', x, y + 16.5, x - r - 2.6, y + 14],
      ['Z'],
    ];
  }
  return [];
}

function circlePath(c: Pt, r: number): string {
  'worklet';
  if (r <= 0) return '';
  return (
    'M' +
    f(c.x - r) +
    ' ' +
    f(c.y) +
    'a' +
    f(r) +
    ' ' +
    f(r) +
    ' 0 1 1 ' +
    f(r * 2) +
    ' 0a' +
    f(r) +
    ' ' +
    f(r) +
    ' 0 1 1 ' +
    f(-r * 2) +
    ' 0'
  );
}

/** An ellipse as a path, rotated by angleDeg: for eyes that turn with the head. */
function ellipsePath(c: Pt, rx: number, ry: number, angleDeg: number): string {
  'worklet';
  const a = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(a) * rx;
  const dy = Math.sin(a) * rx;
  const r2 = Math.max(0.05, ry);
  const p1 = f(c.x - dx) + ' ' + f(c.y - dy);
  const p2 = f(c.x + dx) + ' ' + f(c.y + dy);
  return (
    'M' +
    p1 +
    'A' +
    rx +
    ' ' +
    f(r2) +
    ' ' +
    f(angleDeg) +
    ' 1 0 ' +
    p2 +
    'A' +
    rx +
    ' ' +
    f(r2) +
    ' ' +
    f(angleDeg) +
    ' 1 0 ' +
    p1 +
    'Z'
  );
}

function ballSeams(kind: Ball['kind'], b: Ball, r: number): string {
  'worklet';
  const P = (ux: number, uy: number) => {
    const q = rot({ x: ux, y: uy }, { x: 0, y: 0 }, b.spin);
    return f(b.x + q.x * r) + ' ' + f(b.y + q.y * r);
  };
  if (kind === 'soccer') {
    let d = '';
    const pent: Pt[] = [];
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 5;
      pent.push({ x: 0.42 * Math.cos(a), y: 0.42 * Math.sin(a) });
    }
    d += 'M' + P(pent[0]!.x, pent[0]!.y);
    for (let i = 1; i < 5; i++) d += 'L' + P(pent[i]!.x, pent[i]!.y);
    d += 'Z';
    for (let i = 0; i < 5; i++) d += 'M' + P(pent[i]!.x, pent[i]!.y) + 'L' + P(pent[i]!.x * 2.2, pent[i]!.y * 2.2);
    return d;
  }
  if (kind === 'tennis') return 'M' + P(-0.95, -0.35) + 'Q' + P(0, 0.4) + ' ' + P(0.95, -0.35);
  if (kind === 'volley') {
    return (
      'M' +
      P(-0.95, -0.3) +
      'Q' +
      P(0, 0.2) +
      ' ' +
      P(0.6, 0.8) +
      'M' +
      P(-0.2, -0.98) +
      'Q' +
      P(0.3, -0.1) +
      ' ' +
      P(0.98, -0.2) +
      'M' +
      P(-0.7, 0.7) +
      'Q' +
      P(-0.1, 0.1) +
      ' ' +
      P(-0.1, -0.95)
    );
  }
  return (
    'M' +
    P(0, -1) +
    'L' +
    P(0, 1) +
    'M' +
    P(-1, 0) +
    'L' +
    P(1, 0) +
    'M' +
    P(-0.7, -0.72) +
    'Q' +
    P(-0.25, 0) +
    ' ' +
    P(-0.7, 0.72) +
    'M' +
    P(0.7, -0.72) +
    'Q' +
    P(0.25, 0) +
    ' ' +
    P(0.7, 0.72)
  );
}

/** Ball radius for an idle move's prop (0 when there is no ball). */
export function ballRadius(idle: Motion): number {
  return idle === 'basket' ? 4 : idle === 'tennis' ? 1.7 : idle === 'soccer' || idle.startsWith('vb') ? 3.8 : 0;
}

// Horse neck + head (rotates for the grazing nod), in the horse's own coordinates.
const HORSE_NECK_HEAD: Cmd[] = [
  ['M', -2.6, -15.8],
  ['C', -6, -18, -8.2, -23.4, -9.8, -25.2],
  ['C', -11.8, -25.4, -14.6, -23.2, -15.6, -21.2],
  ['Q', -15.8, -19.4, -13.6, -19.1],
  ['Q', -11.8, -19.2, -10.4, -19.8],
  ['C', -9.2, -18.8, -8.5, -16.4, -8.2, -13.6],
  ['L', -4.5, -12.2],
  ['Z'],
];
const HORSE_MANE: Cmd[] = [
  ['M', -3, -16.6],
  ['C', -6.2, -18.8, -8, -23, -9.4, -24.9],
];
const HORSE_FORELOCK: Cmd[] = [
  ['M', -9.7, -25.3],
  ['Q', -11, -25.6, -11.6, -24.4],
];
const HORSE_EAR: Cmd[] = [['M', -9.5, -24.9], ['L', -9.1, -27.5], ['L', -8.2, -24.7], ['Z']];
/** The base of the neck, which the head nods about; and the eye and nostril at rest. */
export const HORSE_NECK_PIVOT = { x: -5, y: -14 };
export const HORSE_EYE = { x: -11.7, y: -23.1 };
export const HORSE_NOSTRIL = { x: -14.8, y: -20.4 };
/** The horse's body, in its own coordinates: hooves at y = 0, facing left. */
export const HORSE_BODY = 'M7.5 -16.5Q2 -17.4 -4 -16.2C-8 -15.6 -9 -12 -6.6 -9.4Q0 -7.8 6.6 -9.2C10.4 -9.6 10.6 -15.6 7.5 -16.5Z';
/** The neck and head, mane, forelock and ear at rest (for the ridden horse, which nods them as one). */
export const HORSE_HEAD_SHAPES = (() => {
  const still = (x: number, y: number): Pt => ({ x, y });
  return {
    head: shapePath(HORSE_NECK_HEAD, still),
    mane: shapePath(HORSE_MANE, still),
    forelock: shapePath(HORSE_FORELOCK, still),
    ear: shapePath(HORSE_EAR, still),
  };
})();

/**
 * Everything animated in a scene at time t. Keys are read by the scene's shapes; values are
 * path strings or numbers. `seed` offsets the animations so players aren't in lockstep.
 */
export function sceneFrame(look: RigLook, t: number, seed: number): Frame {
  'worklet';
  const power = isPowerMotion(look.idle) ? look.idle : null;
  const base = baseMotion(look.idle);
  let P: Pose;
  if (power && base === power) P = powerPose(power, t, seed);
  else if (power) {
    // The hero idle's pose, on its loop but from its start (its own phase follows the seed).
    const per = POWER_SECONDS[power];
    P = pose(base, t + per * (Math.ceil(seed) - seed), seed);
    // The captain's shield flies out high and comes back low, on a loop instead of a line; it and
    // the cards turn short of the edge, so their bursts show whole.
    if (power === 'pw-captain' && P.shield) {
      P.shield.x = 47 + (P.shield.x - 47) * POWER_REACH;
      P.shield.y -= 4 * Math.sin(TAU * clamp01((powerPhase(power, t) - 0.34) / 0.46));
    }
    if (power === 'pw-cards' && P.card) P.card.x = 46.8 + (P.card.x - 46.8) * POWER_REACH;
  } else P = pose(look.idle, t, seed);
  const F: Frame = {};
  // The chosen resting face, except in moves that have their own (eyes closed, crying, cheering).
  const idle = base;
  const ownFace =
    idle.startsWith('e-') || idle === 'sleep' || idle === 'sad' || idle === 'yoga' || idle === 'meditate' || idle === 'cheer';
  // The claws move is always angry.
  const expr = idle === 'claws' ? 'angry' : ownFace ? 'happy' : look.expression;
  if (expr === 'grin') P.mouth = { w: P.mouth.w + 0.6, curve: P.mouth.curve, open: 1 };
  else if (expr === 'surprised') P.eyes *= 1.3;
  else if (expr === 'angry') {
    P.eyes *= 0.75;
    P.mouth = { w: 3.4, curve: -0.9 };
  }
  const pivot = P.pivot || HIP;
  const bodyRaw = (x: number, y: number) => rot({ x, y }, pivot, P.angle);

  // Arm joints first: lying poses need them to find the lowest point.
  const elbowL = limb(SHOULDER_L, -1, P.armL.a, UPPER);
  const handL = limb(elbowL, -1, P.armL.f, FORE);
  const stretch = P.stretchR ? P.stretchR.k : 1;
  const elbowR = limb(SHOULDER_R, 1, P.armR.a, UPPER * stretch);
  const handR = limb(elbowR, 1, P.armR.f, FORE * stretch);

  let rest = 0;
  let restX = 0;
  if (P.lie) {
    // Rest the lowest point on the ground and centre the figure so nothing runs off the edge.
    const pts: number[][] = [
      [HEAD.x, HEAD.y, HEAD.r + 3],
      [30, 38, 5.5],
      [30, 57, 2.4],
      [HIP.x, HIP.y, 2],
      [elbowL.x, elbowL.y, 2],
      [handL.x, handL.y, 2],
      [elbowR.x, elbowR.y, 2],
      [handR.x, handR.y, 2],
    ];
    let low = -1e9;
    let minX = 1e9;
    let maxX = -1e9;
    for (let i = 0; i < pts.length; i++) {
      const q = bodyRaw(pts[i]![0]!, pts[i]![1]!);
      const m = pts[i]![2]!;
      low = Math.max(low, q.y + m);
      minX = Math.min(minX, q.x - m);
      maxX = Math.max(maxX, q.x + m);
    }
    rest = 59 - low;
    restX = 30 - (minX + maxX) / 2;
  }
  const B = (x: number, y: number): Pt => {
    const q = bodyRaw(x, y);
    return { x: q.x + restX + (P.shiftX || 0), y: q.y + rest + P.bob };
  };
  const H = (x: number, y: number): Pt => {
    const q = rot({ x, y }, NECK, P.tilt);
    return B(q.x, q.y + (P.headDrop || 0));
  };
  const baggyTop = look.topFit === 'baggy';
  const baggyBottom = look.bottomFit === 'baggy' && look.bottom !== 'skirt';
  const seg = (a: Pt, b: Pt, c?: Pt) =>
    'M' + f(a.x) + ' ' + f(a.y) + 'L' + f(b.x) + ' ' + f(b.y) + (c ? 'L' + f(c.x) + ' ' + f(c.y) : '');

  // Legs: thigh then shin; a knee fold swings both shins back the same way.
  const legs: [string, Pt, number, number][] = [
    ['L', HIP_L, -1, P.legL],
    ['R', HIP_R, 1, P.legR],
  ];
  // Same-colour parts share one shape (both legs, both shoes, ...): far fewer shapes to redraw.
  let legsD = '';
  let shoesD = '';
  // Shorts: the upper thighs, drawn in the bottoms colour over bare legs.
  let thighsD = '';
  // Baggy bottoms: filled shapes for each leg.
  let baggyD = '';
  // The knee joints are separate shapes: overlapping fills in one path can cancel where they
  // wind opposite ways, leaving holes.
  let baggyKneesD = '';
  const quad = (a: Pt, b: Pt, wa: number, wb: number) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    return (
      'M' +
      f(a.x + (nx * wa) / 2) +
      ' ' +
      f(a.y + (ny * wa) / 2) +
      'L' +
      f(b.x + (nx * wb) / 2) +
      ' ' +
      f(b.y + (ny * wb) / 2) +
      'L' +
      f(b.x - (nx * wb) / 2) +
      ' ' +
      f(b.y - (ny * wb) / 2) +
      'L' +
      f(a.x - (nx * wa) / 2) +
      ' ' +
      f(a.y - (ny * wa) / 2) +
      'Z'
    );
  };
  for (let i = 0; i < 2; i++) {
    const side = legs[i]![0];
    const hip = legs[i]![1];
    const sg = legs[i]![2];
    const thighA = legs[i]![3];
    // Baggy legs drift a little outward below the waist so the wide legs don't merge into one block.
    const out = baggyBottom ? sg * 0.8 : 0;
    const kneeRaw = limb(hip, sg, thighA, LEG / 2);
    const knee = { x: kneeRaw.x + out, y: kneeRaw.y };
    const fold = side === 'L' ? P.kneeL || 0 : P.kneeR || 0;
    const dir = rot({ x: sg * Math.sin(thighA), y: Math.cos(thighA) }, { x: 0, y: 0 }, -fold);
    const foot = { x: knee.x + dir.x * (LEG / 2), y: knee.y + dir.y * (LEG / 2) };
    foot.y -= (side === 'R' ? P.liftR : P.liftL) || 0;
    const b = B(foot.x, foot.y);
    const kb = B(knee.x, knee.y);
    // Each knee and foot, for costume boots drawn along the shins.
    if (i === 0) {
      F.kneeLX = kb.x;
      F.kneeLY = kb.y;
      F.footLX = b.x;
      F.footLY = b.y;
    } else {
      F.kneeRX = kb.x;
      F.kneeRY = kb.y;
      F.footRX = b.x;
      F.footRY = b.y;
    }
    legsD += seg(B(hip.x, hip.y), kb, b);
    shoesD += circlePath({ x: b.x, y: b.y + 0.4 }, 2.3);
    const reach = 0.8;
    // Start the shorts a little behind the hip, along the leg, so the bare leg's rounded top never
    // shows (sitting cross-legged the legs run sideways, so "up" isn't behind them).
    const dx = knee.x - hip.x;
    const dy = knee.y - hip.y;
    const dl = Math.hypot(dx, dy) || 1;
    const back = { x: hip.x - (dx / dl) * 2.4, y: hip.y - (dy / dl) * 2.4 };
    thighsD += seg(B(back.x, back.y), B(mix(hip.x, knee.x, reach), mix(hip.y, knee.y, reach)));
    if (baggyBottom) {
      // Wide trousers or shorts as tapered shapes: narrow under the shirt, wider at the knee, so the
      // top follows the waist instead of sticking out. Shorts stop square at the knee.
      const top = B(back.x, back.y);
      const kn = B(knee.x, knee.y);
      baggyD += quad(top, kn, 5, look.bottom === 'shorts' ? 6.6 : 6.4);
      if (look.bottom === 'trousers') {
        baggyD += quad(kn, b, 6.4, 6);
        baggyKneesD += circlePath(kn, 3.2);
      }
    }
  }
  F.legs = legsD;
  F.air = P.air || 0;
  if (P.open !== undefined) F.open = P.open;
  // The unmask: how far the mask in the left hand is still over the face.
  if (look.idle === 'unmask') F.maskOn = unmaskOn(t);
  F.shoes = shoesD;
  F.thighs = look.bottom === 'shorts' && !baggyBottom ? thighsD : 'M0 0';
  F.baggyPants = baggyD || 'M0 0';
  F.baggyKnees = baggyKneesD || 'M0 0';
  // Sitting cross-legged the skirt spreads over the lap toward the knees and ends at the legs
  // (drawn behind them), instead of hanging below them.
  F.skirt =
    look.bottom !== 'skirt'
      ? 'M0 0'
      : P.crossLegged
        ? shapePath([['M', 25.4, 41.5], ['L', 34.6, 41.5], ['L', 38.6, 46.4], ['Q', 30, 48.4, 21.4, 46.4], ['Z']], B)
        : shapePath([['M', 25.4, 43], ['L', 34.6, 43], ['L', 37.4, 52], ['Q', 30, 53.6, 22.6, 52], ['Z']], B);
  // Where the hem falls. Sitting cross-legged the top stops at the waist (right above a skirt, or
  // just over the tops of the legs) instead of hanging over the lap.
  const hemY = P.crossLegged ? (look.bottom === 'skirt' ? 41.8 : 44.5) : 45.6;
  F.crossLegged = P.crossLegged ? 1 : 0;
  const dHem = hemY - 46.5;
  F.torso = baggyTop ? 'M0 0' : seg(B(30, 35.5), B(30, hemY - 5.5));
  F.hem = baggyTop
    ? 'M0 0'
    : shapePath([['M', 24.5, hemY - 5.5], ['L', 35.5, hemY - 5.5], ['L', 35.5, hemY], ['L', 24.5, hemY], ['Z']], B);
  // A baggy top is a boxy, oversized cut: wide drop shoulders, near-straight sides, a flat hem that
  // stops at the hips, and a couple of soft creases.
  F.torsoFlow = baggyTop
    ? shapePath(
        [
          ['M', 23.6, 33.2],
          ['Q', 23.6, 30.4, 26.6, 30.4],
          ['L', 33.4, 30.4],
          ['Q', 36.4, 30.4, 36.4, 33.2],
          ['L', 36.7, hemY],
          ['L', 23.3, hemY],
          ['Z'],
        ],
        B
      )
    : 'M0 0';
  F.folds = baggyTop
    ? shapePath(
        [
          ['M', 25.8, 46.4 + dHem],
          ['Q', 26.6, 43.6 + dHem, 26.2, 41 + dHem],
          ['M', 34.2, 46.4 + dHem],
          ['Q', 33.6, 44 + dHem, 34, 42 + dHem],
        ],
        B
      )
    : 'M0 0';
  // Jersey stripe across the chest, jacket zip down the middle.
  F.stripe = look.top === 'jersey' ? seg(B(25.2, 37.6), B(34.8, 37.6)) : 'M0 0';
  F.zip = look.top === 'jacket' ? seg(B(30, 31.6), B(30, hemY - 0.5)) : 'M0 0';
  // Medal on the chest, its ribbon running up behind the head.
  const medal = B(30, 39.2);
  F.medalX = medal.x;
  F.medalY = medal.y;
  F.medalRibbonL = seg(B(26.4, 31.4), B(30, 37));
  F.medalRibbonR = seg(B(33.6, 31.4), B(30, 37));

  // Arms; the same shapes feed the behind-the-head set and the in-front set (only one shows).
  const arms: [string, Pt, number, Arm, Pt, Pt][] = [
    ['L', SHOULDER_L, -1, P.armL, elbowL, handL],
    ['R', SHOULDER_R, 1, P.armR, elbowR, handR],
  ]; // [side, shoulder, sign, angles, elbow, hand]
  const hands: Pt[] = [];
  let armsD = '';
  let sleevesD = '';
  let handsD = '';
  let bicepsD = '';
  // The rubbery arm's curve control point, which its fist points away from.
  let stretchCtl: Pt | null = null;
  for (let i = 0; i < 2; i++) {
    const sh = arms[i]![1];
    const sg = arms[i]![2];
    const arm = arms[i]![3];
    const elbow = arms[i]![4];
    const hand = arms[i]![5];
    const sleeveEnd = limb(sh, sg, arm.a, UPPER * (baggyTop ? 0.8 : 0.55));
    const h = B(hand.x, hand.y);
    const st = i === 1 ? P.stretchR : undefined;
    if (st) {
      // A rubbery arm: one smooth curve from the shoulder to the fist, its middle bowed out by
      // `bow` (the control point goes twice as far, so the curve's middle moves by `bow`).
      const s0 = B(sh.x, sh.y);
      const e = B(elbow.x, elbow.y);
      const len = Math.hypot(h.x - s0.x, h.y - s0.y) || 1;
      const c = { x: e.x - ((h.y - s0.y) / len) * 2 * st.bow, y: e.y + ((h.x - s0.x) / len) * 2 * st.bow };
      armsD += 'M' + f(s0.x) + ' ' + f(s0.y) + 'Q' + f(c.x) + ' ' + f(c.y) + ' ' + f(h.x) + ' ' + f(h.y);
      stretchCtl = c;
    } else armsD += seg(B(sh.x, sh.y), B(elbow.x, elbow.y), h);
    sleevesD += seg(B(sh.x, sh.y), B(sleeveEnd.x, sleeveEnd.y));
    hands.push(h);
    if (st && st.squash > 0.01 && stretchCtl && !P.tuckHands) {
      // Squashed flat against what it hit: shorter along the arm, wider across it.
      const deg = (Math.atan2(h.y - stretchCtl.y, h.x - stretchCtl.x) * 180) / Math.PI;
      handsD += ellipsePath(h, 1.95 * (1 - 0.32 * st.squash), 1.95 * (1 + 0.3 * st.squash), deg);
    } else if (!P.tuckHands) handsD += circlePath(h, 1.95);
    if (P.bicep !== undefined) {
      const mid = limb(sh, sg, arm.a, UPPER * 0.7);
      bicepsD += circlePath(B(mid.x, mid.y - 0.9 - 0.6 * P.bicep), 1.9 + 1.4 * P.bicep);
    }
  }
  F.arms = armsD;
  F.sleeves = sleevesD;
  F.hands = handsD;
  F.biceps = bicepsD || 'M0 0';
  // Peace sign: two fingers up from the right hand, spread a little either side of the forearm.
  let fingersD = '';
  if (P.peace) {
    const dx = handR.x - elbowR.x;
    const dy = handR.y - elbowR.y;
    const len = Math.hypot(dx, dy) || 1;
    for (let k = 0; k < 2; k++) {
      const spread = k === 0 ? -0.3 : 0.3;
      const ux = (dx * Math.cos(spread) - dy * Math.sin(spread)) / len;
      const uy = (dx * Math.sin(spread) + dy * Math.cos(spread)) / len;
      // Three overlapping dots make each finger, from the knuckle to the tip.
      for (let j = 0; j < 3; j++) {
        const along = 2.1 + 0.8 * j;
        fingersD += circlePath(B(handR.x + ux * along, handR.y + uy * along), 0.75);
      }
    }
  }
  F.fingers = fingersD || 'M0 0';
  F.armsBack = P.armsFront ? 0 : 1;
  F.armsFront = P.armsFront ? 1 : 0;
  F.handLX = hands[0]!.x;
  F.handLY = hands[0]!.y;
  F.handRX = hands[1]!.x;
  F.handRY = hands[1]!.y;
  // Right forearm direction, for things held in or worn on that hand (the ring, the hammer).
  const elbowRB = stretchCtl || B(elbowR.x, elbowR.y);
  F.handRDeg = (Math.atan2(hands[1]!.y - elbowRB.y, hands[1]!.x - elbowRB.x) * 180) / Math.PI;
  const elbowLB2 = B(elbowL.x, elbowL.y);
  F.handLDeg = (Math.atan2(hands[0]!.y - elbowLB2.y, hands[0]!.x - elbowLB2.x) * 180) / Math.PI;
  F.angry = expr === 'angry' ? 1 : 0;
  // Watch on the left wrist, turned to lie across the forearm.
  const wrist = B(mix(elbowL.x, handL.x, 0.72), mix(elbowL.y, handL.y, 0.72));
  const elbowLB = B(elbowL.x, elbowL.y);
  F.watchX = wrist.x;
  F.watchY = wrist.y;
  F.watchDeg = (Math.atan2(hands[0]!.y - elbowLB.y, hands[0]!.x - elbowLB.x) * 180) / Math.PI;
  // Chest pattern centre and body angle; the parrot perches on the right shoulder.
  const chest = B(30, 37.8);
  F.chestX = chest.x;
  F.chestY = chest.y;
  F.bodyDeg = (P.angle * 180) / Math.PI;
  // On top of the right shoulder joint.
  const perch = B(35.9, 32.1);
  F.birdX = perch.x;
  F.birdY = perch.y;

  // Head, hood and face.
  const hc = H(HEAD.x, HEAD.y);
  F.head = circlePath(hc, HEAD.r);
  const hood = H(HEAD.x, HEAD.y + 0.8);
  F.hoodX = hood.x;
  F.hoodY = hood.y;
  const headDeg = ((P.angle + P.tilt) * 180) / Math.PI;
  // Features slide toward where they're looking, so a walker reads as turned that way.
  const fx = 1.6 * (look.facing || 0);
  const Fc = (x: number, y: number) => H(x + fx, y);
  // Wink: every few seconds the right eye squeezes shut and opens again; otherwise both blink.
  let eyeR = P.eyes;
  let wink = 0;
  if (expr === 'wink') {
    const u = ((t + seed * 3) % 3) / 3;
    const w = u > 0.7 && u < 0.9 ? Math.sin((Math.PI * (u - 0.7)) / 0.2) : 0;
    wink = Math.min(1, w * 1.6);
    eyeR = Math.min(P.eyes, 1 - 0.92 * wink);
  }
  F.eyes = ellipsePath(Fc(27, 23.6), 1.1, 1.25 * P.eyes, headDeg) + ellipsePath(Fc(33, 23.6), 1.1, 1.25 * eyeR, headDeg);
  // Face extras (glasses, beard, freckles, a surprised "o") are fixed shapes drawn in the head's
  // own frame: its centre, its angle, and how far the face has slid toward where it's looking.
  F.headX = hc.x;
  F.headY = hc.y;
  F.headDeg = headDeg;
  F.faceDx = fx;
  F.ohO = expr === 'surprised' ? 1 : 0;
  // Eye beam: from between the eyes straight out to the right, turning with the head.
  if (P.eyebeam) {
    const from = Fc(31, 23.6);
    const to = Fc(104, 23.6 + 7 * P.eyebeam.sweep);
    F.beam = 'M' + f(from.x) + ' ' + f(from.y) + 'L' + f(to.x) + ' ' + f(to.y);
    F.beamO = P.eyebeam.beam;
    F.eyeGlow = P.eyebeam.charge;
  }
  const cl = Fc(25.6, 26.3);
  const cr = Fc(34.4, 26.3);
  F.cheeks = circlePath(cl, 1.3) + circlePath(cr, 1.3);
  // Mouth: a smile line, or (when open) a white toothy grin.
  const m = P.mouth;
  const open = m.open || 0;
  // Mouth line height on the face.
  const my = 26.9;
  const m1 = Fc(30 - m.w / 2, my);
  // The winking side of the smile lifts.
  const m2 = Fc(30 + m.w / 2, my - 0.7 * wink);
  const lower = Fc(30, my + m.curve + open * 1.7);
  const upper = Fc(30, my + open * 0.2);
  const lowerD = 'M' + f(m1.x) + ' ' + f(m1.y) + 'Q' + f(lower.x) + ' ' + f(lower.y) + ' ' + f(m2.x) + ' ' + f(m2.y);
  F.mouth = lowerD;
  F.grin = lowerD + 'Q' + f(upper.x) + ' ' + f(upper.y) + ' ' + f(m1.x) + ' ' + f(m1.y) + 'Z';
  F.grinO = open > 0.05 && expr !== 'surprised' ? 1 : 0;
  F.mouthO = open > 0.05 || expr === 'surprised' ? 0 : 1;
  // Sad: brows slanting up toward the middle, and a tear that rolls down one cheek and fades.
  if (P.tear !== undefined) {
    F.brows = seg(Fc(25.4, 21.2), Fc(28.4, 19.9)) + seg(Fc(31.6, 19.9), Fc(34.6, 21.2));
    const q = clamp01(P.tear / 0.7);
    const tp = Fc(26.4, 25.2 + 5 * q * q);
    F.tear =
      circlePath(tp, 0.85) +
      'M' +
      f(tp.x - 0.8) +
      ' ' +
      f(tp.y - 0.2) +
      'L' +
      f(tp.x) +
      ' ' +
      f(tp.y - 1.9) +
      'L' +
      f(tp.x + 0.8) +
      ' ' +
      f(tp.y - 0.2) +
      'Z';
    F.tearO = P.tear < 0.7 ? Math.sin(Math.PI * q) : 0;
  } else {
    // Angry: brows slanting down toward the middle.
    F.brows = expr === 'angry' ? seg(Fc(25.2, 20), Fc(28.5, 21.4)) + seg(Fc(31.5, 21.4), Fc(34.8, 20)) : 'M0 0';
    F.tear = 'M0 0';
    F.tearO = 0;
  }
  // Hair.
  F.hair = shapePath(hairShape(look.hair), H);
  F.hairBack = shapePath(hairBackShape(look.hair), H) || 'M0 0';
  if (!F.hair) F.hair = 'M0 0';

  // Ground shadow.
  const feetMid = B(30, 57);
  const sh = P.shadow === undefined ? 1 : P.shadow;
  F.shadowX = P.lie ? 30 : feetMid.x;
  F.shadowRx = (P.lie ? 19 : 9) * sh;
  F.shadowRy = 1.5 * sh;

  // Sleep: a "z" drifts up from the head and fades.
  if (P.zzz !== undefined) {
    const q = P.zzz;
    const zs = 3 + q * 2.6;
    const zx = hc.x + 6 + q * 8;
    const zy = hc.y - 12 - q * 12;
    F.zzz =
      'M' +
      f(zx) +
      ' ' +
      f(zy) +
      'L' +
      f(zx + zs) +
      ' ' +
      f(zy) +
      'L' +
      f(zx) +
      ' ' +
      f(zy + zs) +
      'L' +
      f(zx + zs) +
      ' ' +
      f(zy + zs);
    F.zzzO = Math.sin(Math.PI * q);
  } else {
    F.zzz = 'M0 0';
    F.zzzO = 0;
  }

  // Sports ball.
  if (P.ball) {
    const r = P.ball.kind === 'basket' ? 4 : P.ball.kind === 'tennis' ? 1.7 : 3.8;
    F.ballX = P.ball.x;
    F.ballY = P.ball.y;
    F.ballO = P.ball.opacity === undefined ? 1 : P.ball.opacity;
    F.ballSeams = ballSeams(P.ball.kind, P.ball, r);
  } else {
    F.ballX = 0;
    F.ballY = 0;
    F.ballO = 0;
    F.ballSeams = 'M0 0';
  }

  // Knitting: needles cross above the hands, a knitted piece below, thread to the yarn ball.
  if (P.knit) {
    const hl = hands[0]!;
    const hr = hands[1]!;
    const mx = (hl.x + hr.x) / 2;
    const my = (hl.y + hr.y) / 2;
    F.needles =
      'M' +
      f(hl.x) +
      ' ' +
      f(hl.y) +
      'L' +
      f(hl.x + 4.6) +
      ' ' +
      f(hl.y - 7) +
      'M' +
      f(hr.x) +
      ' ' +
      f(hr.y) +
      'L' +
      f(hr.x - 4.6) +
      ' ' +
      f(hr.y - 7);
    F.swatch =
      'M' +
      f(mx - 2.6) +
      ' ' +
      f(my + 0.6) +
      'L' +
      f(mx + 2.6) +
      ' ' +
      f(my + 0.6) +
      'L' +
      f(mx + 2.2) +
      ' ' +
      f(my + 4.4) +
      'Q' +
      f(mx) +
      ' ' +
      f(my + 5.2) +
      ' ' +
      f(mx - 2.2) +
      ' ' +
      f(my + 4.4) +
      'Z';
    F.thread =
      'M' +
      f(mx + 1.6) +
      ' ' +
      f(my + 4.6) +
      'Q' +
      f(mx + 9) +
      ' ' +
      f(my + 14) +
      ' ' +
      f(YARN_BALL.x - 1) +
      ' ' +
      f(YARN_BALL.y - 2.2);
  } else {
    F.needles = 'M0 0';
    F.swatch = 'M0 0';
    F.thread = 'M0 0';
  }

  // The idle moves below set their keys only when they play; the scene draws them only then too.

  // Archery: the bow in the left hand, its string to the right hand while drawn, and the arrow.
  if (P.bow) {
    const hl = hands[0]!;
    const hr = hands[1]!;
    const top = { x: hl.x + 2.6, y: hl.y - 10 };
    const bottom = { x: hl.x + 2.6, y: hl.y + 10 };
    F.bow = 'M' + f(top.x) + ' ' + f(top.y) + 'Q' + f(hl.x - 5) + ' ' + f(hl.y) + ' ' + f(bottom.x) + ' ' + f(bottom.y);
    F.bowString = P.bow.drawn ? seg(top, hr, bottom) : seg(top, bottom);
    // Nocked on the string, pointing left past the bow; once loosed it flies off to the left.
    const tail = P.bow.drawn ? hr : { x: top.x, y: hl.y };
    const ax = tail.x - P.bow.fly;
    const tip = ax - 24;
    F.arrow = 'M' + f(ax) + ' ' + f(tail.y) + 'L' + f(tip) + ' ' + f(tail.y);
    F.arrowHead =
      'M' +
      f(tip - 2.4) +
      ' ' +
      f(tail.y) +
      'L' +
      f(tip + 0.4) +
      ' ' +
      f(tail.y - 1.3) +
      'L' +
      f(tip + 0.4) +
      ' ' +
      f(tail.y + 1.3) +
      'Z';
    F.fletch =
      'M' +
      f(ax - 0.4) +
      ' ' +
      f(tail.y) +
      'L' +
      f(ax - 3) +
      ' ' +
      f(tail.y - 1.4) +
      'L' +
      f(ax - 2.4) +
      ' ' +
      f(tail.y) +
      'L' +
      f(ax - 3) +
      ' ' +
      f(tail.y + 1.4) +
      'Z';
    F.arrowO = P.bow.arrowO;
  }

  // Guitar across the body (it moves with them), neck up to the left hand, and a floating note.
  if (P.guitar !== undefined) {
    const cx = 34;
    const cy = 43;
    const dx = -0.957;
    const dy = -0.291;
    const at = (k: number) => B(cx + dx * k, cy + dy * k);
    F.guitarBody = circlePath(at(0), 4.6) + circlePath(at(4.3), 3.6);
    F.guitarHole = circlePath(at(2.2), 1.25);
    F.guitarNeck = seg(at(6.5), at(20.5));
    F.guitarHead = seg(at(20.5), at(23.5));
    F.guitarStrings = seg(at(-2.6), at(20.5));
    F.strumArm = seg(B(elbowR.x, elbowR.y), hands[1]!);
    F.strumHand = circlePath(hands[1]!, 1.95);
    const q = P.guitar;
    const nx = 44 + 5 * q;
    const ny = 32 - 16 * q;
    F.noteHead = circlePath({ x: nx, y: ny }, 1.2);
    F.noteStem =
      'M' +
      f(nx + 1.1) +
      ' ' +
      f(ny) +
      'L' +
      f(nx + 1.1) +
      ' ' +
      f(ny - 5) +
      'Q' +
      f(nx + 3.4) +
      ' ' +
      f(ny - 4) +
      ' ' +
      f(nx + 3) +
      ' ' +
      f(ny - 2);
    F.noteO = Math.sin(Math.PI * q);
  }

  // Jump rope: a curve between the hands whose middle swings over the head and under the feet,
  // drawn in front of the body for half the turn and behind it for the other half.
  if (P.rope !== undefined) {
    const hl = hands[0]!;
    const hr = hands[1]!;
    const hy = (hl.y + hr.y) / 2;
    const c = Math.cos(P.rope);
    const midY = c >= 0 ? hy + 21 * c : hy + 36 * c;
    F.rope = 'M' + f(hl.x) + ' ' + f(hl.y) + 'Q' + f((hl.x + hr.x) / 2) + ' ' + f(2 * midY - hy) + ' ' + f(hr.x) + ' ' + f(hr.y);
    F.ropeFront = Math.sin(P.rope) > 0 ? 1 : 0;
  }

  // Skateboard: under the feet, popping up and tilting for the ollie (drawn as a fixed shape).
  if (P.board) {
    const boardX = B(30, 57).x;
    F.boardX = boardX;
    F.boardY = 55.45 - P.board.lift;
    F.boardDeg = P.board.deg;
    // A puff of dust off the back wheel, growing and fading as it drifts away.
    const q = (t * 1.6 + seed) % 1;
    F.dustX = boardX - 7 - 7 * q;
    F.dustY = 57.4 - 2 * q - P.board.lift;
    F.dustR = 0.8 + 1.8 * q;
    F.dustO = (1 - q) * (P.board.lift > 0.5 ? 0 : 1);
  }

  // Meditate: a soft glow behind the body.
  if (P.aura !== undefined) {
    const c = B(30, 38);
    F.auraX = c.x;
    F.auraY = c.y;
    F.auraR = 17 + 2 * P.aura;
    F.auraO = 0.5 + 0.5 * P.aura;
  }

  // Tennis: the racket carries on from the right forearm: a handle, then an oval head.
  if (P.racket) {
    const e = B(elbowR.x, elbowR.y);
    const h = hands[1]!;
    const len = Math.hypot(h.x - e.x, h.y - e.y) || 1;
    const dx = (h.x - e.x) / len;
    const dy = (h.y - e.y) / len;
    const grip = { x: h.x + dx * 3.4, y: h.y + dy * 3.4 };
    const head = { x: h.x + dx * 7.4, y: h.y + dy * 7.4 };
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    F.racketHandle = seg(h, grip);
    F.racketHead = ellipsePath(head, 3.9, 2.7, deg);
  }

  // The power ring's glow (on the right hand, for the ring or the construct move).
  F.ringGlow = 0.5 + 0.5 * Math.sin(t * 3);

  // Web swing: the line from the hand up to where it's anchored.
  if (P.web) {
    const h = hands[1]!;
    const r = P.web.reach;
    F.webO = r > 0 ? P.web.o : 0;
    F.web = 'M' + f(h.x) + ' ' + f(h.y) + 'L' + f(mix(h.x, WEB_PIVOT.x, r)) + ' ' + f(mix(h.y, WEB_PIVOT.y, r));
  }

  // Card throw: the card rides in the hand until thrown; then it flies and bursts.
  if (P.card) {
    const c = P.card;
    F.cardX = c.held ? hands[1]!.x : c.x;
    F.cardY = c.held ? hands[1]!.y - 1.2 : c.y;
    F.cardDeg = c.held ? -20 : c.deg;
    F.cardGlow = c.charge;
    F.cardO = c.o;
    F.burstX = 84;
    F.burstY = 30;
    F.burstR = c.burstR;
    F.burstO = c.burstO;
    // The card spring: up to five cards in flight along an arc from the left hand to the right,
    // one after another. A card outside its stretch of the stream is hidden.
    const hl = hands[0]!;
    const hr = hands[1]!;
    const cx = (hl.x + hr.x) / 2;
    const cy = Math.min(hl.y, hr.y) - 17;
    for (let i = 0; i < 5; i++) {
      const k = c.spring < 0 ? -1 : c.spring * 1.8 - i * 0.2;
      const on = k > 0 && k < 1;
      const q = on ? k : 0;
      F['arcX' + i] = (1 - q) * (1 - q) * hl.x + 2 * (1 - q) * q * cx + q * q * hr.x;
      F['arcY' + i] = (1 - q) * (1 - q) * hl.y + 2 * (1 - q) * q * cy + q * q * hr.y;
      F['arcDeg' + i] = -60 + 120 * q;
      F['arcO' + i] = on ? 1 : 0;
    }
    F.deckX = hl.x;
    F.deckY = hl.y - 1.4;
  }

  // Hero pose: a cape from the shoulders, its hem fluttering to one side.
  if (P.cape !== undefined) {
    const a = Math.sin(P.cape * 3);
    const b = Math.sin(P.cape * 4.3 + 1);
    F.cape = shapePath(
      [
        ['M', 24.5, 31.8],
        ['L', 35.5, 31.8],
        ['Q', 39, 42, 39.5 + 2 * a, 55],
        ['Q', 34.5, 53 + b, 30 + a, 56.4 + b],
        ['Q', 25.5, 53 - b, 20.5 - 1.5 * a, 55],
        ['Q', 21, 42, 24.5, 31.8],
        ['Z'],
      ],
      B
    );
  }

  // Power construct: a hammer held out from the ring hand, and the shockwave where it hits.
  if (P.construct) {
    const c = P.construct;
    F.constructX = hands[1]!.x;
    F.constructY = hands[1]!.y;
    F.constructDeg = c.deg;
    F.constructO = c.o;
    // How far below its place it still is while rising out of the ground (drawn clipped at ground).
    F.constructRise = c.rise * 55;
    F.emergeO = c.o > 0 && c.rise > 0.02 ? c.rise : 0;
    F.rippleR = c.rippleR;
    F.rippleO = c.rippleO;
  }

  // Shield throw: in the hand, or out on its arc.
  if (P.shield) {
    const sh = P.shield;
    F.shieldX = sh.held ? hands[1]!.x + 1.5 : sh.x;
    F.shieldY = sh.held ? hands[1]!.y : sh.y;
    // Spinning flat in flight reads as squashing side to side; held, it faces front.
    F.shieldScale = sh.held ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(sh.spin));
  }

  // Thunder strike: a jagged bolt from the sky down to the hammer head, new shape each flash.
  if (P.thunder) {
    const h = hands[1]!;
    const e = B(elbowR.x, elbowR.y);
    const len = Math.hypot(h.x - e.x, h.y - e.y) || 1;
    const top = { x: h.x + ((h.x - e.x) / len) * 8, y: h.y + ((h.y - e.y) / len) * 8 };
    F.thunderBolt = P.thunder.bolt;
    F.boltX = top.x;
    F.boltY = top.y;
    if (P.thunder.bolt) {
      let d = 'M' + f(top.x + 6) + ' -4';
      for (let i = 1; i < 6; i++) {
        const k = i / 6;
        d += 'L' + f(mix(top.x + 6, top.x, k) + (hash01(P.thunder.seed * 7 + i) - 0.5) * 6) + ' ' + f(mix(-4, top.y, k));
      }
      F.bolt = d + 'L' + f(top.x) + ' ' + f(top.y);
    }
  }

  // Claws: drawn as fixed blades along each forearm, stretched by how far they're out.
  if (P.claws !== undefined) F.clawExt = P.claws;
  if (P.clawFx) {
    const c = B(30, 38);
    F.cfxX = c.x;
    F.cfxY = c.y;
    F.cfxSnikt = P.clawFx.snikt;
    F.cfxN = P.clawFx.swings.length;
    P.clawFx.swings.forEach((s, i) => {
      F['cfxV' + i] = s.v;
      F['cfxL' + i] = s.lam;
      let d = '';
      for (let k = 0; k < s.pts.length; k += 2) {
        const q = B(s.pts[k], s.pts[k + 1]);
        d += f(q.x) + ' ' + f(q.y) + ' ';
      }
      F['cfxP' + i] = d;
    });
  }

  // Spell circle: centred in front of the chest between the hands, turning slowly.
  if (P.spell !== undefined) {
    const c = B(30, 39.5);
    F.spellX = c.x;
    F.spellY = c.y;
    F.spellDeg = t * 40;
    F.spellO = P.spell;
  }

  // Speedster: three small zigzags of lightning around the body, jumping about every flash.
  if (P.sparks !== undefined) {
    let d = '';
    for (let i = 0; i < 3; i++) {
      const n = P.sparks * 3 + i;
      const x = 14 + 32 * hash01(n);
      const y = 20 + 34 * hash01(n + 101);
      d += 'M' + f(x) + ' ' + f(y) + 'l2 -2l-1 3l3 -2';
    }
    F.sparks = d;
  }

  if (power) powerFrame(F, power, powerPhase(power, t), t, B);

  // ---------- Pets (only the ones this player has) ----------
  const S = (hz: number, sd: number) => Math.sin(TAU * (hz * t + sd));
  let catCount = 0;
  let hasDog = false;
  let hasHorse = false;
  for (let i = 0; i < look.pets.length; i++) {
    const p = look.pets[i]!;
    if (p === 'horse') hasHorse = true;
    else if (p === 'browndog' || p === 'goldendog' || p === 'bwdog' || p === 'blackdog') hasDog = true;
    else if (p !== 'bird' && p !== 'bluebird' && p !== 'macaw' && p !== 'canary' && p !== 'cockatoo') catCount++;
  }
  // Shoulder bird (any pet left over): bobs on the shoulder, blinks, and now and then flaps its wing.
  if (catCount + (hasDog ? 1 : 0) + (hasHorse ? 1 : 0) < look.pets.length) {
    const sd = seed + 0.19;
    F.birdBob = 0.35 * S(1.1, sd);
    F.birdEye = blink(t, sd + 0.8);
    const u = ((t + sd * 4) % 4) / 4;
    F.birdFlap = u > 0.85 ? Math.abs(Math.sin(((u - 0.85) / 0.15) * Math.PI * 3)) : 0;
  }
  // Small pets (up to two slots): tail sway (a bunny's ears, a hamster's cheeks) and blink.
  for (let i = 0; i < catCount; i++) {
    const sd = seed + 0.37 * (i + 1);
    const sway = S(0.45, sd);
    F['petSway' + i] = sway;
    F['catTail' + i] = 'M3.8 -1.4Q9 -1.6 ' + f(8.6 + 1.6 * sway) + ' -7.2';
    const open = blink(t, sd + 0.4);
    F['catEye' + i] = 1.15 * open;
    F['catPupil' + i] = 0.95 * open;
  }
  // Dog: fast tail wag, panting tongue, blink.
  if (hasDog) {
    const sd = seed + 0.71;
    const wag = S(2.4, sd);
    F.dogTail = 'M4.4 -2Q8.6 -3 ' + f(8.8 + 2.2 * wag) + ' -8';
    const pant = (S(1.8, sd) + 1) / 2;
    F.dogTongueRy = 1 + 0.5 * pant;
    F.dogTongueCy = -12.2 + 0.4 * pant;
    F.dogEye = 0.8 * blink(t, sd + 1.3);
  }
  // Horse: tail swish, grazing nod about the base of the neck, occasional front-hoof lift.
  if (hasHorse) {
    const sd = seed + 0.53;
    const swish = S(0.7, sd);
    F.horseTail = 'M8.4 -15.4Q' + f(11.6 + 1.3 * swish) + ' -12 ' + f(10.6 + 1.8 * swish) + ' -5';
    const graze = (S(0.18, sd) + 1) / 2;
    const nod = ((-2 + 9 * graze * graze) * Math.PI) / 180;
    const N = (x: number, y: number) => rot({ x, y }, HORSE_NECK_PIVOT, nod);
    F.horseHead = shapePath(HORSE_NECK_HEAD, N);
    F.horseMane = shapePath(HORSE_MANE, N);
    F.horseForelock = shapePath(HORSE_FORELOCK, N);
    F.horseEar = shapePath(HORSE_EAR, N);
    const eye = N(HORSE_EYE.x, HORSE_EYE.y);
    const nostril = N(HORSE_NOSTRIL.x, HORSE_NOSTRIL.y);
    F.horseEyeX = eye.x;
    F.horseEyeY = eye.y;
    F.horseNostrilX = nostril.x;
    F.horseNostrilY = nostril.y;
    const u = ((t + sd * 5) % 5) / 5;
    const lift = u > 0.9 ? Math.sin(((u - 0.9) / 0.1) * Math.PI) * 1.6 : 0;
    F.horseFrontLeg = 'M-5.8 ' + f(-9.6 - lift) + 'L-6 ' + f(-0.7 - lift);
    F.horseFrontHoof = -1 - lift;
  }
  return F;
}
