import { currentMove, isCircling } from '../sim/combat';
import { BACK_THROW_X } from '../sim/step';
import { U, type FighterState } from '../sim/types';
import { BELLY_TRAP, BURRITO, DIG_PULL_FRAME, ROUND_UP, SCRATCH, SLIDE_START, SIT, SLAM, bonkForce, scruffOffset, shakeSwing, tailSpinAngle, throwStyle, tugSwing, type Point, type Pose } from './drawDog';

/** How far ahead the victim of a round up stands. */
const ROUND_UP_X = 72;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Placement {
  /** Stage position in pixels. */
  x: number;
  height: number;
  /** Exact body angle, or null for the usual flailing. */
  rot: number | null;
  /** Which way to draw them facing, if not the way the simulation has them. */
  facing?: 1 | -1;
  /** Height and width multipliers, for squashing. */
  squash?: number;
  stretch?: number;
  pose?: Partial<Pose>;
}

export interface Offset {
  /** Forwards, in pixels. */
  dx: number;
  height: number;
  /** Turned round from the way the simulation has them. */
  turned?: boolean;
  /** On the far side of the other dog. */
  behind?: boolean;
}

/** How far to draw a fighter from where the simulation has it, for throws and for running round people. */
export function drawOffset(f: FighterState): Offset {
  if (isCircling(f)) return { dx: 0, height: 10, behind: true };
  // Back to them, to cover them up.
  const m = currentMove(f);
  if (f.def === 'cat' && f.action === 'attack' && f.move === 'backSpecial' && m && f.frame < (m.duckTicks ?? 0))
    return { dx: 0, height: 0, turned: true };
  if (f.action === 'throw' && throwStyle(f) === 'roundUp' && f.frame >= ROUND_UP.start && f.frame < ROUND_UP.stop) {
    // Laps round the victim, starting and ending where the simulation has them.
    const a = ((f.frame - ROUND_UP.start) / (ROUND_UP.stop - ROUND_UP.start)) * ROUND_UP.laps * Math.PI * 2;
    const far = Math.sin(a);
    return { dx: ROUND_UP_X - Math.cos(a) * ROUND_UP_X, height: far * 12, turned: far < 0, behind: far > 0 };
  }
  if (f.action === 'throw' && throwStyle(f) === 'scratch' && f.frame >= SCRATCH.hop) {
    // Over the top of them.
    const t = Math.min(1, (f.frame - SCRATCH.hop) / 16);
    return { dx: 0, height: Math.sin(t * Math.PI) * 92 };
  }
  if (f.action === 'throw' && throwStyle(f) === 'tailSpin') {
    const a = tailSpinAngle(f.frame, currentMove(f)!.grab!.hold);
    return { dx: 0, height: 0, turned: Math.cos(a) < 0, behind: Math.sin(a) > 0 };
  }
  if (f.action !== 'throw' || throwStyle(f) !== 'sit' || f.frame < SIT.hop) return { dx: 0, height: 0 };
  const { hold } = currentMove(f)!.grab!;
  const back = -42;
  if (f.frame < SIT.plonk) {
    const t = (f.frame - SIT.hop) / (SIT.plonk - SIT.hop);
    return { dx: back * t, height: Math.sin(t * Math.PI) * 75 + t * 16 };
  }
  if (f.frame < hold) return { dx: back, height: 16 }; // Perched on top of them.
  const t = Math.min(1, (f.frame - hold) / 10);
  return { dx: back * (1 - t), height: 16 * (1 - t) };
}

/**
 * Where to draw someone who is being thrown. The simulation only knows they are held,
 * so this choreographs them until the throw lets go. `mouth` is the thrower's, relative to its feet.
 */
export function placeVictim(thrower: FighterState, victim: FighterState, mouth: Point): Placement {
  const { hold } = currentMove(thrower)!.grab!;
  const t = Math.min(1, thrower.frame / hold);
  const tx = thrower.x / U;
  const vx = victim.x / U;
  const ahead = thrower.facing;

  switch (throwStyle(thrower)) {
    case 'shake': {
      // Dangling from the thrower's teeth by the scruff, facing out so we can see how they feel about it.
      const rot = -0.55 + shakeSwing(thrower.frame) * 0.6;
      const scruff = scruffOffset(victim.def, rot);
      return {
        x: tx + ahead * (mouth.x - scruff.x),
        height: Math.max(0, mouth.h - scruff.h),
        rot,
        facing: ahead,
      };
    }
    case 'dig': {
      // Flat on their back out front while the throw can still be broken, then dragged underneath
      // (squashed, to fit) and out the back.
      const pull = Math.max(0, (thrower.frame - DIG_PULL_FRAME) / (hold - DIG_PULL_FRAME));
      return {
        x: lerp(vx, tx - ahead * BACK_THROW_X, pull),
        height: pull ** 4 * 55,
        rot: -1.5 + Math.sin(thrower.frame * 1.1) * 0.12,
        squash: 1 - Math.sin(Math.min(1, pull * 1.2) * Math.PI) * 0.45,
      };
    }
    case 'tug': {
      // Dug in at the far end of the rope, then yanked back in and whipped away.
      const swing = tugSwing(thrower.frame);
      const taut = tx + ahead * (112 - swing * 11);
      const yank = Math.max(0, (t - 0.85) / 0.15);
      return {
        x: lerp(lerp(vx, taut, Math.min(1, thrower.frame / 6)), vx, yank),
        height: yank * 50,
        rot: -0.2 + swing * 0.12 + yank * 0.5,
        pose: { lean: -4, headX: 6, headY: -8, sink: 8, handFX: 24, handFY: 46, handBX: 14, handBY: 40, footFX: 28, footFY: 0, footBX: 4, footBY: 0 },
      };
    }
    case 'sit': {
      const u = Math.min(1, Math.max(0, (thrower.frame - SIT.toss) / (SIT.land - SIT.toss)));
      const sat = thrower.frame >= SIT.plonk;
      const kick = Math.sin(thrower.frame * 1.4) * 12;
      return {
        x: lerp(vx, tx - ahead * BACK_THROW_X, u),
        height: Math.sin(u * Math.PI) * 105 + (u < 1 ? (1 - u) * 14 : 0),
        rot: -0.3 - u * 1.2,
        // Facing this way, their head ends up poking out from under him.
        facing: ahead,
        squash: sat ? 0.42 : 1,
        pose: u < 1 ? undefined : { footFX: 24 + kick, footBX: 6 - kick, handFX: 30, handFY: 78 + kick, handBX: 24, handBY: 70 - kick },
      };
    }
    case 'burrito': {
      // Spun on the spot while the blanket goes round, then tipped over ready to roll.
      const { frame } = thrower;
      const spinning = frame >= BURRITO.start && frame < BURRITO.tip;
      const tip = Math.min(1, Math.max(0, (frame - BURRITO.tip) / 6));
      const wrap = Math.min(1, Math.max(0, (frame - BURRITO.start) / (BURRITO.rolled - BURRITO.start)));
      return {
        x: lerp(vx, tx + ahead * 68, Math.min(1, frame / 6)),
        height: 0,
        rot: -0.08 - tip * 1.45,
        facing: spinning && Math.floor(frame / 3) % 2 ? ahead : ahead === 1 ? -1 : 1,
        pose: { wrap, lean: 0, headX: 2, handFX: 18, handFY: 40, handBX: -10, handBY: 40, footFX: 8, footFY: 0, footBX: -8, footBY: 0 },
      };
    }
    case 'slide': {
      // Up over the nose, along that long back and off the tail, sitting down.
      const u = Math.min(1, Math.max(0, (thrower.frame - SLIDE_START) / (hold - SLIDE_START)));
      return {
        x: lerp(vx, tx - ahead * BACK_THROW_X, u),
        height: Math.min(1, u * 4) * (34 + (u > 0.8 ? (u - 0.8) * 130 : Math.sin(u * 9) * 4)),
        rot: -0.15 - Math.min(1, u * 4) * 0.5,
        pose: u > 0 ? { handFX: 14, handFY: 120, handBX: -14, handBY: 118, footFX: 46, footFY: 22, footBX: 36, footBY: 14 } : undefined,
      };
    }
    case 'roundUp': {
      // Turning to keep an eye on the dog running round them, and getting dizzy.
      const dizzy = Math.min(1, Math.max(0, (thrower.frame - ROUND_UP.start) / (ROUND_UP.stop - ROUND_UP.start)));
      const a = dizzy * ROUND_UP.laps * Math.PI * 2;
      const shoved = Math.max(0, (thrower.frame - ROUND_UP.stop) / (hold - ROUND_UP.stop));
      return {
        x: lerp(lerp(vx, tx + ahead * ROUND_UP_X, Math.min(1, thrower.frame / 8)), vx, shoved),
        height: shoved * 55,
        rot: Math.sin(a * 1.5) * 0.28 * dizzy - shoved * 0.7,
        facing: Math.cos(a - 0.5) > 0 ? (ahead === 1 ? -1 : 1) : ahead,
        pose: { lean: 0, headX: 0, handFX: 30, handFY: 62, handBX: -28, handBY: 58, footFX: 14, footFY: 0, footBX: -14, footBY: 0 },
      };
    }
    case 'bellyTrap': {
      // Leaning in for a tickle, then stuck on the end of those feet.
      const { frame } = thrower;
      const lured = Math.min(1, frame / BELLY_TRAP.rolled);
      const stuck = Math.min(1, Math.max(0, (frame - BELLY_TRAP.snap) / 4));
      const rattle = stuck * Math.sin(frame * 1.5);
      return {
        x: lerp(vx, tx + ahead * 74, lured) + rattle * 3,
        height: stuck * (38 + rattle * 7),
        rot: 0.2 * lured + stuck * 0.35,
        pose: stuck
          ? { handFX: 40, handFY: 112, handBX: -24, handBY: 108, footFX: -18 - rattle * 10, footFY: 6, footBX: -26 + rattle * 10, footBY: 2 }
          : { lean: 10, headX: 10, headY: -6, handFX: 44, handFY: 40 + Math.sin(frame * 0.9) * 6, handBX: 10, handBY: 40, footFX: 10, footFY: 0, footBX: -14, footBY: 0 },
      };
    }
    case 'scratch': {
      // Stiff as a post while she sharpens her claws, then left behind.
      const { frame } = thrower;
      const past = Math.min(1, Math.max(0, (frame - SCRATCH.hop) / (hold - SCRATCH.hop)));
      const shudder = frame >= SCRATCH.start && frame < SCRATCH.hop ? Math.sin(frame * 1.7) * 2.5 : 0;
      return {
        x: lerp(lerp(vx, tx + ahead * 62, Math.min(1, frame / 5)), tx - ahead * BACK_THROW_X, past) + shudder,
        height: past ** 3 * 55,
        rot: -0.1 - past * 0.9,
        pose: past ? undefined : { lean: 0, headX: -4, headY: 4, handFX: 12, handFY: 22, handBX: -12, handBY: 22, footFX: 7, footFY: 0, footBX: -7, footBY: 0 },
      };
    }
    case 'tailSpin': {
      // Stretched out flat, head outwards, foreshortened as they come round.
      const a = tailSpinAngle(thrower.frame, hold);
      const across = Math.cos(a);
      const grip = Math.min(1, thrower.frame / 8);
      const end = Math.max(0, t - 0.85) / 0.15;
      return {
        x: lerp(lerp(vx, tx + across * ahead * 92, grip), tx - ahead * BACK_THROW_X, end),
        height: grip * 38 + end * 20 - Math.sin(a) * 14 * grip,
        rot: 1.45 * grip,
        facing: across >= 0 ? ahead : ahead === 1 ? -1 : 1,
        stretch: Math.max(0.35, Math.abs(across)),
        pose: { lean: 0, headX: 0, headRot: -1.1, handFX: 8, handFY: 100, handBX: -6, handBY: 98, footFX: 10, footFY: 6, footBX: -10, footBY: 0 },
      };
    }
    case 'overhead': {
      const reach = lerp(Math.abs(vx - tx), BACK_THROW_X, t);
      return {
        x: tx + ahead * Math.cos(t * Math.PI) * reach,
        height: Math.sin(t * Math.PI) * 100 + t * 60,
        rot: null,
      };
    }
    case 'shove':
      // Pulled in close, then shoved away.
      return { x: lerp(vx, tx + ahead * 48, Math.sin(t * Math.PI)), height: 14 + t * t * 46, rot: null };
    case 'slam':
      return slammed(thrower, victim, hold);
  }
}

/** Pinned on their back and bonked with a rubber chicken, the last one hard enough to bounce them. */
function slammed(thrower: FighterState, victim: FighterState, hold: number): Placement {
  const { frame, facing } = thrower;
  const vx = victim.x / U;
  const pinned = thrower.x / U + facing * 88;
  if (frame >= SLAM.impact) {
    const up = (frame - SLAM.impact) / (hold - SLAM.impact);
    return {
      x: lerp(pinned, vx, up),
      height: up * 60,
      rot: -1.5,
      squash: lerp(0.35, 1, up),
      stretch: lerp(1.25, 1, up),
    };
  }
  const fall = Math.min(1, frame / 6);
  const bonk = bonkForce(frame);
  return {
    x: lerp(vx, pinned, fall),
    height: 0,
    rot: -0.2 - fall * 1.3,
    squash: 1 - bonk * 0.35,
    stretch: 1 + bonk * 0.12,
  };
}
