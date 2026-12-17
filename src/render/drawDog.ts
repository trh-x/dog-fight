import type * as Phaser from 'phaser';
import { currentMove, isUnderground } from '../sim/combat';
import type { FighterState, MoveDef } from '../sim/types';

type G = Phaser.GameObjects.Graphics;

/**
 * Placeholder art: dogs built from circles and thick lines.
 * Local coordinates have the feet at (0, 0), x pointing forwards and y pointing down.
 */
interface Look {
  fur: number;
  shade: number;
  light: number;
  outline: number;
  collar: number;
  hip: number;
  shoulder: number;
  bodyW: number;
  limb: number;
  paw: number;
  headY: number;
  headR: number;
  face: 'curly' | 'jowly' | 'long' | 'collie' | 'cat';
  /** How far the mouth is from the middle of the head, if not worked out from its size. */
  muzzle?: number;
}

const LOOKS: Record<string, Look> = {
  cockapoo: {
    fur: 0xd9974f, shade: 0xb87735, light: 0xf2c98f, outline: 0x4a2b14, collar: 0x2f9fd8,
    hip: 38, shoulder: 70, bodyW: 40, limb: 13, paw: 9, headY: 98, headR: 23, face: 'curly',
  },
  bulldog: {
    fur: 0xe9e2d6, shade: 0xb9855a, light: 0xffffff, outline: 0x3b2a24, collar: 0xd23b3b,
    hip: 34, shoulder: 76, bodyW: 76, limb: 19, paw: 13, headY: 102, headR: 31, face: 'jowly',
  },
  dachshund: {
    fur: 0x7a3f22, shade: 0x55290f, light: 0xe8a765, outline: 0x2a140a, collar: 0x54c25a,
    hip: 24, shoulder: 66, bodyW: 34, limb: 11, paw: 8, headY: 88, headR: 17, face: 'long', muzzle: 36,
  },
  collie: {
    fur: 0x33333d, shade: 0x22222a, light: 0xffffff, outline: 0x0e0e14, collar: 0xff9f2e,
    hip: 38, shoulder: 72, bodyW: 40, limb: 12, paw: 9, headY: 102, headR: 19, face: 'collie', muzzle: 30,
  },
  cat: {
    fur: 0xa3abb8, shade: 0x5f6876, light: 0xf6f2ec, outline: 0x2a2e37, collar: 0xe8558f,
    hip: 36, shoulder: 68, bodyW: 36, limb: 11, paw: 8, headY: 95, headR: 22, face: 'cat', muzzle: 22,
  },
};

export type ThrowStyle = 'shake' | 'dig' | 'tug' | 'sit' | 'burrito' | 'slide' | 'roundUp' | 'tailSpin' | 'bellyTrap' | 'scratch' | 'shove' | 'overhead' | 'slam';

/** Fighters without an entry get a plain shove and overhead toss. */
const THROW_STYLES: Record<string, { forward: ThrowStyle; back: ThrowStyle }> = {
  cockapoo: { forward: 'shake', back: 'dig' },
  bulldog: { forward: 'tug', back: 'sit' },
  dachshund: { forward: 'burrito', back: 'slide' },
  collie: { forward: 'roundUp', back: 'tailSpin' },
  cat: { forward: 'bellyTrap', back: 'scratch' },
};

/** How a throw is acted out. Only affects drawing. */
export function throwStyle(f: FighterState): ThrowStyle {
  const grab = currentMove(f)?.grab;
  if (!grab?.breakable) return 'slam';
  const { forward, back } = THROW_STYLES[f.def] ?? { forward: 'shove', back: 'overhead' };
  return grab.back ? back : forward;
}

/** The chew-toy shake, from -1 to 1, easing in once the teeth have a grip. */
export const shakeSwing = (frame: number) => Math.sin(frame * 0.72) * Math.min(1, frame / 6);
/** When a digging throw starts pulling the victim under. Until then it can be broken. */
export const DIG_PULL_FRAME = 10;

/** Heaving back and forth on the rope, from -1 to 1. */
export const tugSwing = (frame: number) => Math.sin(frame * 0.55);
/** Beats of the sitting throw: toss them over, they land, hop up, and down comes the bum. */
export const SIT = { toss: 10, land: 19, hop: 17, plonk: 27 };
/** When a burrito is fully rolled, and when it gets tipped over and kicked. */
export const BURRITO = { start: 10, rolled: 24, tip: 27 };
/** When the victim gets on the sausage slide. */
export const SLIDE_START = 10;
/** Running rings round someone: when it starts, when it stops, and how many times. */
export const ROUND_UP = { start: 10, stop: 37, laps: 2 };
/** Swinging someone by the tail. It ends on a half turn, so they leave backwards. */
export const TAIL_SPIN = { start: 10, turns: 1.5 };
/** How far round the swing is, in radians. 0 is straight ahead. */
export const tailSpinAngle = (frame: number, hold: number) =>
  Math.min(1, Math.max(0, (frame - TAIL_SPIN.start) / (hold - TAIL_SPIN.start))) ** 1.3 * TAIL_SPIN.turns * Math.PI * 2;
/** Beats of the belly trap: roll over and look sweet, then all four feet at once. */
export const BELLY_TRAP = { rolled: 9, snap: 19 };
/**
 * Knock It Off: the mug appears on the fence, she slides it to the edge, then lifts her paw off and
 * watches it rock while she considers it. The move's startup is the last push, when the simulation lets it go.
 */
export const KNOCK = { appear: 4, push: [3, 9], teeter: 9 };
/** How far ahead of her the mug is on the fence, and how far it's tipped, before it falls. */
export function mugOnFence(frame: number): { ahead: number; tilt: number } {
  const [from, to] = KNOCK.push;
  const t = Math.min(1, Math.max(0, (frame - from) / (to - from)));
  const ahead = 52 + (t * t * (3 - 2 * t)) * 15; // Eased, so it doesn't jerk at either end.
  if (frame < KNOCK.teeter) return { ahead, tilt: 0 };
  // Rocking on the edge, a little further over each time.
  const rocking = frame - KNOCK.teeter;
  return { ahead, tilt: 0.12 + rocking * 0.025 + Math.sin(rocking * 1.1) * 0.13 };
}
export const MUG_SIZE = 1.3;
/** Beats of the scratching post: when the claws start, and when she hops over. */
export const SCRATCH = { start: 6, hop: 26 };
/** Beats of the slam: a few bonks with the rubber chicken, rear up, then one big whack. */
export const SLAM = { bonks: [8, 15, 22], rear: 26, swing: 30, impact: 33 };
/** How far into a bonk the chicken is, from 0 (raised) to 1 (landed). */
export const bonkForce = (frame: number) =>
  Math.max(0, ...SLAM.bonks.map((b) => (frame === b - 1 ? 0.45 : frame < b ? 0 : 1 - (frame - b) / 5)));
/** The angle the chicken is held at: 0 is straight ahead, positive is up. */
function chickenAngle(frame: number): number {
  if (frame >= SLAM.impact) return -0.75;
  if (frame >= SLAM.swing) return 2 - ((frame - SLAM.swing) / (SLAM.impact - SLAM.swing)) * 2.75;
  if (frame >= SLAM.rear) return 1.1 + ((frame - SLAM.rear) / (SLAM.swing - SLAM.rear)) * 0.9;
  return 1.1 - bonkForce(frame) * 1.95;
}
const isSitting = (f: FighterState) =>
  f.action === 'throw' && throwStyle(f) === 'sit' && f.frame >= SIT.plonk;

export interface Point {
  x: number;
  /** Height above the feet. */
  h: number;
}

/** The height of the body's middle, which drops to the floor as the dog tips over. */
function middleHeight(look: Look, rot: number): number {
  const tip = Math.min(1, Math.abs(rot) / (Math.PI / 2));
  const mid = look.headY * 0.5;
  return mid + (look.bodyW * 0.5 + 4 - mid) * tip;
}

/** Where a point on an upright dog ends up once its whole body is rotated. */
function rotatedPoint(look: Look, rot: number, x: number, h: number): Point {
  const up = h - look.headY * 0.5;
  return {
    x: x * Math.cos(rot) + up * Math.sin(rot),
    h: middleHeight(look, rot) + up * Math.cos(rot) - x * Math.sin(rot),
  };
}

/** The back of the neck, relative to the feet, with x towards the way the dog faces. */
export function scruffOffset(def: string, rot: number): Point {
  const look = lookFor(def);
  return rotatedPoint(look, rot, -look.bodyW * 0.36, look.shoulder + 10);
}

/** Colours for P2 when both players pick the same dog. */
const ALT_COLOURS: Record<string, Partial<Look>> = {
  cockapoo: { fur: 0x5b5460, shade: 0x3d3743, light: 0xb9b0bd, outline: 0x1f1a24, collar: 0xe86aa6 },
  bulldog: { fur: 0xc98d4e, shade: 0x7d4a26, light: 0xf4dcb4, collar: 0x3a6fd8 },
  dachshund: { fur: 0x3f3a44, shade: 0x28232d, light: 0xd98a4a, outline: 0x141118, collar: 0xe85f3a },
  collie: { fur: 0xa65c33, shade: 0x7c4022, outline: 0x3a1c0e, collar: 0x35b5a8 },
  cat: { fur: 0xeb9a52, shade: 0xb4602a, outline: 0x43220f, collar: 0x3f8fe0 },
};

function lookFor(def: string, alt = false): Look {
  const look = LOOKS[def] ?? LOOKS.cockapoo;
  return alt ? { ...look, ...ALT_COLOURS[def] } : look;
}

/** Joint targets. y values here are heights above the feet. */
export interface Pose {
  rot: number;
  sink: number;
  lean: number;
  headX: number;
  headY: number;
  handFX: number;
  handFY: number;
  handBX: number;
  handBY: number;
  footFX: number;
  footFY: number;
  footBX: number;
  footBY: number;
  /** Extra body length, beyond the usual hip to shoulder. */
  stretch: number;
  /** Turns the head against the body, to look ahead while on all fours. */
  headRot: number;
  /** How far up a blanket is wrapped, from 0 to 1. */
  wrap: number;
}

function poseFor(f: FighterState, look: Look, time: number): Pose {
  const w = look.bodyW;
  const s = look.shoulder;
  const breathe = Math.sin(time / 220) * 1.5;
  const p: Pose = {
    rot: 0, sink: breathe, lean: 3, headX: 4, headY: 0,
    handFX: w * 0.5 + 16, handFY: s + 4 + breathe, handBX: w * 0.3 + 10, handBY: s - 8 - breathe,
    footFX: w * 0.38, footFY: 0, footBX: -w * 0.38, footBY: 0,
    stretch: 0, headRot: 0, wrap: 0,
  };
  // Guard low enough to keep the bulldog's underbite on show.
  if (look.face === 'jowly') p.handFY -= 20;
  const set = (over: Partial<Pose>) => Object.assign(p, over);
  // On all fours: in this rotated frame +x is down and height is forwards.
  const allFours = (extend = 0, run = 0) =>
    set({
      rot: 1.54, headRot: -1.54, stretch: 16 + extend, sink: 0, lean: 0, headX: -13, headY: 0,
      handFX: 23, handFY: s + 16 + extend + run, handBX: 23, handBY: s + 4 + extend - run,
      footFX: 23, footFY: 12 - run, footBX: 23, footBY: run,
    });

  /** The cat's own attacks. Returns false to use the shared ones. */
  const poseCat = (): boolean => {
    const m = currentMove(f)!;
    const windup = f.frame < m.startup * 0.6;
    const out = !windup && f.frame < m.startup + m.active + 3;
    const reach = m.hitbox.x + m.hitbox.w;
    switch (f.move) {
      case 'heavy':
        // Both paws up, then raked down.
        if (windup) set({ lean: -6, stretch: 6, handFX: 12, handFY: s + 42, handBX: 4, handBY: s + 40 });
        else if (out) set({ lean: 18, headX: 6, handFX: reach, handFY: 66, handBX: reach - 8, handBY: 48, footFX: w * 0.8, footBX: -w * 0.6 });
        return true;
      case 'crouchLight':
        set({ sink: 34, lean: 8, headX: 8, headY: -4, footFX: 14, footBX: -16, handFX: out ? reach : 8, handFY: out ? 12 : 26, handBX: 12, handBY: 8 });
        return true;
      case 'crouchHeavy':
        // Straight through their legs.
        allFours(out ? 14 : -8, out ? Math.sin(f.frame * 1.1) * 16 : 0);
        return true;
      case 'special':
        if (f.frame < m.startup) {
          // Chest down, bottom up, wiggling.
          allFours(-12);
          set({ rot: 1.72, headRot: -1.7, footFY: 12 + Math.sin(f.frame * 1.6) * 9, footBY: -Math.sin(f.frame * 1.6) * 9 });
        } else set({ rot: 1.15, headRot: -1.0, stretch: 10, handFX: 6, handFY: s + 46, handBX: -4, handBY: s + 40, footFX: -6, footFY: -14, footBX: -14, footBY: -18 });
        return true;
      case 'backSpecial':
        // Up on her toes, one paw on the mug, sliding it along. Then the push, and back down.
        if (f.frame < m.startup) {
          const { ahead } = mugOnFence(f.frame);
          // Paw lifted off to watch it rock, then back for the last push.
          const off = f.frame >= KNOCK.teeter && f.frame < m.startup - 2;
          set({ stretch: 10, lean: off ? 0 : 4, headX: 2, headY: 2, handFX: ahead - (off ? 26 : 14), handFY: off ? 128 : 120, handBX: 12, handBY: s - 14 });
        } else if (f.frame < m.startup + 6) set({ stretch: 10, lean: 10, headX: 4, handFX: 76, handFY: 116, handBX: 12, handBY: s - 14 });
        return true;
      case 'downSpecial':
        // Arched, puffed up, and on tiptoe.
        if (out) set({ sink: -14, stretch: 10, lean: 0, headX: 12, headY: -6, handFX: 34, handFY: s + 34, handBX: -30, handBY: s + 34, footFX: 18, footBX: -18 });
        else if (windup) set({ sink: 14 });
        return true;
      case 'airHeavy':
        set({ rot: -0.75, footFX: out ? 40 : 14, footFY: out ? 2 : 16, footBX: out ? 34 : 8, footBY: out ? -10 : 8, handFX: 20, handFY: s + 12, handBX: 10, handBY: s + 4 });
        return true;
    }
    return false;
  };

  /** The Border Collie's own attacks. Returns false to use the shared ones. */
  const poseCollie = (): boolean => {
    const m = currentMove(f)!;
    const windup = f.frame < m.startup * 0.6;
    const out = !windup && f.frame < m.startup + m.active + 3;
    switch (f.move) {
      case 'heavy':
        if (windup) set({ lean: -8, sink: 4, handFX: -6, handFY: s + 30 });
        else if (out) set({ lean: 18, headX: 4, headY: 2, sink: -4, handFX: m.hitbox.x + m.hitbox.w, handFY: 98, handBX: -20, handBY: s - 20, footFX: w * 0.7, footBX: -w * 0.6 });
        return true;
      case 'crouchLight':
        allFours(out ? 22 : -8);
        return true;
      case 'crouchHeavy':
        // Flat to the grass, creeping up on them.
        allFours(out ? 26 : -8, out ? Math.sin(f.frame * 1.1) * 12 : 0);
        set({ footFX: 20, footBX: 20 });
        return true;
      case 'special':
        // Stock still, head low and forward, one paw lifted.
        if (f.frame < m.startup + m.active + 8)
          set({ rot: 0.12, lean: 16, headX: 12, headY: 4, sink: windup ? 8 : 2, handFX: 34, handFY: s - 30, handBX: 14, handBY: s - 38, footFX: w * 0.55, footBX: -w * 0.8 });
        return true;
      case 'backSpecial':
        if (f.frame < m.startup - 3) allFours(8, Math.sin(f.frame * 1.1) * 18);
        else if (out) set({ lean: 18, headX: 20, headY: -20, sink: 8, handFX: 30, handFY: s - 26, handBX: 18, handBY: s - 34, footFX: w * 0.7, footBX: -w * 0.8 });
        return true;
      case 'downSpecial':
        if (f.frame < m.startup) set({ sink: 24, handFY: 30 });
        else set({ handFX: 18, handFY: s + 34, handBX: 8, handBY: s + 30, footFX: 34, footFY: 4, footBX: 22, footBY: 0 });
        return true;
      case 'airHeavy':
        set({ rot: 0.95, headRot: -0.35, handFX: 10, handFY: s + 42, handBX: 2, handBY: s + 38, footFX: -8, footFY: -6, footBX: -14, footBY: -2 });
        return true;
    }
    return false;
  };

  switch (f.action) {
    case 'walkForward':
    case 'walkBack': {
      const c = f.frame * 0.28 * (f.action === 'walkBack' ? -1 : 1);
      set({
        footFX: Math.cos(c) * w * 0.45, footFY: Math.max(0, -Math.sin(c)) * 10,
        footBX: -Math.cos(c) * w * 0.45, footBY: Math.max(0, Math.sin(c)) * 10,
        sink: Math.abs(Math.sin(c)) * 3,
      });
      break;
    }
    case 'crouch':
      if (look.face === 'cat') {
        // A loaf, more or less.
        set({ sink: 34, lean: 6, headX: 10, headY: -4, footFX: w * 0.5, footBX: -w * 0.4, handFX: 22, handFY: 8, handBX: 14, handBY: 8 });
        break;
      }
      if (look.face === 'long') {
        allFours();
        break;
      }
      set({ sink: look.headY * 0.36, headY: -look.headY * 0.1, footFX: w * 0.55, footBX: -w * 0.55, handFY: s * 0.75, handBY: s * 0.65 });
      break;
    case 'land':
      set({ sink: 14 });
      break;
    case 'jump':
      set({ footFX: w * 0.4, footFY: 18, footBX: -w * 0.2, footBY: 10, handFY: s + 22, handBY: s + 14 });
      break;
    case 'dash':
      if (look.face === 'long') {
        allFours(6, Math.sin(f.frame * 0.9) * 16);
        break;
      }
      // Down on all fours for a proper run.
      set({
        rot: 0.9, sink: 10, lean: 8, headY: -4, headX: 2,
        handFX: 18 + Math.sin(f.frame * 0.9) * 22, handFY: s + 22, handBX: 18 - Math.sin(f.frame * 0.9) * 22, handBY: s + 14,
        footFX: Math.sin(f.frame * 0.9) * 20, footBX: -Math.sin(f.frame * 0.9) * 20,
      });
      break;
    case 'backdash':
      set({ rot: -0.22, footFX: w * 0.7, footFY: 12, handFX: w * 0.7 });
      break;
    case 'blockstun':
      set({ lean: -7, headX: -6, sink: 6, handFX: w * 0.5 + 8, handFY: look.headY + 4, handBX: w * 0.5 + 4, handBY: s });
      break;
    case 'herded': {
      // Trotting off like a sheep. Drawn facing the way they're going.
      const c = f.frame * 0.55;
      set({
        lean: 8, headX: 6, headY: 3, sink: 4 + Math.abs(Math.sin(c)) * 4,
        footFX: Math.cos(c) * w * 0.5, footFY: Math.max(0, -Math.sin(c)) * 14,
        footBX: -Math.cos(c) * w * 0.5, footBY: Math.max(0, Math.sin(c)) * 14,
        handFX: w * 0.4 + 8, handFY: s - 12, handBX: w * 0.4, handBY: s - 18,
      });
      break;
    }
    case 'hitstun':
      set({ rot: -0.25, lean: -10, headX: -14, headY: 4, handFX: w * 0.8, handFY: s + 18, handBX: w * 0.6, handBY: s + 4 });
      break;
    case 'grabbed':
      set({ rot: -1.3 + Math.sin(time / 40) * 0.12, handFX: 30, handFY: s + 25, handBX: 10, handBY: s + 30, footFX: 20, footFY: 10 });
      break;
    case 'knockdown':
    case 'ko':
      if (landsOnFeet(f)) {
        // Rights herself on the way down, then lands neatly on all fours.
        if (f.y > 0) set({ rot: f.vy > 0 ? -0.9 : 0.5, handFX: 26, handFY: s - 20, handBX: 12, handBY: s - 24, footFX: 22, footFY: 6, footBX: -20, footBY: 4 });
        else set({ rot: 0.5, sink: 18, lean: 8, handFX: 34, handFY: s - 30, handBX: 24, handBY: s - 34, footFX: 4, footBX: -12 });
        break;
      }
      set({ rot: f.y > 0 ? -1.1 : -Math.PI / 2, handFX: 24, handFY: s + 12, handBX: 20, handBY: s - 14, footFX: w * 0.5, footFY: 6, footBX: 0, footBY: 2 });
      break;
    case 'win': {
      const hop = Math.abs(Math.sin(f.frame * 0.13));
      set({ sink: 8 - hop * 16, footFY: hop * 8, footBY: hop * 8, handFX: w * 0.5 + 10, handFY: look.headY + 26, handBX: -w * 0.5 - 8, handBY: look.headY + 26, headY: 4 });
      break;
    }
    case 'throw': {
      const grab = currentMove(f)!.grab!;
      const held = f.frame < grab.hold;
      const style = throwStyle(f);
      if (style === 'shake') {
        const swing = shakeSwing(f.frame);
        set(held
          ? { lean: 8 + swing * 7, headX: 8 + swing * 13, headY: 2 - swing * 7, sink: 5, handFX: 20, handFY: s - 24, handBX: 4, handBY: s - 26, footFX: w * 0.7, footBX: -w * 0.65 }
          : { lean: 18, headX: 20, headY: -8, sink: 4, handFX: 8, handFY: s - 28, handBX: -w * 0.7, handBY: s - 8, footFX: w * 0.8 });
        break;
      }
      if (style === 'burrito') {
        // Paws going round and round, then a shove to send the parcel rolling.
        const spin = f.frame * 0.9;
        if (f.frame < BURRITO.tip)
          set({ lean: 8, headX: 6, handFX: 34 + Math.cos(spin) * 9, handFY: s - 12 + Math.sin(spin) * 16, handBX: 34 - Math.cos(spin) * 9, handBY: s - 16 - Math.sin(spin) * 16, footFX: w * 0.6 });
        else if (held) set({ lean: -8, sink: 10, handFX: 16, handFY: s - 18, handBX: 10, handBY: s - 22 });
        else set({ lean: 16, headX: 8, handFX: 50, handFY: 34, handBX: 44, handBY: 26, footFX: w * 0.8 });
        break;
      }
      if (style === 'slide') {
        if (f.frame < SLIDE_START - 2) set({ lean: 8, headX: 10, handFX: 34, handFY: s - 6, handBX: 30, handBY: s - 16 });
        else allFours(34);
        break;
      }
      if (style === 'roundUp') {
        if (f.frame < ROUND_UP.start) set({ lean: 10, headX: 12, handFX: 34, handFY: s - 10, handBX: 30, handBY: s - 20 });
        else if (f.frame < ROUND_UP.stop) allFours(8, Math.sin(f.frame * 1.1) * 18);
        else set({ lean: 20, headX: 16, headY: -10, handFX: 44, handFY: s - 4, handBX: 38, handBY: s - 16, footFX: w * 0.75, footBX: -w * 0.6 });
        break;
      }
      if (style === 'bellyTrap') {
        // On her back. In this rotated frame +x is up and height points behind her.
        const kick = Math.sin(f.frame * 1.5) * 16;
        if (f.frame < 4) set({ lean: 6, headX: 4 });
        else if (f.frame < BELLY_TRAP.snap)
          set({ rot: -1.5, headRot: 0.9, headX: 10, handFX: 34, handFY: s + 4, handBX: 30, handBY: s - 12, footFX: 30, footFY: 18, footBX: 26, footBY: 4 });
        else if (held)
          set({ rot: -1.5, headRot: 1.1, headX: 16, handFX: 46, handFY: 34, handBX: 42, handBY: 24, footFX: 46 + kick, footFY: -22 - kick * 0.5, footBX: 46 - kick, footBY: -18 + kick * 0.5 });
        else set({ rot: -0.9, footFX: 54, footFY: 20, footBX: 46, footBY: 10, handFX: 14, handFY: s - 20 });
        break;
      }
      if (style === 'scratch') {
        // One paw up, one paw down, and stretch.
        const rake = Math.sin(f.frame * 0.85) * 24;
        if (f.frame < SCRATCH.hop) set({ lean: 10, headX: 2, headY: 4, stretch: 8, sink: 0, handFX: 46, handFY: s + 2 + rake, handBX: 42, handBY: s + 2 - rake, footFX: 8, footBX: -18 });
        else if (held) set({ rot: 0.5, handFX: 30, handFY: s + 12, handBX: 20, handBY: s + 4, footFX: -8, footFY: 0, footBX: -20, footBY: -4 });
        else set({ sink: 8, lean: 4, headY: 4 });
        break;
      }
      if (style === 'tailSpin') {
        // Leaning back against the weight, teeth round the tail.
        set(held
          ? { rot: -0.2, lean: -4, headX: 10, headY: -12, sink: 8, handFX: 14, handFY: s - 26, handBX: 2, handBY: s - 28, footFX: w * 0.5, footBX: -w * 0.35 }
          : { lean: 12, headX: 12, headY: -4, handFX: 12, handFY: s - 26, footFX: w * 0.7 });
        break;
      }
      if (style === 'tug') {
        const swing = tugSwing(f.frame);
        set(held
          ? { rot: -0.14, lean: -6 - swing * 8, headX: 8 - swing * 4, headY: -8, sink: 9, handFX: w * 0.35, handFY: s - 30, handBX: w * 0.15, handBY: s - 34, footFX: w * 0.75, footBX: -w * 0.3 }
          : { lean: 14, headX: 12, headY: -4, handFX: w * 0.5, handFY: s - 20, footFX: w * 0.6 });
        break;
      }
      if (style === 'sit') {
        if (f.frame < SIT.toss) set({ lean: 10, headX: 10, headY: -4, sink: 6, handFX: w * 0.4, handFY: s - 24 });
        else if (f.frame < SIT.hop) set({ lean: -14, headX: -14, headY: 8, handFX: w * 0.5, handFY: s + 12, footFX: w * 0.6 });
        else if (f.frame < SIT.plonk) set({ rot: -0.1, footFX: w * 0.75, footFY: 20, footBX: w * 0.5, footBY: 16, handFX: w * 0.6, handFY: s + 26, handBX: -w * 0.5, handBY: s + 26 });
        else if (held) set({ sink: 24 + Math.sin(f.frame * 1.3) * 3, lean: -2, footFX: w * 0.85, footFY: 4, footBX: w * 0.55, footBY: 4, handFX: w * 0.5, handFY: 30, handBX: w * 0.3, handBY: 26 });
        break;
      }
      if (style === 'dig') {
        // On all fours, so in this rotated frame +x is down and height is forwards.
        const scrabble = f.frame < DIG_PULL_FRAME ? 0 : Math.sin(f.frame * 1.1) * 24;
        set(held
          ? { rot: 1.2, sink: 0, lean: 4, headX: 2, headY: -2, handFX: 36, handFY: s + 6 + scrabble, handBX: 30, handBY: s - 4 - scrabble, footFX: 26, footBX: 14 }
          : { rot: 1.35, sink: 0, lean: 2, headX: -4, headY: 2, handFX: 34, handFY: s + 2, handBX: 28, handBY: s - 8, footFX: -2, footFY: -26, footBX: 12, footBY: -14 });
        break;
      }
      if (grab.back) {
        // Arms carry the victim up and over, ending behind.
        const a = Math.PI * Math.min(1, f.frame / grab.hold);
        const armX = Math.cos(a) * (w * 0.5 + 20);
        const armY = s + Math.sin(a) * 42;
        set({ lean: 6 - (a / Math.PI) * 22, headX: 4 - (a / Math.PI) * 10, handFX: armX, handFY: armY, handBX: armX - 6, handBY: armY - 10, footFX: w * 0.55 });
        break;
      }
      if (grab.breakable) {
        // Haul them in, then shove.
        set(held
          ? { lean: -8, headX: -2, sink: 5, handFX: w * 0.5 + 14, handFY: s + 4, handBX: w * 0.5 + 8, handBY: s - 14, footBX: -w * 0.6 }
          : { lean: 18, headX: 10, handFX: w * 0.5 + 40, handFY: s + 6, handBX: w * 0.5 + 34, handBY: s - 8, footFX: w * 0.75 });
        break;
      }
      // Slam: one paw pins them down while the jaws swing the chicken.
      const bonk = bonkForce(f.frame);
      const paws = { handFX: w * 0.5 + 14, handFY: 36, handBX: -w * 0.35, handBY: s - 34, footFX: w * 0.55, footBX: -w * 0.5 };
      if (f.frame < SLAM.rear) set({ ...paws, lean: 2 + bonk * 8, headX: 2 + bonk * 8, headY: 5 - bonk * 13, sink: 3 + bonk * 4 });
      else if (f.frame < SLAM.swing) set({ ...paws, lean: -14, headX: -14, headY: 16, sink: -4 });
      else if (held) set({ ...paws, lean: 18, headX: 14, headY: -14, sink: 10, footFX: w * 0.6 });
      else set({ ...paws, lean: 8, headX: 4 });
      break;
    }
    case 'attack': {
      const m = currentMove(f)!;
      const windup = f.frame < m.startup * 0.6;
      const out = !windup && f.frame < m.startup + m.active + 3;
      const reach = m.hitbox.x + m.hitbox.w;
      const height = m.hitbox.y + m.hitbox.h / 2;
      if (look.face === 'long' && f.move !== 'airLight') {
        switch (f.move) {
          case 'light':
            set(out ? { lean: 16, headX: 12, headY: -8, handFX: 12, handFY: s - 20 } : { lean: -6, headX: -4 });
            break;
          case 'heavy':
            // Falls forwards like a log, nose first.
            if (windup) set({ rot: -0.25, stretch: 6, handFX: 0, handFY: s + 26, handBX: -4, handBY: s + 22 });
            else if (out) set({ rot: 0.95, stretch: 14, headRot: -0.75, lean: 0, headX: 0, footFX: 14, footBX: 4, handFX: 8, handFY: s - 26, handBX: -2, handBY: s - 26 });
            break;
          case 'crouchLight':
            allFours(out ? 14 : -10);
            break;
          case 'crouchHeavy':
            allFours(out ? 38 : -12);
            break;
          case 'airHeavy':
            allFours(10);
            set({ rot: 1.5, headRot: -1.3, handFX: 12, handFY: s + 44, handBX: 10, handBY: s + 36, footFX: 8, footFY: -16, footBX: 8, footBY: -22 });
            break;
          case 'special':
            // Flat on his back with his legs in the air, until someone falls for it.
            if (f.hasHit) set({ rot: 0.35, stretch: 18, lean: 12, headX: 10, headRot: -0.3, handFX: 36, handFY: s + 4, handBX: 30, handBY: s - 10, footFX: 22, footBX: -20 });
            else if (f.frame < m.startup + m.active)
              set({ rot: -1.54, stretch: 10, headX: -2, handFX: 36, handFY: s + 6, handBX: 33, handBY: s - 8, footFX: 36, footFY: 22, footBX: 33, footBY: 8 });
            break;
          case 'backSpecial':
            if (f.frame < m.startup) set({ rot: 1.9, handFX: 16, handFY: s + 34, handBX: 8, handBY: s + 30 });
            else set({ stretch: 24, handFX: 16, handFY: s + 62, handBX: -14, handBY: s + 62, headX: 0, headY: 4 });
            break;
          case 'downSpecial':
            if (windup) set({ sink: 26, stretch: -8 });
            else if (out) set({ stretch: 88, lean: 4, headX: 2, headRot: -0.7, handFX: 18, handFY: s + 70, handBX: -12, handBY: s + 66 });
            break;
          case 'throw':
          case 'backThrow':
            if (out) set({ lean: 12, headX: 12, handFX: reach, handFY: s, handBX: reach - 8, handBY: s - 12 });
            break;
        }
        break;
      }
      if (look.face === 'collie' && poseCollie()) break;
      if (look.face === 'cat' && poseCat()) break;
      if (f.move === 'airLight') {
        set({ rot: 0.1, footFX: w * 0.4, footFY: 22, footBX: -w * 0.2, footBY: 14, handFX: out ? reach : 0, handFY: out ? height + 6 : s + 20 });
      } else if (m.crouching) {
        set({ sink: look.headY * 0.36, headY: -look.headY * 0.1, handFY: s * 0.75, handBY: s * 0.65, footFX: w * 0.55, footBX: -w * 0.55 });
        if (f.move === 'crouchLight') set(out ? { lean: 10, handFX: reach, handFY: height } : { handFX: 0, handFY: s * 0.5 });
        else set(out ? { lean: -14, headX: -8, footFX: reach, footFY: 2, handBX: -w * 0.6, handBY: 14 } : { lean: 8, footFX: -4 });
      } else if (m.projectile) {
        set(f.frame < pickupFrame(m)
          // Down on all fours to grab the ball off the grass.
          ? { rot: 1.3, sink: 0, lean: 4, headX: 4, headY: -6, handFX: 34, handFY: s + 4, handBX: 26, handBY: s - 8, footFX: 24, footBX: 10 }
          : f.frame < m.startup
          // Wind the head back with the ball in its mouth, then whip it forward.
          ? { lean: -12, headX: -12, headY: 5, sink: 5, handFY: s - 12, handBX: -w * 0.5, handBY: s - 16 }
          : { lean: 14, headX: 16, headY: -6, handFX: w * 0.3, handFY: s - 26, handBX: -w * 0.7, handBY: s - 6, footFX: w * 0.65 });
      } else if (m.rise) {
        set(f.frame < m.startup
          ? { sink: 24, handFY: 24 }
          : { rot: -0.12, handFX: 22, handFY: look.headY + 46, handBX: 2, handBY: s, footFX: 10, footFY: 22, footBX: -10, footBY: 0 });
      } else if (m.armour) {
        // Head down, all four legs going.
        const run = Math.sin(f.frame * 0.9) * 24;
        set({ rot: 0.75, sink: 8, headX: 14, headY: -8, lean: 10, handFX: 24 + run, handFY: s + 24, handBX: 24 - run, handBY: s + 18, footFX: run, footBX: -run });
      } else if (f.move === 'downSpecial') {
        set(out
          ? { lean: -2, headX: 10, headY: 10, handFX: w * 0.4, handFY: 44, handBX: -w * 0.6, handBY: 44, sink: -3 }
          : { lean: -10, headX: -10, headY: -8, sink: 8, handFY: s - 20 });
      } else if (f.move === 'airHeavy') {
        set({ rot: look.face === 'jowly' ? 0.9 : 0.15, footFX: reach * 0.8, footFY: 8, footBX: -w * 0.3, footBY: 20, handFY: s + 14, handBY: s + 20 });
      } else if (m.grab) {
        set(out
          ? { lean: 12, handFX: reach, handFY: s + 12, handBX: reach - 6, handBY: s - 14 }
          : { lean: -4, handFX: w * 0.6, handFY: s + 30, handBX: -w * 0.5, handBY: s + 30 });
      } else if (f.move === 'heavy' && look.face === 'curly') {
        if (windup) set({ lean: -8, footFX: 4, footFY: 24 });
        else if (out) set({ lean: -14, headX: -8, footFX: reach, footFY: height, handFX: 12, handBX: -24 });
      } else if (windup) {
        set({ lean: -8, handFX: -w * 0.4, handFY: s + 4 });
      } else if (out) {
        set({ lean: f.move === 'heavy' ? 16 : 8, headX: 8, handFX: reach, handFY: height, footFX: w * 0.6 });
      }
      break;
    }
  }
  return p;
}

/** Overrides for a dog that is in another's grip. */
export interface Held {
  rot: number | null;
  facing?: 1 | -1;
  squash?: number;
  stretch?: number;
  pose?: Partial<Pose>;
}

/** Draws one dog. Keeps a smoothed pose between frames so shapes swing rather than snap. */
export class DogRenderer {
  private pose: Pose | null = null;
  /** Where its teeth were when last drawn, relative to its feet. */
  mouth: Point = { x: 0, h: 0 };

  /** Use the alternative colours, to tell apart two of the same dog. */
  alt = false;

  constructor(private g: G) {}

  draw(f: FighterState, x: number, y: number, time: number, dt: number, flash: boolean, holdingBall: boolean, held: Held | null = null): void {
    const g = this.g;
    const look = lookFor(f.def, this.alt);
    const target = { ...poseFor(f, look, time), ...held?.pose };
    const pose = (this.pose ??= { ...target });
    // A limb reaches its target in a few frames, whatever the display's refresh rate.
    const k = 1 - Math.pow(0.5, dt / (f.action === 'attack' ? 14 : 28));
    for (const key of Object.keys(target) as (keyof Pose)[]) pose[key] += (target[key] - pose[key]) * k;

    if (held && held.rot !== null) pose.rot = held.rot; // Has to line up exactly with whoever is holding on.
    else if (Math.abs(pose.rot) > Math.PI) pose.rot = Math.atan2(Math.sin(pose.rot), Math.cos(pose.rot));
    const flip = backflipAngle(f, look);
    if (flip !== null) pose.rot = flip;
    this.mouth = rotatedPoint(
      look, pose.rot,
      pose.lean + pose.headX + (look.muzzle ?? look.headR * 0.78 + 8),
      look.headY + pose.headY + pose.stretch - pose.sink - (look.muzzle ? 6 : 14),
    );

    g.clear();
    // Tipping over normally sinks to the floor, which isn't wanted in the air.
    const lift = flip === null ? 0 : look.headY * 0.5 - middleHeight(look, flip);
    g.setPosition(x, y - lift).setScale((held?.facing ?? f.facing) * (held?.stretch ?? 1), held?.squash ?? 1);

    const move = currentMove(f);
    const spinning =
      look.face === 'curly' && f.move === 'special' && move !== null && f.frame >= 6 && f.frame < move.startup + move.active + 2;
    if (isUnderground(f)) return; // The scene shows a moving mound instead.
    if (spinning) drawCurlBall(g, look, time, flash);
    else if (isPuffedUp(f)) drawPuffedCat(g, look, f, time, flash);
    else drawDog(g, look, pose, f, flash, time, holdingBall);
  }
}

/** The body's angle partway through a backflip, from -pi to pi, or null if not doing one. */
function backflipAngle(f: FighterState, look: Look): number | null {
  const m = currentMove(f);
  if (look.face !== 'collie' || f.action !== 'attack' || f.move !== 'downSpecial' || !m || f.frame < m.startup) return null;
  const a = -Math.min(1, (f.frame - m.startup) / 24) * Math.PI * 2;
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** When a thrown ball goes from the floor to the dog's mouth. Until then it lies BALL_X ahead. */
export const pickupFrame = (m: MoveDef) => m.duckTicks ?? 0;
export const BALL_X = 54;

/** Someone's tea, left on the fence. (x, y) is its middle. */
export function drawMug(g: G, x: number, y: number, angle: number, alpha = 1): void {
  g.save();
  g.translateCanvas(x, y);
  g.rotateCanvas(angle);
  g.scaleCanvas(MUG_SIZE, MUG_SIZE);
  if (alpha < 1) g.setAlpha(alpha);
  g.lineStyle(8, 0x2a2e37).strokeCircle(12, 0, 7);
  g.lineStyle(4, 0xe8483f).strokeCircle(12, 0, 7);
  // Everything round the mug curves like the rim, so it looks like a cylinder rather than a flat card.
  // Points along the front of the mug from x0 to x1, where a curve of the given sag meets the sides at y.
  const curve = (x0: number, x1: number, y: number, half: number, sag: number) =>
    Array.from({ length: 9 }, (_, i) => {
      const px = x0 + (x1 - x0) * i / 8;
      const t = (px + 0.5) / half;
      return { x: px, y: y + sag * Math.sqrt(Math.max(0, 1 - t * t)) };
    }) as Phaser.Math.Vector2[];
  const body = (half: number, top: number, bottom: number, sag: number) =>
    [{ x: -0.5 - half, y: top }, { x: -0.5 + half, y: top }, ...curve(-0.5 + half, -0.5 - half, bottom, half, sag)] as Phaser.Math.Vector2[];
  g.fillStyle(0x2a2e37).fillPoints(body(13.5, -14, 11, 4), true);
  g.fillStyle(0xe8483f).fillPoints(body(10.5, -11, 9, 3), true);
  g.fillStyle(0xffffff).fillEllipse(-0.5, -11, 21, 6);
  g.fillStyle(0x8a5a2e).fillEllipse(-0.5, -10.5, 16, 4);
  // Shade down the far side.
  g.fillStyle(0xc23a33).fillPoints([{ x: 5, y: -9 }, { x: 10, y: -9 }, ...curve(10, 5, 9, 10.5, 3)] as Phaser.Math.Vector2[], true);
  // A band round the middle. One bold shape stays calm while the mug spins.
  g.fillStyle(0xffffff).fillPoints([...curve(-11, 10, -1, 10.5, 3), ...curve(10, -11, 3.5, 10.5, 3)], true);
  // The teabag's still in: its string over the rim, and the tag hanging down the side.
  for (const [w, c] of [[3.2, 0x2a2e37], [1.4, 0xf4eedc]] as const) {
    g.lineStyle(w, c).beginPath().moveTo(-4, -11).lineTo(-13, -13).lineTo(-16.5, -7).strokePath();
  }
  g.fillStyle(0x2a2e37).fillRect(-21, -7, 9, 10);
  g.fillStyle(0xf4eedc).fillRect(-19.5, -5.5, 6, 7);
  g.fillStyle(0x4f9a4a).fillRect(-18.5, -3.5, 4, 3);
  g.setAlpha(1);
  g.restore();
}

export function drawBall(g: G, x: number, y: number, spin: number): void {
  g.fillStyle(0x4b5a14).fillCircle(x, y, 12);
  g.fillStyle(0xd4ee3a).fillCircle(x, y, 10);
  g.lineStyle(2, 0xffffff).beginPath().arc(x + Math.cos(spin) * 9, y + Math.sin(spin) * 9, 8, spin + 2.2, spin + 4.1).strokePath();
}

/** A knotted rope toy between two points. */
export function drawRope(g: G, x1: number, y1: number, x2: number, y2: number): void {
  // Run past each mouth a little, so both dogs have a good grip.
  const len = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const at = (d: number): [number, number] => [x1 + ux * d, y1 + uy * d];
  const [ax, ay] = at(-9);
  const [bx, by] = at(len + 9);
  g.lineStyle(13, 0x4a3a30).lineBetween(ax, ay, bx, by);
  g.lineStyle(8, 0xf6f0e2).lineBetween(ax, ay, bx, by);
  let stripe = 0;
  for (let d = 2; d < len - 2; d += 9, stripe++) {
    const [sx, sy] = at(d);
    g.lineStyle(4, stripe % 2 ? 0x2f9fd8 : 0xd23b3b);
    g.lineBetween(sx - ux * 2 - uy * 4, sy - uy * 2 + ux * 4, sx + ux * 2 + uy * 4, sy + uy * 2 - ux * 4);
  }
  for (const [kx, ky] of [[ax, ay], [bx, by]]) {
    g.fillStyle(0x4a3a30).fillCircle(kx, ky, 9);
    g.fillStyle(0xf6f0e2).fillCircle(kx, ky, 6.5);
  }
}

/** A rubber chicken, held by the feet at (x, y) and swung through the slam. */
export function drawChicken(g: G, x: number, y: number, facing: 1 | -1, frame: number): void {
  const landed = frame >= SLAM.impact ? Math.max(0, 1 - (frame - SLAM.impact) / 6) : bonkForce(frame);
  const outline = 0x5a3d12;
  const rubber = 0xffd23e;
  g.save();
  g.translateCanvas(x, y);
  g.scaleCanvas(facing, 1);
  g.rotateCanvas(-chickenAngle(frame));
  g.scaleCanvas(1 - landed * 0.12, 1 + landed * 0.3); // Squashes as it squeaks.
  // Legs and feet, in his teeth
  g.lineStyle(8, outline).lineBetween(-6, -4, 22, -5).lineBetween(-6, 5, 22, 5);
  g.lineStyle(4, 0xff8a2b).lineBetween(-6, -4, 22, -5).lineBetween(-6, 5, 22, 5);
  // Comb, beak and wattle go behind the head
  for (const [cx, cy] of [[70, -11], [78, -12], [85, -8]]) {
    g.fillStyle(outline).fillCircle(cx, cy, 7);
    g.fillStyle(0xe8382f).fillCircle(cx, cy, 4.5);
  }
  g.fillStyle(outline).fillTriangle(84, -7, 84, 9, 104, 2);
  g.fillStyle(0xff8a2b).fillTriangle(86, -4, 86, 6, 99, 2);
  g.fillStyle(outline).fillCircle(83, 11, 6);
  g.fillStyle(0xe8382f).fillCircle(83, 11, 3.5);
  // Body, neck and head: outline pass, then fill, so they merge
  for (const [colour, grow] of [[outline, 3], [rubber, 0]]) {
    g.fillStyle(colour).fillEllipse(36, 0, 42 + grow * 2, 27 + grow * 2);
    g.lineStyle(12 + grow * 2, colour).lineBetween(48, 0, 76, 0);
    g.fillStyle(colour).fillCircle(78, 0, 10 + grow);
  }
  g.lineStyle(2.5, 0xd99a1c).beginPath().arc(34, -1, 9, 0.3, 2.6).strokePath();
  g.fillStyle(0xffffff).fillCircle(81, -3, 4);
  g.fillStyle(0x1a1210).fillCircle(82, -3, 2);
  g.restore();
}

/** The bump a burrowing dog pushes along. */
export function drawMound(g: G, x: number, y: number, time: number): void {
  const wobble = Math.sin(time / 30) * 2;
  g.fillStyle(0x4a2f1a).fillEllipse(x, y, 74, 24 + wobble);
  g.fillStyle(0x7d5432).fillEllipse(x, y - 1, 66, 18 + wobble);
  g.fillStyle(0x5da54c).fillEllipse(x - 4, y - 8 - wobble * 0.5, 34, 7);
}

function drawCurlBall(g: G, look: Look, time: number, flash: boolean): void {
  const c = (v: number) => (flash ? 0xffffff : v);
  const r = 40;
  const cy = -58;
  const a0 = time / 45;
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 9; i++) {
      const a = a0 + (i / 9) * Math.PI * 2;
      g.fillStyle(c(ring ? (i % 3 ? look.fur : look.shade) : look.outline));
      g.fillCircle(Math.cos(a) * r, cy + Math.sin(a) * r, ring ? 13 : 16);
    }
  }
  g.fillStyle(c(look.fur)).fillCircle(0, cy, r);
  g.lineStyle(5, c(look.light));
  for (const off of [0, Math.PI]) g.beginPath().arc(0, cy, 24, a0 + off, a0 + off + 2).strokePath();
  g.lineStyle(4, c(look.collar)).beginPath().arc(0, cy, 11, a0, a0 + 4).strokePath();
}

/** The full Halloween cat, for as long as the hiss can hit and a moment either side. */
export function isPuffedUp(f: FighterState): boolean {
  const m = currentMove(f);
  return f.def === 'cat' && f.action === 'attack' && f.move === 'downSpecial' && !!m && f.frame >= m.startup - 1 && f.frame < m.startup + m.active + 7;
}

/** Side on, back arched, on tiptoe, with every hair on end. */
function drawPuffedCat(g: G, look: Look, f: FighterState, time: number, flash: boolean): void {
  const c = (v: number) => (flash ? 0xffffff : v);
  const m = currentMove(f)!;
  const age = f.frame - (m.startup - 1);
  // A little bigger than usual, then deflates. Any larger and it upstages her other moves.
  const left = m.startup + m.active + 7 - f.frame;
  const size = age < 1 ? 0.72 : age < 3 ? 0.88 : left < 4 ? 0.7 + left * 0.03 : 0.83;
  g.save();
  g.translateCanvas(Math.sin(time / 12), 0); // Trembling with rage.
  g.scaleCanvas(size, size);

  // Hip, over the top, to the shoulders.
  const spine = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return { x: -30 + t * 56, y: -62 - Math.sin(t * Math.PI) * 42, r: 20 + Math.sin(t * Math.PI) * 9 };
  });
  const tail = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return { x: -38 - Math.sin(t * Math.PI * 0.8) * 9 + t * 8, y: -72 - t * 76, r: 7 + Math.sin(t * Math.PI) * 6 };
  });
  /** Tufts standing straight out from a line of circles, on one side or both. */
  const bristle = (line: typeof spine, sides: number[], length: number, grow: number, colour: number) => {
    g.fillStyle(c(colour));
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const along = Math.atan2(b.y - a.y, b.x - a.x);
      for (const side of sides) {
        const out = along - (Math.PI / 2) * side;
        const tip = p.r + length + (i % 2 ? 5 : 0) + Math.sin(time / 22 + i * 2.3) * 2 + grow * 1.8;
        const half = 6 + grow;
        g.fillTriangle(
          p.x + Math.cos(out) * tip, p.y + Math.sin(out) * tip,
          p.x + Math.cos(out) * (p.r - 4) + Math.cos(along) * half, p.y + Math.sin(out) * (p.r - 4) + Math.sin(along) * half,
          p.x + Math.cos(out) * (p.r - 4) - Math.cos(along) * half, p.y + Math.sin(out) * (p.r - 4) - Math.sin(along) * half,
        );
      }
    });
  };
  const leg = (x: number, footX: number, colour: number) => {
    for (const [col, grow] of [[look.outline, 3], [colour, 0]]) {
      g.lineStyle(11 + grow * 2, c(col)).lineBetween(x, -62, footX, -8);
      g.fillStyle(c(col)).fillCircle(footX + 2, -7, 7 + grow);
    }
    if (!flash) g.fillStyle(look.light).fillCircle(footX + 4, -6, 4);
  };

  leg(-17, -15, look.shade);
  leg(13, 11, look.shade);
  for (const [col, grow] of [[look.outline, 3], [look.fur, 0]]) {
    bristle(tail, [1, -1], 4, grow, col);
    for (const p of tail) g.fillStyle(c(col)).fillCircle(p.x, p.y, p.r + grow);
    bristle(spine, [1], 8, grow, col);
    for (const p of spine) g.fillStyle(c(col)).fillCircle(p.x, p.y, p.r + grow);
  }
  if (!flash) {
    g.lineStyle(5, look.shade);
    for (const i of [2, 4, 6, 8, 10]) {
      const { x, y, r } = spine[i];
      const lean = (i - 6) * 0.9;
      g.lineBetween(x + lean, y - r + 2, x - lean * 0.4, y - 2);
    }
    for (const i of [2, 4, 6]) g.lineBetween(tail[i].x - tail[i].r + 2, tail[i].y, tail[i].x + tail[i].r - 2, tail[i].y + 2);
  }
  leg(-31, -35, look.fur);
  leg(27, 29, look.fur);

  g.translateCanvas(40, -80);
  g.scaleCanvas(1.12, 1.12);
  catHead(g, look, 0, 0, (x, y, w, h, colour) => {
    g.fillStyle(c(look.outline)).fillEllipse(x, y, w + 6, h + 6);
    g.fillStyle(c(colour)).fillEllipse(x, y, w, h);
  }, f, flash);
  g.restore();
}

function drawDog(g: G, look: Look, p: Pose, f: FighterState, flash: boolean, time: number, holdingBall: boolean): void {
  const c = (v: number) => (flash ? 0xffffff : v);
  const OUT = 3;
  const blob = (x: number, y: number, w: number, h: number, colour: number) => {
    g.fillStyle(c(look.outline)).fillEllipse(x, y, w + OUT * 2, h + OUT * 2);
    g.fillStyle(c(colour)).fillEllipse(x, y, w, h);
  };
  const limb = (x1: number, y1: number, x2: number, y2: number, bend: number, colour: number) => {
    const mx = (x1 + x2) / 2 + bend;
    const my = (y1 + y2) / 2 + Math.abs(bend) * 0.5;
    for (const pass of [0, 1]) {
      const grow = pass ? 0 : OUT;
      const col = c(pass ? colour : look.outline);
      g.lineStyle(look.limb + grow * 2, col);
      g.lineBetween(x1, y1, mx, my).lineBetween(mx, my, x2, y2);
      g.fillStyle(col);
      g.fillCircle(mx, my, look.limb / 2 + grow);
      g.fillCircle(x2, y2, look.paw + grow);
    }
    if (!flash) g.fillStyle(look.light).fillCircle(x2 + 2, y2, look.paw * 0.55);
  };

  // Tip the whole dog around its middle, dropping to the floor as it goes over.
  const mid = look.headY * 0.5;
  g.save();
  g.translateCanvas(0, -middleHeight(look, p.rot));
  g.rotateCanvas(p.rot);
  g.translateCanvas(0, mid);

  const hipY = -(look.hip - p.sink * 0.7);
  const shY = -(look.shoulder + p.stretch - p.sink);
  const shX = p.lean;
  const hx = shX + p.headX;
  const hy = -(look.headY + p.headY + p.stretch - p.sink);
  const w = look.bodyW;
  const pawLift = look.paw * 0.8;

  // Tail, wagging harder when winning.
  const wag = Math.sin(time / (f.action === 'win' ? 45 : 130)) * 7;
  if (look.face === 'curly') {
    limbTail(g, -w * 0.4, hipY, -w * 0.4 - 22, hipY - 24 + wag, c(look.outline), c(look.fur));
  } else if (look.face === 'long') {
    for (const [col, grow] of [[look.outline, 3], [look.fur, 0]])
      g.lineStyle(6 + grow * 2, c(col)).lineBetween(-w * 0.4, hipY, -w * 0.4 - 26, hipY - 14 + wag);
  } else if (look.face === 'cat') {
    // Long and curling at the end, or a bottle brush when cross.
    const cross = f.move === 'downSpecial' && f.action === 'attack';
    const [bx, by] = [-w * 0.4, hipY];
    const curve: [number, number][] = [[bx, by], [bx - 14, by + 4], [bx - 25, by - 5], [bx - 29, by - 20], [bx - 25 + wag * 0.5, by - 35], [bx - 16 + wag, by - 43]];
    for (const [col, grow] of [[look.outline, 3], [look.fur, 0]])
      curve.forEach(([tx, ty], i) => {
        const r = (cross ? 10 : 4.5) + grow;
        if (i) g.lineStyle(r * 2, c(col)).lineBetween(curve[i - 1][0], curve[i - 1][1], tx, ty);
        g.fillStyle(c(col)).fillCircle(tx, ty, r);
      });
    if (!flash) g.fillStyle(look.shade).fillCircle(curve[3][0], curve[3][1], 4.5).fillCircle(curve[5][0], curve[5][1], 4.5);
  } else if (look.face === 'collie') {
    // A big feathery plume with a white tip.
    const [tx, ty] = [-w * 0.4 - 26, hipY - 12 + wag];
    for (const [col, grow] of [[look.outline, 3], [look.fur, 0]]) {
      g.lineStyle(11 + grow * 2, c(col)).lineBetween(-w * 0.4, hipY, tx, ty);
      g.fillStyle(c(col)).fillCircle((tx - w * 0.4) / 2, (ty + hipY) / 2 + 2, 9 + grow).fillCircle(tx, ty, 8 + grow);
    }
    blob(tx - 6, ty - 5, 14, 13, look.light);
  } else {
    blob(-w * 0.5 - 4, hipY - 8 + wag * 0.3, 15, 13, look.fur);
  }

  limb(shX - w * 0.1, shY, shX + p.handBX, -p.handBY, -5, look.shade);
  limb(-w * 0.24, hipY, p.footBX, -p.footBY - pawLift, 4, look.shade);

  // Body
  const top = shY - 8;
  const bottom = hipY + 10;
  if (look.face === 'long') {
    // A proper sausage: straight sides, round ends.
    const [bx, by, bh] = [shX * 0.5 - w / 2, top - 4, bottom - top + 8];
    g.fillStyle(c(look.outline)).fillRoundedRect(bx - OUT, by - OUT, w + OUT * 2, bh + OUT * 2, w / 2);
    g.fillStyle(c(look.fur)).fillRoundedRect(bx, by, w, bh, w / 2 - 2);
  } else {
    blob(shX * 0.5, (top + bottom) / 2, w, bottom - top + 8, look.fur);
  }
  if (!flash) g.fillStyle(look.light).fillEllipse(shX * 0.5 + w * 0.2, (top + bottom) / 2 + 2, w * 0.5, (bottom - top) * 0.75);
  if (look.face === 'jowly' && !flash) g.fillStyle(look.shade).fillEllipse(-w * 0.26, hipY - 12, w * 0.36, 26);

  if (look.face === 'cat' && !flash) {
    // Stripes down her back.
    g.lineStyle(4, look.shade);
    for (let i = 0; i < 3; i++) {
      const sy = top + 12 + ((bottom - top) * i) / 3.2;
      g.lineBetween(shX * 0.5 - w * 0.44, sy, shX * 0.5 - w * 0.12, sy + 3);
    }
  }
  if (look.face === 'collie') {
    // Shaggy white ruff.
    for (const [rx, ry, rr] of [[w * 0.3, 6, 11], [w * 0.4, 18, 9], [w * 0.16, 16, 11]])
      g.fillStyle(c(look.light)).fillCircle(shX + rx, shY + ry, rr);
  }

  limb(w * 0.2, hipY, p.footFX, -p.footFY - pawLift, 5, look.fur);

  // Collar and tag
  g.lineStyle(7, c(look.collar)).lineBetween(shX - w * 0.34, shY - 8, shX + w * 0.36, shY - 6);
  g.fillStyle(c(0xffd34d)).fillCircle(shX + w * 0.28, shY, 4);

  if (p.wrap > 0.03) drawBlanket(g, -w / 2 - 9, w + 18, (look.shoulder + 4) * p.wrap, flash);

  g.save();
  g.translateCanvas(hx, hy);
  g.rotateCanvas(p.headRot);
  if (look.face === 'curly') curlyHead(g, look, 0, 0, blob, f, flash, wag, holdingBall);
  else if (look.face === 'long') longHead(g, look, 0, 0, blob, f, flash, wag);
  else if (look.face === 'collie') collieHead(g, look, 0, 0, blob, f, flash, wag);
  else if (look.face === 'cat') catHead(g, look, 0, 0, blob, f, flash);
  else jowlyHead(g, look, 0, 0, blob, f, flash);
  g.restore();

  if (p.wrap < 0.6) limb(shX + w * 0.16, shY + 4, shX + p.handFX, -p.handFY, -4, look.fur);
  g.restore();
}

function limbTail(g: G, x1: number, y1: number, x2: number, y2: number, outline: number, fur: number): void {
  for (const [col, grow] of [[outline, 3], [fur, 0]]) {
    g.lineStyle(9 + grow * 2, col).lineBetween(x1, y1, x2, y2);
    g.fillStyle(col).fillCircle(x2, y2, 8 + grow);
  }
}

/** Thrown, but not bothered. */
const landsOnFeet = (f: FighterState) => f.action === 'knockdown' && f.stun > 0;

/** Lying there hoping to be hit. */
const isPlayingDead = (f: FighterState) => f.action === 'attack' && !!currentMove(f)?.counter && !f.hasHit;

type Blob = (x: number, y: number, w: number, h: number, colour: number) => void;

function eye(g: G, x: number, y: number, r: number, f: FighterState): void {
  if (isPlayingDead(f) && f.frame % 16 < 11) {
    // Eyes shut, with the odd peek.
    g.lineStyle(3, 0x1a1210).lineBetween(x - r, y, x + r, y);
  } else if ((f.action === 'ko' || f.action === 'knockdown') && !landsOnFeet(f)) {
    g.lineStyle(3, 0x1a1210).lineBetween(x - r, y - r, x + r, y + r).lineBetween(x - r, y + r, x + r, y - r);
  } else if (f.action === 'hitstun' || f.action === 'win' || isSitting(f)) {
    g.lineStyle(3, 0x1a1210).beginPath().arc(x, y + 2, r, Math.PI, Math.PI * 2).strokePath();
  } else {
    g.fillStyle(0x1a1210).fillCircle(x, y, r);
    g.fillStyle(0xffffff).fillCircle(x + r * 0.3, y - r * 0.35, r * 0.38);
  }
}

function curlyHead(g: G, look: Look, x: number, y: number, blob: Blob, f: FighterState, flash: boolean, wag: number, holdingBall: boolean): void {
  const r = look.headR;
  const c = (v: number) => (flash ? 0xffffff : v);
  // Curls: every outline first, then every fill, so they merge into one fluffy shape.
  const curls = [[-18, -12, 10], [-10, -22, 11], [3, -25, 12], [15, -19, 9], [-21, 2, 9], [-14, 14, 9]];
  for (const [cx, cy, cr] of curls) g.fillStyle(c(look.outline)).fillCircle(x + cx, y + cy, cr + 3);
  blob(x, y, r * 2, r * 2, look.fur);
  for (const [cx, cy, cr] of curls) g.fillStyle(c(look.fur)).fillCircle(x + cx, y + cy, cr);
  if (!flash) {
    g.lineStyle(2, look.shade);
    for (const [cx, cy, cr] of curls.slice(0, 4))
      g.beginPath().arc(x + cx, y + cy, cr * 0.5, 0.5, 4.2).strokePath();
  }
  if (holdingBall) {
    // Lower jaw, then the ball, so the muzzle overlaps it like a proper grip.
    blob(x + r * 0.7, y + 21, 19, 9, look.light);
    drawBall(g, x + r * 0.78 + 8, y + 15, 0);
  }
  blob(x + r * 0.78, y + 7, 25, 19, look.light);
  blob(x + r * 0.78 + 11, y + 2, 9, 7, 0x2a1a14);
  if (!flash) {
    eye(g, x + 9, y - 5, 4.5, f);
    if (f.action === 'win') g.fillStyle(0xf0738a).fillEllipse(x + r * 0.8, y + 18, 9, 13);
  }
  // Long floppy ear
  blob(x - 11, y + 10 + Math.abs(wag) * 0.2, 17, 36, look.shade);
}

function longHead(g: G, look: Look, x: number, y: number, blob: Blob, f: FighterState, flash: boolean, wag: number): void {
  const r = look.headR;
  blob(x, y, r * 2.1, r * 1.9, look.fur);
  // Long tapering snout, tan underneath
  blob(x + 22, y + 5, 34, 15, look.light);
  if (!flash) g.fillStyle(look.fur).fillEllipse(x + 17, y + 1, 32, 10);
  blob(x + 38, y + 2, 9, 8, 0x1a1210);
  if (!flash) {
    g.fillStyle(look.light).fillCircle(x + 8, y - 11, 3);
    eye(g, x + 8, y - 4, 4, f);
    if (f.action === 'win' || isPlayingDead(f)) g.fillStyle(0xf0738a).fillEllipse(x + 24, y + 15, 8, 12);
  }
  blob(x - 9, y + 8 + Math.abs(wag) * 0.2, 17, 31, look.shade);
}

function collieHead(g: G, look: Look, x: number, y: number, blob: Blob, f: FighterState, flash: boolean, wag: number): void {
  const r = look.headR;
  const c = (v: number) => (flash ? 0xffffff : v);
  // Pricked ears with the tips folded over.
  const ear = (ex: number, colour: number) => {
    const ey = y - r * 0.7;
    g.fillStyle(c(look.outline)).fillTriangle(ex - 11, ey + 5, ex + 11, ey + 3, ex - 2, ey - 17);
    g.fillStyle(c(colour)).fillTriangle(ex - 7, ey + 5, ex + 7, ey + 3, ex - 2, ey - 12);
    blob(ex + 4, ey - 10 + wag * 0.1, 13, 8, colour);
  };
  ear(x + 9, look.shade);
  blob(x, y, r * 2.1, r * 1.95, look.fur);
  // White muzzle, with a blaze running up between the eyes.
  blob(x + 20, y + 6, 28, 16, look.light);
  if (!flash) {
    g.fillStyle(look.light).fillEllipse(x + 13, y - 5, 9, 24);
    g.fillStyle(look.light).fillEllipse(x + 12, y + 7, 18, 14);
  }
  blob(x + 33, y + 2, 8, 7, 0x1a1210);
  if (!flash) {
    // Pale eyes: dark on black fur would vanish.
    const staring = f.action === 'attack' && !!currentMove(f)?.drive;
    g.fillStyle(staring ? 0xfff27a : 0x8fd3f5).fillCircle(x + 5, y - 4, staring ? 7.5 : 6);
    if (f.action === 'ko' || f.action === 'knockdown' || f.action === 'hitstun' || f.action === 'win') g.fillStyle(look.light).fillCircle(x + 5, y - 4, 6.5);
    eye(g, x + 5.5, y - 4, staring ? 2.6 : 3.8, f);
    if (f.action === 'win') g.fillStyle(0xf0738a).fillEllipse(x + 22, y + 17, 9, 13);
  }
  ear(x - 8, look.fur);
}

function catHead(g: G, look: Look, x: number, y: number, blob: Blob, f: FighterState, flash: boolean): void {
  const r = look.headR;
  const c = (v: number) => (flash ? 0xffffff : v);
  const cross = f.action === 'attack' && f.move === 'downSpecial';
  // Big pointed ears, flat back when cross.
  const ear = (ex: number, inner: boolean) => {
    const [tipX, tipY] = cross ? [ex - 16, y - r - 4] : [ex, y - r - 17];
    const base = y - r * 0.55;
    g.fillStyle(c(look.outline)).fillTriangle(ex - 13, base, ex + 13, base, tipX, tipY - 5);
    g.fillStyle(c(look.fur)).fillTriangle(ex - 8.5, base, ex + 8.5, base, tipX, tipY + 2);
    if (inner) g.fillStyle(c(0xf2a3b5)).fillTriangle(ex - 4, base - 2, ex + 5, base - 2, tipX, tipY + 9);
  };
  ear(x + 13, true);
  blob(x, y, r * 2.15, r * 1.85, look.fur);
  ear(x - 10, false);
  if (!flash) {
    // Tabby markings
    g.lineStyle(3.5, look.shade);
    for (const off of [-3, 4, 11]) g.lineBetween(x + off, y - r * 0.88, x + off + (off > 4 ? -1 : 1), y - r * 0.5);
    g.lineBetween(x - r * 0.95, y + 1, x - r * 0.5, y + 2).lineBetween(x - r * 0.88, y + 8, x - r * 0.45, y + 7);
  }
  // Small muzzle: two puffs and a pink nose
  blob(x + 13, y + 9, 15, 12, look.light);
  blob(x + 22, y + 8, 13, 12, look.light);
  if (!flash) {
    g.fillStyle(look.light).fillEllipse(x + 17, y + 9, 16, 9);
    g.fillStyle(0xe9738c).fillTriangle(x + 15, y + 2, x + 24, y + 2, x + 19.5, y + 7);
    g.lineStyle(1.5, 0xffffff).lineBetween(x + 8, y + 8, x - 10, y + 5).lineBetween(x + 8, y + 11, x - 9, y + 13).lineBetween(x + 27, y + 8, x + 41, y + 4).lineBetween(x + 27, y + 11, x + 40, y + 13);
    if (cross) {
      // All teeth.
      g.fillStyle(look.outline).fillEllipse(x + 19, y + 18, 25, 23);
      g.fillStyle(0x7a1f2e).fillEllipse(x + 19, y + 18, 20, 18);
      g.fillStyle(0xf0738a).fillEllipse(x + 19, y + 23, 11, 7);
      g.fillStyle(0xffffff).fillTriangle(x + 11, y + 10, x + 17, y + 10, x + 14, y + 20).fillTriangle(x + 21, y + 10, x + 27, y + 10, x + 24, y + 20);
    }
    const shut = (f.action === 'ko' || f.action === 'knockdown') && !landsOnFeet(f);
    if (shut || f.action === 'hitstun' || f.action === 'win') {
      eye(g, x + 6, y - 4, 4.5, f);
      eye(g, x + 22, y - 4, 3.5, f);
    } else {
      // Green, slit, and half shut: she's not impressed. Wide and black when hunting.
      const hunting = f.action === 'attack' && f.move === 'special';
      const m = currentMove(f);
      if (f.action === 'attack' && f.move === 'backSpecial' && m && f.frame >= m.startup && f.frame < m.startup + m.recovery) {
        // Eyes shut, very pleased with herself.
        g.lineStyle(2.5, look.outline);
        for (const [ex, er] of [[x + 6, 5], [x + 22, 4]]) g.beginPath().arc(ex, y - 2, er, Math.PI * 1.15, Math.PI * 1.85).strokePath();
        return;
      }
      for (const [ex, er] of [[x + 6, 6], [x + 22, 4.8]]) {
        g.fillStyle(0xc6e645).fillCircle(ex, y - 4, er);
        if (hunting) g.fillStyle(0x14160f).fillCircle(ex + 0.5, y - 4, er * 0.75);
        else g.fillStyle(0x14160f).fillEllipse(ex + 1, y - 4, 3, er * 1.8);
        if (!hunting && !cross) g.fillStyle(look.fur).fillRect(ex - er - 1, y - 4 - er - 1, er * 2 + 2, er * 0.95);
        if (!hunting) g.lineStyle(2.5, look.outline).lineBetween(ex - er, y - 4 - er * 0.3 - (cross ? 3 : 0), ex + er, y - 4 - er * 0.3 + (cross ? (ex > x + 10 ? -3 : 2) : 0));
      }
    }
  }
}

/** Wrapped round whoever is being drawn, from the feet up. */
function drawBlanket(g: G, x: number, w: number, h: number, flash: boolean): void {
  g.fillStyle(0x4a1420).fillRoundedRect(x - 3, -h - 3, w + 6, h + 4, 8);
  g.fillStyle(flash ? 0xffffff : 0xd8434f).fillRoundedRect(x, -h, w, h - 2, 6);
  if (flash) return;
  for (let y = 12; y < h - 4; y += 16) g.lineStyle(3, 0xf7d9a8).lineBetween(x + 1, -y, x + w - 1, -y - 5);
  for (let i = 1; i < 4; i++) g.lineStyle(2, 0x8f2231).lineBetween(x + (w * i) / 4, -3, x + (w * i) / 4, -h + 3);
}

function jowlyHead(g: G, look: Look, x: number, y: number, blob: Blob, f: FighterState, flash: boolean): void {
  const r = look.headR;
  blob(x - 15, y - r * 0.82, 17, 15, look.shade);
  blob(x, y, r * 2.15, r * 1.75, look.fur);
  if (!flash) g.fillStyle(look.shade).fillEllipse(x - 9, y - 7, r * 1.15, r * 1.1);
  blob(x + 13, y - r * 0.85, 17, 14, look.shade);
  // Underbite: jaw first, with two teeth poking up over the jowls.
  blob(x + 14, y + 18, 38, 17, look.light);
  blob(x + 5, y + 10, 23, 23, look.fur);
  blob(x + 25, y + 10, 21, 21, look.fur);
  if (!flash) {
    g.fillStyle(0xffffff);
    g.fillTriangle(x + 4, y + 20, x + 10, y + 20, x + 7, y + 11);
    g.fillTriangle(x + 22, y + 20, x + 28, y + 20, x + 25, y + 11);
  }
  blob(x + 17, y, 14, 9, 0x2a1a14);
  if (flash) return;
  eye(g, x + 4, y - 9, 4.5, f);
  eye(g, x + 26, y - 9, 4, f);
  if (f.action !== 'ko' && f.action !== 'win') {
    g.lineStyle(3, look.outline).lineBetween(x - 2, y - 18, x + 9, y - 14).lineBetween(x + 31, y - 17, x + 21, y - 14);
  }
}
