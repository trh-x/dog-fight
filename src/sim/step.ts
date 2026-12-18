import { getDef } from '../fighters';
import { cpuInput } from './cpu';
import {
  STAGE_WIDTH,
  checkThrowBreak,
  isCircling,
  isUnderground,
  dealDamage,
  launch,
  resolveCombat,
  setAction,
} from './combat';
import {
  Btn,
  TICKS_PER_SECOND,
  U,
  type AttackButton,
  type Difficulty,
  type FighterState,
  type GameState,
  type Input,
  type MoveId,
} from './types';

export const INTRO_TICKS = 100;
export const ROUND_TICKS = 60 * TICKS_PER_SECOND;
export const ROUND_END_TICKS = 170;
export const WINS_NEEDED = 2;
/** Draws score nothing, so cap the rounds to guarantee the match ends. */
export const MAX_ROUNDS = 5;

const BUFFER_TICKS = 8;
const DOUBLE_TAP_TICKS = 14;
const FRICTION = 40;
const LAND_TICKS = 4;
const KNOCKDOWN_TICKS = 32;
const WAKEUP_INVULN = 12;
const THROW_RECOVERY = 18;
/** How far apart the two presses of light + heavy can be. */
const CHORD_TICKS = 4;
/** A burrower commits to where it will surface this long beforehand, so it can be dodged. */
const BURROW_LOCK_TICKS = 10;
/** A circling fighter stops and turns round this long before striking. */
const CIRCLE_TURN_TICKS = 3;
/** Where a back throw lets go, in pixels behind the thrower. */
export const BACK_THROW_X = 55;

export interface MatchOptions {
  fighters: [string, string];
  /** Which sides the CPU plays, and how well. `true` means normal. */
  cpu?: [boolean | Difficulty, boolean | Difficulty];
  seed?: number;
}

function createFighter(def: string, slot: 0 | 1): FighterState {
  return {
    def,
    x: (slot === 0 ? 300 : 660) * U,
    y: 0,
    vx: 0,
    vy: 0,
    push: 0,
    facing: slot === 0 ? 1 : -1,
    health: getDef(def).health,
    action: 'idle',
    frame: 0,
    move: null,
    hasHit: false,
    airUsed: false,
    stun: 0,
    invuln: 0,
    penDamage: 0,
    comboTaken: 0,
    prevInput: 0,
    armourUsed: false,
    spareLifeUsed: false,
    buffered: null,
    bufferedInput: 0,
    bufferTtl: 0,
    chord: null,
    chordTtl: 0,
    tapDir: 0,
    tapTtl: 0,
    dashDir: 0,
    dashTtl: 0,
  };
}

export function createMatch({ fighters, cpu = [false, false], seed = 1 }: MatchOptions): GameState {
  const makeCpu = (on: boolean | Difficulty, i: number) =>
    on ? { level: on === true ? ('normal' as const) : on, rng: (seed + i * 7919) >>> 0, hold: 'none' as const, timer: 20, reacted: false } : null;
  return {
    tick: 0,
    phase: 'intro',
    phaseTicks: 0,
    roundTicks: ROUND_TICKS,
    round: 1,
    wins: [0, 0],
    winner: null,
    hitstop: 0,
    fighters: [createFighter(fighters[0], 0), createFighter(fighters[1], 1)],
    projectiles: [],
    cpu: [makeCpu(cpu[0], 0), makeCpu(cpu[1], 1)],
    events: [],
  };
}

/** Records presses into short buffers so slightly early inputs still count. */
function readInput(f: FighterState, input: Input, frozen: boolean): void {
  const pressed = input & ~f.prevInput;
  f.prevInput = input;
  if (!frozen) {
    if (f.bufferTtl > 0 && --f.bufferTtl === 0) f.buffered = null;
    if (f.tapTtl > 0) f.tapTtl--;
    if (f.dashTtl > 0) f.dashTtl--;
  }
  if (f.chordTtl > 0) f.chordTtl--;
  let button: AttackButton | null =
    pressed & Btn.Special ? 'special' : pressed & Btn.Heavy ? 'heavy' : pressed & Btn.Light ? 'light' : null;
  if (button === 'light' || button === 'heavy') {
    const together = (pressed & Btn.Light && pressed & Btn.Heavy) || (f.chordTtl > 0 && f.chord !== button);
    f.chord = button;
    f.chordTtl = together ? 0 : CHORD_TICKS;
    if (together) button = 'throw';
  }
  if (pressed & Btn.Throw) button = 'throw';
  if (button) {
    f.buffered = button;
    f.bufferedInput = input;
    f.bufferTtl = BUFFER_TICKS;
  }
  const dir = pressed & Btn.Left ? -1 : pressed & Btn.Right ? 1 : 0;
  if (dir !== 0) {
    if (f.tapTtl > 0 && f.tapDir === dir) {
      f.dashDir = dir;
      f.dashTtl = 5;
      f.tapTtl = 0;
    } else {
      f.tapDir = dir;
      f.tapTtl = DOUBLE_TAP_TICKS;
    }
  }
}

/** Turns the buffered button, plus the direction held with it, into a move. */
function bufferedMove(f: FighterState): MoveId | null {
  const button = f.buffered;
  if (!button) return null;
  if (f.y > 0) return button === 'light' ? 'airLight' : 'airHeavy';
  const back = f.facing === 1 ? Btn.Left : Btn.Right;
  if (button === 'throw') return f.bufferedInput & back ? 'backThrow' : 'throw';
  if (f.bufferedInput & Btn.Down)
    return button === 'light' ? 'crouchLight' : button === 'heavy' ? 'crouchHeavy' : 'downSpecial';
  return button === 'special' && f.bufferedInput & back ? 'backSpecial' : button;
}

function startMove(f: FighterState, id: MoveId): void {
  setAction(f, 'attack');
  f.move = id;
  f.buffered = null;
  f.bufferTtl = 0;
  if (f.y === 0) f.vx = 0;
  f.invuln = Math.max(f.invuln, getDef(f.def).moves[id].invuln ?? 0);
}

/** Free to choose a new action from the ground. */
function chooseAction(f: FighterState, foe: FighterState): void {
  const def = getDef(f.def);
  const input = f.prevInput;
  if (foe.x !== f.x) f.facing = foe.x > f.x ? 1 : -1;
  f.comboTaken = 0;
  f.vx = 0;

  const queued = bufferedMove(f);
  if (queued) return startMove(f, queued);

  const dir = (input & Btn.Right ? 1 : 0) - (input & Btn.Left ? 1 : 0);
  if (f.dashTtl > 0) {
    f.dashTtl = 0;
    const forward = f.dashDir === f.facing;
    setAction(f, forward ? 'dash' : 'backdash');
    if (!forward) f.invuln = Math.max(f.invuln, 6); // Keeps any longer protection from getting up.
    return;
  }
  if (input & Btn.Up) {
    setAction(f, 'jump');
    f.airUsed = false;
    f.vy = def.jumpSpeed;
    f.vx = dir * def.jumpDrift;
    f.y = 1;
    return;
  }
  const next =
    input & Btn.Down ? 'crouch' : dir === 0 ? 'idle' : dir === f.facing ? 'walkForward' : 'walkBack';
  if (f.action !== next) setAction(f, next);
  if (next === 'walkForward') f.vx = f.facing * def.walkForward;
  if (next === 'walkBack') f.vx = -f.facing * def.walkBack;
}

function act(s: GameState, i: 0 | 1): void {
  const f = s.fighters[i];
  const foe = s.fighters[i === 0 ? 1 : 0];
  const def = getDef(f.def);
  f.frame++;
  if (f.invuln > 0) f.invuln--;

  switch (f.action) {
    case 'idle':
    case 'walkForward':
    case 'walkBack':
    case 'crouch':
      chooseAction(f, foe);
      break;

    case 'jump':
      if (f.buffered && !f.airUsed) {
        f.airUsed = true;
        startMove(f, bufferedMove(f)!);
      }
      break;

    case 'land':
      f.vx = 0;
      if (--f.stun <= 0) chooseAction(f, foe);
      break;

    case 'dash':
      f.vx = f.facing * def.dashSpeed;
      if (f.frame >= def.dashTicks || (f.frame >= 4 && f.buffered)) chooseAction(f, foe);
      break;

    case 'backdash':
      f.vx = -f.facing * def.dashSpeed;
      if (f.frame >= def.dashTicks) chooseAction(f, foe);
      break;

    case 'attack': {
      const move = def.moves[f.move!];
      const next = bufferedMove(f);
      // The first button of light + heavy already started an attack: turn it into the throw.
      if (f.buffered === 'throw' && f.y === 0 && f.frame < CHORD_TICKS && !f.hasHit && !move.grab && next) {
        startMove(f, next);
        break;
      }
      if (f.hasHit && next && move.cancels?.includes(next)) {
        startMove(f, next);
        break;
      }
      if (f.frame === move.startup) {
        s.events.push({ type: 'swing', x: f.x, y: f.y, who: i, move: f.move! });
        if (move.rise) {
          f.y = 1;
          f.vy = move.rise;
          f.vx = f.facing * (move.advance ?? 0);
          f.airUsed = true;
        }
        // One out at a time. Trying again early is a fake throw, as every dog knows.
        if (move.projectile && !s.projectiles.some((p) => p.owner === i)) {
          const { x, y, speed, lift, life } = move.projectile;
          s.projectiles.push({
            owner: i, move: f.move!, life,
            x: f.x + f.facing * x * U, y: f.y + y * U,
            vx: f.facing * speed, vy: lift ?? 0,
          });
        }
      }
      const airborne = f.y > 0;
      if (!airborne) f.vx = f.frame < move.startup + move.active ? f.facing * (move.advance ?? 0) : 0;
      if (move.burrow && isUnderground(f)) {
        // Tunnel to just in front of the opponent, on the side we started from.
        const distance = foe.x - f.facing * 25 * U - f.x;
        const { speed } = move.burrow;
        const locked = f.frame >= move.startup - BURROW_LOCK_TICKS;
        f.vx = locked ? 0 : Math.max(-speed, Math.min(speed, distance));
      }
      if (move.circle && isCircling(f)) {
        // Run until just past them. If they're out of reach, strike from this side instead.
        const past = (f.x - foe.x) * f.facing;
        const clear = (def.halfWidth + getDef(foe.def).halfWidth + 4) * U;
        const turning = f.frame >= move.startup - CIRCLE_TURN_TICKS;
        f.vx = turning ? 0 : f.facing * Math.min(move.circle.speed, Math.max(0, clear - past));
        if (f.frame === move.startup - CIRCLE_TURN_TICKS && past > 0) f.facing = f.facing === 1 ? -1 : 1;
      }
      if (f.frame >= move.startup + move.active + move.recovery) {
        if (airborne) setAction(f, 'jump');
        else chooseAction(f, foe);
      }
      break;
    }

    case 'throw': {
      const move = def.moves[f.move!];
      const { hold, back } = move.grab!;
      if (f.frame === hold && foe.action === 'grabbed') {
        if (s.phase === 'fight') dealDamage(s, i === 0 ? 1 : 0, move.damage);
        const dir = back ? -f.facing : f.facing;
        if (back) foe.x = f.x + dir * BACK_THROW_X * U;
        foe.y = 60 * U;
        launch(foe, dir * move.knockback);
        foe.stun = getDef(foe.def).thrownTicks ?? 0;
        s.hitstop = move.hitstop;
        s.events.push({ type: 'throw', x: foe.x, y: foe.y });
      }
      if (f.frame >= hold + THROW_RECOVERY) chooseAction(f, foe);
      break;
    }

    case 'hitstun':
    case 'blockstun':
      if (--f.stun <= 0) chooseAction(f, foe);
      break;

    case 'herded': {
      const half = def.halfWidth * U;
      const dir = f.vx > 0 ? 1 : -1;
      if (dir === 1 ? f.x >= STAGE_WIDTH - half : f.x <= half) {
        if (s.phase === 'fight') dealDamage(s, i, f.penDamage);
        launch(f, -dir * 200);
        s.hitstop = 10;
        s.events.push({ type: 'penned', x: f.x, y: 70 * U });
      } else if (--f.stun <= 0) chooseAction(f, foe);
      break;
    }

    case 'knockdown':
      if (f.y > 0) f.frame = 0;
      else if (f.frame >= (f.stun || KNOCKDOWN_TICKS)) {
        f.stun = 0;
        f.invuln = WAKEUP_INVULN;
        chooseAction(f, foe);
      }
      break;

    case 'grabbed':
    case 'ko':
    case 'win':
      break;
  }

  if (f.frame > 0) return;
  const at = { x: f.x, y: f.y, who: i };
  if (f.action === 'attack') s.events.push({ type: 'start', ...at, move: f.move! });
  if (f.action === 'jump' && f.y === 1) s.events.push({ type: 'jump', ...at }); // Any higher is the end of an air attack.
  if (f.action === 'dash' || f.action === 'backdash') s.events.push({ type: 'dash', ...at });
}

function move(s: GameState, i: 0 | 1): void {
  const f = s.fighters[i];
  f.x += f.vx + f.push;
  f.push = Math.sign(f.push) * Math.max(0, Math.abs(f.push) - FRICTION);
  if (f.y > 0) {
    f.y += f.vy;
    f.vy -= getDef(f.def).gravity;
    if (f.y <= 0) {
      f.y = 0;
      f.vy = 0;
      f.vx = 0;
      if (f.action === 'jump' || f.action === 'attack') {
        const lag = f.move ? getDef(f.def).moves[f.move].landing : undefined;
        setAction(f, 'land');
        f.stun = lag ?? LAND_TICKS;
        s.events.push({ type: 'land', x: f.x, y: 0, who: i });
      } else if (f.action === 'knockdown' || f.action === 'ko') {
        s.events.push({ type: 'fall', x: f.x, y: 0, who: i });
      }
    }
  }
}

function moveProjectiles(s: GameState): void {
  for (const p of s.projectiles) {
    const def = getDef(s.fighters[p.owner].def).moves[p.move];
    const { gravity, bounce } = def.projectile!;
    const radius = -def.hitbox.y * U;
    p.life--;
    p.x += p.vx;
    p.y += p.vy;
    p.vy -= gravity;
    if (p.y <= radius && def.projectile!.breaks) {
      p.life = 0;
      s.events.push({ type: 'smash', x: p.x, y: 0 });
    } else if (p.y <= radius) {
      p.y = radius;
      p.vy = bounce;
      s.events.push({ type: 'bounce', x: p.x, y: p.y, who: p.owner });
    }
  }
  s.projectiles = s.projectiles.filter((p) => p.life > 0 && p.x > 0 && p.x < STAGE_WIDTH);
}

function clampToStage(f: FighterState): void {
  const half = getDef(f.def).halfWidth * U;
  f.x = Math.min(STAGE_WIDTH - half, Math.max(half, f.x));
}

/** Stops the fighters standing inside each other. */
function separate(s: GameState): void {
  const [a, b] = s.fighters;
  clampToStage(a);
  clampToStage(b);
  const passThrough = ['knockdown', 'ko', 'grabbed'];
  if (passThrough.includes(a.action) || passThrough.includes(b.action)) return;
  if (isUnderground(a) || isUnderground(b) || isCircling(a) || isCircling(b)) return;
  if (Math.abs(a.y - b.y) > 90 * U) return;
  const minGap = (getDef(a.def).halfWidth + getDef(b.def).halfWidth) * U;
  const overlap = minGap - Math.abs(b.x - a.x);
  if (overlap <= 0) return;
  // Exactly level only happens mid-jump; the facing then tells us which side a came from.
  const dir = b.x === a.x ? a.facing : b.x > a.x ? 1 : -1;
  const half = Math.ceil(overlap / 2);
  a.x -= dir * half;
  b.x += dir * half;
  clampToStage(a);
  clampToStage(b);
  // If a wall stopped one of them, the other takes up the rest.
  const rest = minGap - Math.abs(b.x - a.x);
  if (rest > 0) {
    const bAtWall = dir === 1 ? b.x >= STAGE_WIDTH / 2 : b.x < STAGE_WIDTH / 2;
    if (bAtWall) a.x -= dir * rest;
    else b.x += dir * rest;
  }
}

function endRound(s: GameState, winner: 0 | 1 | null): void {
  s.winner = winner;
  if (winner !== null) s.wins[winner]++;
  s.phase = 'roundEnd';
  s.phaseTicks = 0;
}

/** Some fighters have a life to spare. Happens before anyone can be declared the winner. */
function useSpareLives(s: GameState): void {
  for (const f of s.fighters) {
    const { spareLife } = getDef(f.def);
    if (f.health > 0 || !spareLife || f.spareLifeUsed) continue;
    f.spareLifeUsed = true;
    f.health = spareLife;
    f.comboTaken = 0;
    f.action = 'knockdown'; // Already falling over, so it only has to stop being a K.O.
    s.hitstop = 24;
    s.events.push({ type: 'revive', x: f.x, y: f.y });
  }
}

function checkRoundOver(s: GameState): void {
  useSpareLives(s);
  const [a, b] = s.fighters;
  const aOut = a.health <= 0;
  const bOut = b.health <= 0;
  if (aOut || bOut) {
    s.hitstop = 24;
    const down = aOut ? a : b;
    s.events.push({ type: 'ko', x: down.x, y: down.y });
    endRound(s, aOut && bOut ? null : aOut ? 1 : 0);
    return;
  }
  if (--s.roundTicks <= 0) {
    // Compare by share of health left, since fighters have different totals.
    const diff = a.health * getDef(b.def).health - b.health * getDef(a.def).health;
    s.events.push({ type: 'timeUp', x: STAGE_WIDTH / 2, y: 0 });
    endRound(s, diff === 0 ? null : diff > 0 ? 0 : 1);
  }
}

function advancePhase(s: GameState): void {
  s.phaseTicks++;
  if (s.phase === 'intro' && s.phaseTicks >= INTRO_TICKS) {
    s.phase = 'fight';
    s.phaseTicks = 0;
    s.events.push({ type: 'fight', x: STAGE_WIDTH / 2, y: 0 });
  } else if (s.phase === 'roundEnd' || s.phase === 'matchEnd') {
    if (s.winner !== null) {
      const w = s.fighters[s.winner];
      if (s.phaseTicks > 40 && w.action === 'idle') {
        setAction(w, 'win');
        s.events.push({ type: 'celebrate', x: w.x, y: w.y, who: s.winner });
      }
    }
    if (s.phase === 'roundEnd' && s.phaseTicks >= ROUND_END_TICKS) {
      const [p, q] = s.wins;
      if (p >= WINS_NEEDED || q >= WINS_NEEDED || s.round >= MAX_ROUNDS) {
        s.phase = 'matchEnd';
        s.phaseTicks = 0;
        s.winner = p === q ? null : p > q ? 0 : 1;
        s.events.push({ type: 'matchEnd', x: STAGE_WIDTH / 2, y: 0 });
      } else {
        s.round++;
        s.phase = 'intro';
        s.phaseTicks = 0;
        s.roundTicks = ROUND_TICKS;
        s.winner = null;
        s.projectiles = [];
        const next = (slot: 0 | 1) => {
          const { def, spareLifeUsed } = s.fighters[slot];
          return { ...createFighter(def, slot), spareLifeUsed };
        };
        s.fighters = [next(0), next(1)];
      }
    }
  }
}

/** Advances the game by one tick. Pure: the previous state is left untouched. */
export function step(prev: GameState, inputs: readonly [Input, Input]): GameState {
  const s = structuredClone(prev);
  s.events = [];
  s.tick++;

  const frozen = s.hitstop > 0;
  for (const i of [0, 1] as const) {
    const raw = s.cpu[i] ? cpuInput(s, i) : inputs[i];
    readInput(s.fighters[i], s.phase === 'fight' ? raw : 0, frozen);
  }
  if (frozen) {
    s.hitstop--;
    return s;
  }

  checkThrowBreak(s);
  act(s, 0);
  act(s, 1);
  move(s, 0);
  move(s, 1);
  separate(s);
  moveProjectiles(s);
  if (s.phase === 'fight') {
    resolveCombat(s);
    checkRoundOver(s);
  }
  advancePhase(s);
  return s;
}
