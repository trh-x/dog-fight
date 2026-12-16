import { currentMove } from '../sim/combat';
import { BACK_THROW_X } from '../sim/step';
import { U, type FighterState } from '../sim/types';
import { BURRITO, DIG_PULL_FRAME, SLIDE_START, SIT, SLAM, bonkForce, scruffOffset, shakeSwing, throwStyle, tugSwing, type Point, type Pose } from './drawDog';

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

/** How far to draw a thrower from where the simulation has it. `dx` is forwards. */
export function throwerOffset(f: FighterState): { dx: number; height: number } {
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
