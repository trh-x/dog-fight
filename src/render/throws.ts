import { currentMove } from '../sim/combat';
import { BACK_THROW_X } from '../sim/step';
import { U, type FighterState } from '../sim/types';
import { DIG_PULL_FRAME, scruffOffset, shakeSwing, throwStyle, type Point } from './drawDog';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Placement {
  /** Stage position in pixels. */
  x: number;
  height: number;
  /** Exact body angle, or null for the usual flailing. */
  rot: number | null;
  /** Which way to draw them facing, if not the way the simulation has them. */
  facing?: 1 | -1;
  /** Height multiplier, for squashing. */
  squash?: number;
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
      return {
        x: lerp(tx + ahead * 10, vx, Math.abs(t - 0.4)),
        height: Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.75) * 110,
        rot: null,
      };
  }
}
