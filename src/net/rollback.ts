import { step } from '../sim/step';
import type { GameState, Input } from '../sim/types';
import { EffectLog, type Effect } from './effects';
import { decode, encode } from './message';
import type { Transport } from './transport';

/** How often the two sides compare notes. */
export const CHECK_EVERY = 60;

export interface SessionOptions {
  /** Both sides must start from identical states, with no CPU players. */
  initial: GameState;
  /** Which fighter this side controls. */
  local: 0 | 1;
  transport: Transport;
  /** Frames between pressing a button and it taking effect. Hides some of the lag. */
  inputDelay?: number;
  /** How many frames to guess the other side's input for before waiting for it. */
  maxPrediction?: number;
}

export interface TickResult {
  /** False if it had to wait for the other side. */
  advanced: boolean;
  /** Effects to start, and the ids of ones that turned out not to have happened. */
  play: Effect[];
  cancel: number[];
}

export interface SessionStats {
  /** Frames replayed on the last tick, the most ever, and how many rewinds there have been. */
  lastRollback: number;
  worstRollback: number;
  rollbacks: number;
  /** Ticks spent waiting. */
  stalls: number;
}

/** A short fingerprint of a state (32-bit FNV-1a). */
export function checksum(state: GameState): number {
  const text = JSON.stringify(state);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

/**
 * One side of an online match. Runs the game straight away on a guess at the other side's input,
 * and when the real one turns out to be different, goes back and replays from there.
 */
export class RollbackSession {
  readonly local: 0 | 1;
  /** The number of frames played so far, which is also the next one to play. */
  frame = 0;
  readonly stats: SessionStats = { lastRollback: 0, worstRollback: 0, rollbacks: 0, stalls: 0 };
  /** The frame at which the two sides were found to disagree. There's no recovering from it. */
  desyncedAt: number | null = null;

  private readonly transport: Transport;
  private readonly inputDelay: number;
  private readonly maxPrediction: number;
  /** The state at the start of each frame that could still be needed. */
  private states = new Map<number, GameState>();
  private localInputs = new Map<number, Input>();
  private remoteInputs = new Map<number, Input>();
  /** What the other side was taken to be pressing, right or wrong. */
  private guesses = new Map<number, Input>();
  /** The last frame with a real remote input, with none missing before it, and that input. */
  private remoteFrame = -1;
  private lastRemoteInput: Input = 0;
  /** The last local input the other side is known to have. */
  private acked = -1;
  /** The earliest wrong guess not yet put right. */
  private wrongFrom: number | null = null;
  private inbox: Uint8Array[] = [];
  private effects = new EffectLog();

  private nextCheck = CHECK_EVERY;
  private checks = new Map<number, number>();
  private latestCheck = { frame: -1, checksum: 0 };
  private theirCheck = { frame: -1, checksum: 0 };

  /** Newest frame the other side has mentioned, to ignore clock readings that arrive out of order. */
  private newestHeard = -1;
  private ahead = 0;
  private theirAhead = 0;

  constructor({ initial, local, transport, inputDelay = 2, maxPrediction = 8 }: SessionOptions) {
    if (initial.cpu.some((c) => c)) throw new Error('Online matches have no CPU players');
    this.local = local;
    this.transport = transport;
    this.inputDelay = inputDelay;
    this.maxPrediction = maxPrediction;
    this.states.set(0, initial);
    for (let f = 0; f < inputDelay; f++) this.localInputs.set(f, 0);
    transport.onMessage = (data) => this.inbox.push(data);
  }

  /** The present, guesses included. */
  get state(): GameState {
    return this.states.get(this.frame)!;
  }

  /** The last frame whose inputs are all known. Nothing up to here can change. */
  get confirmed(): number {
    return Math.min(this.remoteFrame, this.frame - 1);
  }

  /** How many frames this side is ahead of the other, with the lag cancelled out. */
  get lead(): number {
    return (this.ahead - this.theirAhead) / 2;
  }

  /** How fast to run. The side that is ahead eases off until the other catches up. */
  get speed(): number {
    return this.lead > 0.5 ? Math.max(0.9, 1 - this.lead * 0.02) : 1;
  }

  /** Call 60 times a second, even while waiting. `read` is only called if there's a frame to use it on. */
  tick(read: () => Input): TickResult {
    for (const data of this.inbox.splice(0)) this.receive(data);

    const from = this.wrongFrom ?? this.frame;
    const replayed = this.frame - from;
    this.wrongFrom = null;
    const after: GameState[] = [];
    for (let f = from; f < this.frame; f++) after.push(this.simulate(f));
    this.stats.lastRollback = replayed;
    if (replayed > 0) {
      this.stats.rollbacks++;
      this.stats.worstRollback = Math.max(this.stats.worstRollback, replayed);
    }

    const advanced = this.frame - this.remoteFrame <= this.maxPrediction;
    if (advanced) {
      this.localInputs.set(this.frame + this.inputDelay, read());
      after.push(this.simulate(this.frame));
      this.frame++;
    } else {
      this.stats.stalls++;
    }

    const effects = this.effects.update(from, after, this.confirmed);
    this.check();
    this.forget();
    this.send(); // While waiting too, or two lost messages could leave both sides stuck.
    return { advanced, ...effects };
  }

  private simulate(frame: number): GameState {
    const mine = this.localInputs.get(frame)!;
    const theirs = this.remoteInputs.get(frame) ?? this.lastRemoteInput;
    this.guesses.set(frame, theirs);
    const next = step(this.states.get(frame)!, this.local === 0 ? [mine, theirs] : [theirs, mine]);
    this.states.set(frame + 1, next);
    return next;
  }

  private receive(data: Uint8Array): void {
    const m = decode(data);
    if (!m) return;
    this.acked = Math.max(this.acked, Math.min(m.ack, this.frame + this.inputDelay));
    if (m.start <= this.remoteFrame + 1) {
      // Skip the ones repeated from earlier messages.
      for (let i = this.remoteFrame + 1 - m.start; i < m.inputs.length; i++) {
        const frame = ++this.remoteFrame;
        const input = m.inputs[i];
        this.remoteInputs.set(frame, input);
        this.lastRemoteInput = input;
        if (frame < this.frame && this.guesses.get(frame) !== input) this.wrongFrom ??= frame;
      }
    }
    if (m.frame > this.newestHeard) {
      const first = this.newestHeard < 0;
      this.newestHeard = m.frame;
      const ahead = this.frame - m.frame;
      this.ahead = first ? ahead : this.ahead + (ahead - this.ahead) * 0.1;
      this.theirAhead = m.ahead;
    }
    if (m.checkFrame > this.theirCheck.frame) this.theirCheck = { frame: m.checkFrame, checksum: m.checksum };
  }

  /** Fingerprints states once they're final, and compares with the other side's. */
  private check(): void {
    while (this.nextCheck <= this.confirmed + 1) {
      const frame = this.nextCheck;
      this.latestCheck = { frame, checksum: checksum(this.states.get(frame)!) };
      this.checks.set(frame, this.latestCheck.checksum);
      this.nextCheck += CHECK_EVERY;
    }
    const mine = this.checks.get(this.theirCheck.frame);
    if (mine === undefined) return;
    if (mine !== this.theirCheck.checksum) this.desyncedAt ??= this.theirCheck.frame;
    for (const frame of this.checks.keys()) if (frame <= this.theirCheck.frame) this.checks.delete(frame);
  }

  /** Drops whatever can't be needed again. */
  private forget(): void {
    const settled = this.confirmed + 1;
    const drop = (map: Map<number, unknown>, before: number) => {
      for (const frame of map.keys()) if (frame < before) map.delete(frame);
    };
    drop(this.states, settled);
    drop(this.guesses, settled);
    drop(this.remoteInputs, settled);
    drop(this.localInputs, Math.min(settled, this.acked + 1));
  }

  /** Repeats every input not yet acknowledged, so a lost message costs nothing. */
  private send(): void {
    const inputs: Input[] = [];
    const start = this.acked + 1;
    for (let f = start; this.localInputs.has(f); f++) inputs.push(this.localInputs.get(f)!);
    this.transport.send(
      encode({
        frame: this.frame, ahead: this.ahead, ack: this.remoteFrame,
        checkFrame: this.latestCheck.frame, checksum: this.latestCheck.checksum,
        start, inputs,
      }),
    );
  }
}
