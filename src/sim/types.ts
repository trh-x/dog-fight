/** Simulation units per pixel. Positions and speeds are integers in these units. */
export const U = 100;
export const TICKS_PER_SECOND = 60;

/** One tick of input for one player, as a bitmask. */
export type Input = number;
export const Btn = {
  Left: 1,
  Right: 2,
  Up: 4,
  Down: 8,
  Light: 16,
  Heavy: 32,
  Special: 64,
} as const;

/**
 * A box in pixels relative to the fighter's feet.
 * x is measured forwards (the way the fighter faces), y is height above the feet.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type MoveId = 'light' | 'heavy' | 'special' | 'air';

export interface MoveDef {
  name: string;
  /** Ticks before, during and after the hitbox is out. */
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  hitstun: number;
  blockstun: number;
  /** Initial push speed in units/tick. It decays by friction. */
  knockback: number;
  hitstop: number;
  hitbox: Box;
  /** Forward speed in units/tick during startup and active. */
  advance?: number;
  /** Moves this can cancel into once it has touched the opponent. */
  cancels?: MoveId[];
  /** Knocks the opponent off their feet. */
  knockdown?: boolean;
  /** Ignores blocking, but only catches opponents who are on the ground and not stunned. */
  grab?: boolean;
}

export interface FighterDef {
  id: string;
  name: string;
  health: number;
  /** Speeds in units/tick. */
  walkForward: number;
  walkBack: number;
  dashSpeed: number;
  dashTicks: number;
  jumpSpeed: number;
  jumpDrift: number;
  gravity: number;
  /** Half the body width in pixels, used to stop fighters overlapping. */
  halfWidth: number;
  hurtboxes: { stand: Box[]; crouch: Box[]; air: Box[] };
  moves: Record<MoveId, MoveDef>;
}

export type Action =
  | 'idle'
  | 'walkForward'
  | 'walkBack'
  | 'crouch'
  | 'jump'
  | 'land'
  | 'dash'
  | 'backdash'
  | 'attack'
  | 'throw'
  | 'grabbed'
  | 'hitstun'
  | 'blockstun'
  | 'knockdown'
  | 'ko'
  | 'win';

export interface FighterState {
  def: string;
  x: number;
  /** Height above the floor. */
  y: number;
  vx: number;
  vy: number;
  /** Decaying knockback speed, separate from the fighter's own movement. */
  push: number;
  facing: 1 | -1;
  health: number;
  action: Action;
  /** Ticks spent in the current action. */
  frame: number;
  move: MoveId | null;
  /** The current attack has already touched the opponent. */
  hasHit: boolean;
  airUsed: boolean;
  stun: number;
  invuln: number;
  /** Hits taken in the current combo. */
  comboTaken: number;
  prevInput: Input;
  buffered: MoveId | null;
  bufferTtl: number;
  tapDir: number;
  tapTtl: number;
  dashDir: number;
  dashTtl: number;
}

export interface CpuState {
  rng: number;
  hold: 'none' | 'forward' | 'back' | 'crouch' | 'jump';
  timer: number;
  /** Already decided how to react to the opponent's current attack. */
  reacted: boolean;
}

export type GameEvent =
  | { type: 'hit' | 'block'; x: number; y: number; target: 0 | 1; strength: number }
  | { type: 'grab' | 'throw' | 'tech' | 'ko'; x: number; y: number };

export type Phase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd';

export interface GameState {
  tick: number;
  phase: Phase;
  phaseTicks: number;
  roundTicks: number;
  round: number;
  wins: [number, number];
  /** Winner of the last finished round (or the match, in matchEnd). null is a draw. */
  winner: 0 | 1 | null;
  hitstop: number;
  fighters: [FighterState, FighterState];
  cpu: [CpuState | null, CpuState | null];
  /** Things that happened this tick, for effects and (later) sound. */
  events: GameEvent[];
}
