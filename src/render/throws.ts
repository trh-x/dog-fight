import { currentMove } from '../sim/combat';
import { BACK_THROW_X } from '../sim/step';
import { U, type FighterState } from '../sim/types';
import { DIG_PULL_FRAME, SIT, SLAM, biteForce, scruffOffset, shakeSwing, throwStyle, tippedMiddle, tugSwing, type Point, type Pose } from './drawDog';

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
      return slammed(thrower, victim, mouth, hold);
  }
}

/** Held crossways in the jaws like a squeaky toy, then slammed down and bounced. */
function slammed(thrower: FighterState, victim: FighterState, mouth: Point, hold: number): Placement {
  const { frame, facing } = thrower;
  const x = thrower.x / U + facing * (mouth.x + 16);
  if (frame >= SLAM.impact) {
    const up = (frame - SLAM.impact) / (hold - SLAM.impact);
    return {
      x: lerp(x, victim.x / U, up),
      height: up * 60,
      rot: -1.5,
      squash: lerp(0.4, 1, up),
      stretch: lerp(1.25, 1, up),
    };
  }
  const bite = biteForce(frame);
  const squash = 1 - bite * 0.5;
  const rot = -1.45 + Math.sin(frame * 0.5) * 0.1;
  return {
    x: lerp(victim.x / U, x, Math.min(1, frame / 5)),
    height: Math.max(0, mouth.h - tippedMiddle(victim.def, rot) * squash) * Math.min(1, frame / 5),
    rot,
    squash,
    stretch: 1 + bite * 0.25,
  };
}
