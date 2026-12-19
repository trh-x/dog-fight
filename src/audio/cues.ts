import { getDef } from '../fighters';
import { BELLY_TRAP, BURRITO, COVER, DIG_PULL_FRAME, ROUND_UP, SCRATCH, SIT, SLAM, SLIDE_START, TAIL_SPIN, throwStyle } from '../render/drawDog';
import { DIG_TICKS, STAGE_WIDTH, currentMove } from '../sim/combat';
import type { FighterState, GameEvent, GameState, MoveDef, MoveId } from '../sim/types';
import type { SoundName } from './sounds';

/** A hit that freezes the action for this long sounds heavy. */
const HEAVY_HITSTOP = 7;

/** The noise of a move beginning, for those with a wind-up worth hearing. */
function startSound(move: MoveDef): SoundName | null {
  if (move.burrow) return 'dig';
  if (move.armour) return 'growl';
  if (move.circle) return 'dash';
  if (move.counter) return 'flop';
  return null;
}

/** The noise of a move reaching the point where it can connect. `missed` is whether it has yet to touch anyone. */
function swingSound(id: MoveId, move: MoveDef, fighter: string, fake: boolean, missed: boolean): SoundName | null {
  if (move.counter) return null;
  if (move.projectile?.breaks) return 'turf';
  if (move.projectile && !fake) return 'ballThrow';
  if (move.drive) return 'stare';
  if (move.burrow) return 'erupt';
  if (fighter === 'bulldog' && id === 'downSpecial') return 'bigBark';
  if (fighter === 'cat' && id === 'downSpecial') return 'hiss';
  if (move.rise) return 'leap';
  // The hit says it all if there is one, so a whoosh means an opening.
  if (!missed) return null;
  if (move.grab) return 'whooshLight';
  return move.hitstop >= HEAVY_HITSTOP ? `whoosh:${fighter}.${id}` : 'flick';
}

/** Whether a fighter's attack touched the other one on this very tick. */
const connected = (who: 0 | 1, state: GameState) =>
  state.events.some((e) => ('target' in e ? e.target !== who : e.type === 'grab' || e.type === 'tech' || e.type === 'counter'));

/** What an event sounds like. `state` is the one it happened in. */
export function eventSounds(e: GameEvent, state: GameState): SoundName[] {
  const def = 'who' in e ? state.fighters[e.who].def : '';
  switch (e.type) {
    case 'hit': {
      const hurt = state.fighters[e.target];
      const sounds: SoundName[] = [e.strength >= HEAVY_HITSTOP ? 'hitHeavy' : 'hitLight'];
      if (hurt.action === 'knockdown') sounds.push(`yelp:${hurt.def}`);
      return sounds;
    }
    case 'throw': case 'penned': {
      const hurt = state.fighters.find((f) => f.action === 'knockdown' && f.y > 0);
      const sounds: SoundName[] = [e.type === 'throw' ? 'throwLand' : 'penned'];
      if (hurt) sounds.push(`yelp:${hurt.def}`);
      return sounds;
    }
    case 'ko':
      return ['knockout', ...state.fighters.filter((f) => f.health <= 0).map((f): SoundName => `yelp:${f.def}`)];
    case 'start': {
      const sound = startSound(getDef(def).moves[e.move]);
      return sound ? [sound] : [];
    }
    case 'swing': {
      const fake = !state.projectiles.some((p) => p.owner === e.who);
      const sound = swingSound(e.move, getDef(def).moves[e.move], def, fake, !connected(e.who, state));
      return sound ? [sound] : [];
    }
    case 'bounce': return ['ballBounce'];
    case 'celebrate': return [`bark:${def}`];
    case 'matchEnd': return [state.winner === null ? 'draw' : 'jingle'];
    case 'fight': return ['bell'];
    case 'tech': return ['breakFree'];
    case 'smash': return ['turf'];
    case 'revive': return ['spareLife'];
    case 'block': case 'armour': case 'clash': case 'grab': case 'counter': case 'punish':
    case 'jump': case 'dash': case 'land': case 'fall': case 'timeUp':
      return [e.type];
  }
}

/** Goes off every so often between two points in a throw. */
const every = (frame: number, ticks: number, from: number, to: number) =>
  frame >= from && frame < to && (frame - from) % ticks === 0;

/**
 * Beats that are only acted out, so the simulation has no event for them: the bonks of the chicken, say.
 * Goes by the frame being shown, like the drawing does.
 */
export function beatSounds(f: FighterState): SoundName[] {
  const move = currentMove(f);
  if (!move) return [];
  const t = f.frame;
  if (f.action === 'attack') {
    if (move.burrow && every(t, 7, DIG_TICKS, move.startup - 6)) return ['dig'];
    if (move.circle && every(t, 8, 8, move.startup - 4)) return ['dash'];
    if (move.projectile?.breaks && COVER.scrapes.slice(0, -1).includes(t)) return ['dig'];
    return [];
  }
  if (f.action !== 'throw') return [];
  const { hold } = move.grab!;
  switch (throwStyle(f)) {
    case 'slam':
      return SLAM.bonks.includes(t) ? ['squeak'] : t === SLAM.impact ? ['bigSqueak'] : [];
    case 'shake':
      return t === 2 ? ['growl'] : every(t, 9, 6, hold) ? ['whooshLight'] : [];
    case 'tug':
      return t === 2 || t === 18 ? ['growl'] : [];
    case 'dig':
      return every(t, 5, DIG_PULL_FRAME, hold) ? ['dig'] : [];
    case 'sit':
      return t === SIT.toss ? ['whooshHeavy'] : t === SIT.plonk ? ['fall'] : [];
    case 'burrito':
      return every(t, 5, BURRITO.start, BURRITO.rolled) ? ['wrap'] : t === BURRITO.tip ? ['whooshHeavy'] : [];
    case 'slide':
      return t === SLIDE_START ? ['slide'] : [];
    case 'roundUp':
      return every(t, 7, ROUND_UP.start, ROUND_UP.stop) ? ['dash'] : [];
    case 'tailSpin':
      return every(t, 9, TAIL_SPIN.start, hold) ? ['whooshHeavy'] : [];
    case 'bellyTrap':
      return t === BELLY_TRAP.snap ? ['hiss'] : every(t, 4, BELLY_TRAP.snap + 1, hold) ? ['hitLight'] : [];
    case 'scratch':
      return every(t, 4, SCRATCH.start, SCRATCH.hop) ? ['scritch'] : t === SCRATCH.hop ? ['leap'] : [];
    default:
      return [];
  }
}

/** From -1 (left edge) to 1, for a position in stage units. */
export const panAt = (x: number) => Math.max(-1, Math.min(1, (x / STAGE_WIDTH) * 2 - 1));
