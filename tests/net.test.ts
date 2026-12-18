import { describe, expect, it } from 'vitest';
import { FIGHTERS } from '../src/fighters';
import { EffectLog } from '../src/net/effects';
import { decode, encode } from '../src/net/message';
import { RollbackSession, checksum, type SessionOptions } from '../src/net/rollback';
import { withConditions, type Conditions, type Transport } from '../src/net/transport';
import { cpuInput } from '../src/sim/cpu';
import { createMatch, step } from '../src/sim/step';
import { Btn, U, type GameEvent, type GameState, type Input } from '../src/sim/types';

const TICK = 1000 / 60;

function seeded(seed: number): () => number {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 2 ** 32;
  };
}

/** Presses buttons like the CPU would, but from outside the match, as a person does. */
function bot(slot: 0 | 1, seed: number): (s: GameState) => Input {
  const brain = createMatch({ fighters: ['cockapoo', 'cockapoo'], cpu: [true, true], seed }).cpu[slot];
  return (s) => cpuInput({ ...s, cpu: slot === 0 ? [brain, null] : [null, brain] }, slot);
}

interface Options {
  link: Conditions;
  fighters?: [string, string];
  seed?: number;
  /** How fast the second side's clock runs, and how late it starts in milliseconds. */
  clock?: number;
  late?: number;
  /** Milliseconds during which the second side does nothing at all. */
  freeze?: [number, number];
  read?: [(s: GameState) => Input, (s: GameState) => Input];
  session?: Partial<SessionOptions>;
  /** Milliseconds during which nothing gets through either way. */
  blackout?: [number, number];
  ms?: number;
  onTick?: (side: 0 | 1, session: RollbackSession, result: ReturnType<RollbackSession['tick']>) => void;
}

/** Plays two sessions against each other on a pretend clock, recording what each really pressed. */
function play({ link, fighters = ['cockapoo', 'bulldog'], seed = 1, clock = 1, late = 0, freeze = [0, 0], blackout = [0, 0], read, session, ms = 40000, onTick }: Options) {
  let now = 0;
  const queue: { at: number; run: () => void }[] = [];
  const later = (run: () => void, wait: number) => void queue.push({ at: now + wait, run });
  const random = seeded(seed);
  const ends: Transport[] = [0, 1].map((i) => ({
    onMessage: null,
    send: (data) => void (now >= blackout[0] && now < blackout[1] ? 0 : ends[1 - i].onMessage?.(data)),
  }));
  const pressed: Input[][] = [[], []];
  const readers = read ?? [bot(0, seed * 31), bot(1, seed * 77)];
  const initial = createMatch({ fighters, seed });
  const sides = ([0, 1] as const).map(
    (local) => new RollbackSession({ initial, local, transport: withConditions(ends[local], link, later, random), ...session }),
  );
  const due = [0, late];
  for (; now < ms; now++) {
    for (let i = 0; i < queue.length; i++) {
      if (queue[i].at > now) continue;
      queue.splice(i--, 1)[0].run();
    }
    for (const i of [0, 1] as const) {
      if (now < due[i] || (i === 1 && now >= freeze[0] && now < freeze[1])) continue;
      const s = sides[i];
      // After a freeze the missed time is gone, as it is in the game.
      due[i] = Math.max(due[i], now - TICK) + TICK / s.speed / (i === 1 ? clock : 1);
      const result = s.tick(() => {
        const input = readers[i](s.state);
        pressed[i].push(input);
        return input;
      });
      onTick?.(i, s, result);
    }
  }
  /** The match as it should have gone, straight from the buttons pressed. */
  const truth = (frames: number): GameState => {
    const delay = session?.inputDelay ?? 2;
    let s = initial;
    for (let f = 0; f < frames; f++) s = step(s, [pressed[0][f - delay] ?? 0, pressed[1][f - delay] ?? 0]);
    return s;
  };
  return { sides, pressed, truth };
}

/** Plays a match and checks that the two sides agreed throughout and finished close together. */
function expectInStep(options: Options) {
  const result = play(options);
  const [a, b] = result.sides;
  for (const s of [a, b]) {
    expect(s.desyncedAt).toBeNull();
    // Nearly up to date, so it really has been playing.
    expect(s.frame - s.confirmed).toBeLessThanOrEqual(10);
  }
  expect(Math.abs(a.frame - b.frame)).toBeLessThanOrEqual(10);
  return result;
}

const GOOD: Conditions = { delay: 0, jitter: 0, loss: 0 };
/** The target: 150 ms round trip, uneven, losing one message in twenty. */
const TARGET: Conditions = { delay: 75, jitter: 20, loss: 0.05, duplicate: 0.02 };

describe('messages', () => {
  it('survive a round trip', () => {
    const m = { frame: 70000, ahead: -3.5, ack: -1, checkFrame: 60, checksum: 0xfedcba98, start: 69990, inputs: [0, 255, 17] };
    expect(decode(encode(m))).toEqual(m);
  });

  it('are ignored if they make no sense', () => {
    expect(decode(new Uint8Array(0))).toBeNull();
    expect(decode(new Uint8Array(21))).toBeNull();
    expect(decode(new Uint8Array(30).fill(255))).toBeNull();
  });
});

describe('rollback', () => {
  it('matches a plain run of the same buttons, whatever the connection', () => {
    for (const link of [GOOD, TARGET, { delay: 40, jitter: 40, loss: 0.2, duplicate: 0.2 }, { delay: 200, jitter: 60, loss: 0.1 }]) {
      const { sides, truth } = play({ link, ms: 30000 });
      // Let the last inputs arrive, then compare finished states at the same frame.
      for (const s of sides) {
        expect(s.desyncedAt).toBeNull();
        expect(s.frame).toBeGreaterThan(400);
      }
      const checks = sides.map((s) => (s as unknown as { latestCheck: { frame: number; checksum: number } }).latestCheck);
      for (const c of checks) {
        expect(c.frame).toBeGreaterThan(300);
        expect(checksum(truth(c.frame)), JSON.stringify(link)).toBe(c.checksum);
      }
    }
  });

  const ids = Object.keys(FIGHTERS);
  it.each(ids.map((id, i) => [id, ids[(i + 1) % ids.length]] as [string, string]))(
    'stays in step and full speed at 150 ms with 5%% loss: %s vs %s',
    (...fighters) => {
      for (const seed of [1, 2, 3]) {
        const { sides, truth } = expectInStep({ link: TARGET, fighters, seed, ms: 60000 });
        for (const s of sides) {
          expect(s.stats.rollbacks).toBeGreaterThan(20); // It did have to rewind.
          expect(s.stats.worstRollback).toBeLessThanOrEqual(8);
          expect(s.stats.stalls / s.frame).toBeLessThan(0.01);
          expect(s.frame).toBeGreaterThan(60 * 60 * 0.97);
        }
        // Something happened.
        expect(truth(1500).fighters.some((f, i) => f.health < FIGHTERS[fighters[i]].health) || truth(1500).round > 1).toBe(true);
      }
    },
    60000,
  );

  it('never has to rewind or wait on a perfect connection', () => {
    for (const { stats } of play({ link: GOOD, ms: 20000 }).sides) {
      expect(stats.stalls).toBe(0);
      expect(stats.rollbacks).toBe(0);
    }
  });

  it('keeps the clocks together when one runs fast or starts late', () => {
    for (const options of [{ clock: 1.02 }, { clock: 0.98 }, { late: 100 }]) {
      let leadTotal = 0;
      let samples = 0;
      const { sides } = expectInStep({
        link: TARGET, ...options, ms: 60000,
        onTick(side, s) {
          if (side === 0 && s.frame > 1200) {
            leadTotal += s.lead;
            samples++;
          }
        },
      });
      expect(Math.abs(leadTotal / samples), JSON.stringify(options)).toBeLessThan(2);
      for (const s of sides) expect(s.stats.stalls / s.frame).toBeLessThan(0.02);
    }
  });

  it('waits for a frozen opponent, then carries on', () => {
    let during = 0;
    const { sides } = expectInStep({
      link: TARGET, freeze: [10000, 14000], ms: 30000,
      onTick: (side, s) => void (side === 0 && s.stats.stalls > 150 && (during = during || s.frame)),
    });
    expect(during).toBeGreaterThan(0);
    expect(sides[0].frame).toBeGreaterThan(during + 600);
  });

  it('recovers when the connection drops completely for a while', () => {
    const { sides } = expectInStep({ link: TARGET, blackout: [10000, 13000], ms: 30000 });
    for (const s of sides) {
      expect(s.stats.stalls).toBeGreaterThan(120);
      expect(s.frame).toBeGreaterThan(60 * 25);
    }
  });

  it('notices when the two sides disagree', () => {
    const ends: Transport[] = [0, 1].map((i) => ({ onMessage: null, send: (data) => ends[1 - i].onMessage?.(data) }));
    const start = createMatch({ fighters: ['cockapoo', 'bulldog'] });
    const other = structuredClone(start);
    other.fighters[0].health--;
    const sides = [new RollbackSession({ initial: start, local: 0, transport: ends[0] }), new RollbackSession({ initial: other, local: 1, transport: ends[1] })];
    for (let t = 0; t < 80; t++) sides.forEach((s) => s.tick(() => 0));
    expect(sides.map((s) => s.desyncedAt)).toEqual([60, 60]);
  });

  it('keeps nothing it no longer needs', () => {
    const { sides } = play({ link: TARGET, ms: 60000 });
    for (const s of sides)
      for (const [name, value] of Object.entries(s))
        if (value instanceof Map) expect(value.size, name).toBeLessThan(40);
  });
});

describe('effects', () => {
  const hit = (target: 0 | 1, x = 0): GameEvent => ({ type: 'hit', x, y: 0, target, strength: 5 });
  const state = (...events: GameEvent[]) => ({ events }) as GameState;

  it('plays a replayed event once, even if it moves a little', () => {
    const log = new EffectLog();
    const { play: first } = log.update(10, [state(hit(1))], 5);
    expect(first).toHaveLength(1);
    expect(log.update(10, [state(hit(1)), state()], 5)).toEqual({ play: [], cancel: [] });
    expect(log.update(10, [state(), state(hit(1)), state()], 5)).toEqual({ play: [], cancel: [] });
    expect(log.update(10, [state(), state(), state(), state()], 9).cancel).toEqual([first[0].id]);
  });

  it('swaps a hit for a block if that is what really happened', () => {
    const log = new EffectLog();
    const [{ id }] = log.update(10, [state(hit(1))], 5).play;
    const block: GameEvent = { type: 'block', x: 0, y: 0, target: 1, strength: 5 };
    const { play, cancel } = log.update(10, [state(block), state()], 10);
    expect(play.map((e) => e.event)).toEqual([block]);
    expect(cancel).toEqual([id]);
  });

  it('holds a K.O. back until it is certain', () => {
    const log = new EffectLog();
    const ko: GameEvent = { type: 'ko', x: 0, y: 0 };
    expect(log.update(10, [state(ko)], 5)).toEqual({ play: [], cancel: [] });
    expect(log.update(11, [state()], 9).play).toEqual([]);
    expect(log.update(12, [state()], 10).play.map((e) => e.event)).toEqual([ko]);
    expect(log.update(13, [state()], 11).play).toEqual([]);
  });

  it('shows both sides the same effects as a plain run, over a bad connection', () => {
    const shown: Map<number, GameEvent>[] = [new Map(), new Map()];
    let cancelled = 0;
    const { sides, pressed } = expectInStep({
      link: TARGET, ms: 60000, seed: 5,
      onTick(side, _, { play, cancel }) {
        for (const e of play) {
          expect(shown[side].has(e.id)).toBe(false);
          shown[side].set(e.id, e.event);
        }
        for (const id of cancel) {
          expect(shown[side].delete(id)).toBe(true);
          cancelled++;
        }
      },
    });
    expect(cancelled).toBeGreaterThan(0);
    sides.forEach((s, side) => {
      const real: GameEvent[] = [];
      let plain = createMatch({ fighters: ['cockapoo', 'bulldog'], seed: 5 });
      for (let f = 0; f <= s.confirmed; f++) {
        plain = step(plain, [pressed[0][f - 2] ?? 0, pressed[1][f - 2] ?? 0]);
        real.push(...plain.events);
      }
      const count = (events: Iterable<GameEvent>) => {
        const out: Record<string, number> = {};
        for (const e of events) out[e.type] = (out[e.type] ?? 0) + 1;
        return out;
      };
      const [wanted, got] = [count(real), count(shown[side].values())];
      expect(real.length).toBeGreaterThan(50);
      // The last few frames are still a guess, so allow for one thing in flight.
      for (const type of Object.keys({ ...wanted, ...got }))
        expect(Math.abs((wanted[type] ?? 0) - (got[type] ?? 0)), `${type} on side ${side}`).toBeLessThanOrEqual(1);
    });
  });

  it('lets a late block undo a hit', () => {
    // Side 1 blocks at the last moment, which side 0 only finds out about afterwards.
    const initial = createMatch({ fighters: ['cockapoo', 'bulldog'] });
    initial.phase = 'fight';
    initial.fighters[0].x = 400 * U;
    initial.fighters[1].x = 490 * U;
    const ends: Transport[] = [0, 1].map((i) => ({ onMessage: null, send: (data) => ends[1 - i].onMessage?.(data) }));
    const held: Uint8Array[] = [];
    const slow: Transport = { onMessage: null, send: (d) => held.push(d) };
    const a = new RollbackSession({ initial, local: 0, transport: ends[0], inputDelay: 0 });
    const b = new RollbackSession({ initial, local: 1, transport: slow, inputDelay: 0 });
    const seen: string[] = [];
    let cancelled = 0;
    for (let t = 0; t < 8; t++) {
      a.tick(() => (t === 0 ? Btn.Light : 0)).play.forEach((e) => seen.push(e.event.type));
      b.tick(() => Btn.Right);
    }
    expect(seen).toEqual(['start', 'swing', 'hit']);
    held.forEach((d) => ends[0].onMessage!(d));
    const r = a.tick(() => 0);
    r.play.forEach((e) => seen.push(e.event.type));
    cancelled += r.cancel.length;
    expect(seen).toEqual(['start', 'swing', 'hit', 'block']);
    expect(cancelled).toBe(1);
    expect(a.state.fighters[1].health).toBe(FIGHTERS.bulldog.health);
  });
});
