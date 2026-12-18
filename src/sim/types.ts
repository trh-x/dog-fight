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
  /** One-key throw. Light + heavy together does the same. */
  Throw: 128,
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

export type AttackButton = 'light' | 'heavy' | 'special' | 'throw';

export type MoveId =
  | 'light'
  | 'heavy'
  | 'crouchLight'
  | 'crouchHeavy'
  | 'airLight'
  | 'airHeavy'
  | 'throw'
  | 'backThrow'
  | 'special'
  | 'backSpecial'
  | 'downSpecial';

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
  grab?: GrabDef;
  /** Lows must be blocked crouching, overheads standing. Anything else can be blocked either way. */
  height?: 'low' | 'overhead';
  /** Performed crouching, so uses the crouching hurtboxes. */
  crouching?: boolean;
  /** Ducks for this many ticks at the start, using the crouching hurtboxes. */
  duckTicks?: number;
  /** Absorbs one hit, at half damage, until the active frames are over. */
  armour?: boolean;
  /** Ticks from the start during which nothing can hit the attacker. */
  invuln?: number;
  /** Leaves the ground at this speed when the active frames begin. */
  rise?: number;
  /** Ticks of recovery on landing, for moves that end in the air. */
  landing?: number;
  /** Throws something instead of striking. The hitbox is then relative to its centre. */
  projectile?: ProjectileDef;
  /** Digs down, tunnels towards the opponent untouchable, and surfaces when the active frames begin. */
  burrow?: { speed: number };
  /** Doesn't attack. Being struck during the active frames turns the hit back on the attacker instead. */
  counter?: boolean;
  /** Makes whoever it hits trot away for the hitstun. Only works on someone on the ground. */
  drive?: DriveDef;
  /** Runs through the opponent during startup, then turns to strike from the other side. */
  circle?: { speed: number };
  /** Extra damage if it catches them recovering from an attack or landing. */
  punish?: number;
}

export interface DriveDef {
  speed: number;
  /** Extra damage, and a knockdown, for being driven all the way to the edge of the stage. */
  penDamage: number;
}

export interface GrabDef {
  /** Ticks the victim is held before being thrown. */
  hold: number;
  /** The victim can escape by pressing throw in time. */
  breakable?: boolean;
  /** Throws the victim behind the attacker. */
  back?: boolean;
}

export interface ProjectileDef {
  /** Where it appears, in pixels relative to the thrower. */
  x: number;
  y: number;
  /** Speeds in units/tick. */
  speed: number;
  /** Upward speed it starts with, in units/tick. */
  lift?: number;
  gravity: number;
  bounce: number;
  /** Ticks before it disappears. */
  life: number;
  /** Breaks up when it lands, instead of bouncing. */
  breaks?: boolean;
}

export interface Projectile {
  owner: 0 | 1;
  move: MoveId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface FighterDef {
  id: string;
  name: string;
  /** A few words for the select screen. */
  blurb: string;
  /** What to say about winning a round unhurt, if not the usual. */
  praise?: string;
  health: number;
  /** Once a match, gets back up from a knockout with this much health. */
  spareLife?: number;
  /** Ticks spent on the ground after a throw, for those who land on their feet. */
  thrownTicks?: number;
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
  | 'herded'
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
  /** Damage waiting at the edge of the stage while being herded. */
  penDamage: number;
  /** Hits taken in the current combo. */
  comboTaken: number;
  prevInput: Input;
  armourUsed: boolean;
  /** The only part of a fighter that carries over between rounds. */
  spareLifeUsed: boolean;
  buffered: AttackButton | null;
  /** Everything held when the buffered button was pressed, which picks the move. */
  bufferedInput: Input;
  bufferTtl: number;
  /** The last light or heavy press, so that light + heavy needn't land on the same tick. */
  chord: AttackButton | null;
  chordTtl: number;
  tapDir: number;
  tapTtl: number;
  dashDir: number;
  dashTtl: number;
}

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export interface CpuState {
  level: Difficulty;
  rng: number;
  hold: 'none' | 'forward' | 'back' | 'crouchBack' | 'crouch' | 'jump';
  timer: number;
  /** Already decided how to react to the opponent's current attack. */
  reacted: boolean;
}

export type GameEvent =
  | { type: 'hit' | 'block' | 'armour'; x: number; y: number; target: 0 | 1; strength: number }
  | { type: 'grab' | 'throw' | 'tech' | 'ko' | 'clash' | 'counter' | 'penned' | 'punish' | 'smash' | 'revive'; x: number; y: number }
  /** A move beginning, and the moment it can connect, whether or not it does. */
  | { type: 'start' | 'swing'; x: number; y: number; who: 0 | 1; move: MoveId }
  /** `land` is on their feet and `fall` is not. `celebrate` is for winning a round. */
  | { type: 'jump' | 'dash' | 'land' | 'fall' | 'bounce' | 'celebrate'; x: number; y: number; who: 0 | 1 }
  /** The round getting going, running out of time, and the whole match being over. */
  | { type: 'fight' | 'timeUp' | 'matchEnd'; x: number; y: number };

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
  projectiles: Projectile[];
  cpu: [CpuState | null, CpuState | null];
  /** Things that happened this tick, for effects and sound. */
  events: GameEvent[];
}
