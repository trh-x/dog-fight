import { describe, expect, it } from 'vitest';
import { FIGHTERS } from '../src/fighters';
import { STAGE_WIDTH } from '../src/sim/combat';
import { MAX_ROUNDS, createMatch, step } from '../src/sim/step';
import { Btn, U, type Difficulty, type GameEvent, type GameState, type MoveId } from '../src/sim/types';

/** Every fighter against every other, both ways round. */
const IDS = Object.keys(FIGHTERS);
const PAIRS = IDS.flatMap((a) => IDS.filter((b) => b !== a).map((b) => [a, b]));

/** What came of the fighting this tick, leaving out events that only say who moved. */
const MOTION: GameEvent['type'][] = ['start', 'swing', 'jump', 'dash', 'land', 'fall', 'bounce', 'celebrate', 'fight', 'timeUp', 'matchEnd'];
const outcomes = (s: GameState) => s.events.filter((e) => !MOTION.includes(e.type));

/** A match already in the fight phase with the fighters `gap` pixels apart, centre to centre. */
function fight(p1 = 'cockapoo', p2 = 'bulldog', gap = 90): GameState {
  let s = createMatch({ fighters: [p1, p2] });
  while (s.phase !== 'fight') s = step(s, [0, 0]);
  s.fighters[0].x = 400 * U;
  s.fighters[1].x = (400 + gap) * U;
  return s;
}

function run(s: GameState, ticks: number, p1: number | ((t: number, s: GameState) => number) = 0, p2 = 0) {
  const events = [];
  for (let t = 0; t < ticks; t++) {
    s = step(s, [typeof p1 === 'function' ? p1(t, s) : p1, p2]);
    events.push(...outcomes(s));
  }
  return { s, events };
}

const tap = (button: number) => (t: number) => (t === 0 ? button : 0);

describe('determinism', () => {
  it('gives identical state for the same seed and inputs, without mutating the input state', () => {
    const play = () => {
      let s = createMatch({ fighters: ['cockapoo', 'bulldog'], cpu: [true, true], seed: 42 });
      for (let i = 0; i < 3000; i++) s = step(s, [0, 0]);
      return s;
    };
    expect(play()).toEqual(play());
    const s = fight();
    const copy = structuredClone(s);
    step(s, [Btn.Light, Btn.Left]);
    expect(s).toEqual(copy);
  });

  it('keeps every number an integer', () => {
    let s = createMatch({ fighters: ['cockapoo', 'bulldog'], cpu: [true, true], seed: 9 });
    for (let i = 0; i < 2000; i++) {
      s = step(s, [0, 0]);
      for (const f of s.fighters)
        for (const v of [f.x, f.y, f.vx, f.vy, f.push, f.health]) expect(Number.isInteger(v)).toBe(true);
    }
  });
});

describe('combat', () => {
  it('hits on the first active frame and only once', () => {
    const { light } = FIGHTERS.cockapoo.moves;
    const start = fight();
    const before = run(start, light.startup, tap(Btn.Light));
    expect(before.events).toHaveLength(0);
    const after = run(start, 40, tap(Btn.Light));
    expect(after.events.filter((e) => e.type === 'hit')).toHaveLength(1);
    expect(after.s.fighters[1].health).toBe(FIGHTERS.bulldog.health - light.damage);
  });

  it('whiffs out of range', () => {
    expect(run(fight('cockapoo', 'bulldog', 300), 40, tap(Btn.Light)).events).toHaveLength(0);
  });

  it('is blocked by holding away', () => {
    const { s, events } = run(fight(), 12, tap(Btn.Light), Btn.Right);
    expect(events.map((e) => e.type)).toEqual(['block']);
    expect(s.fighters[1].health).toBe(FIGHTERS.bulldog.health);
  });

  it('lets the grab beat blocking', () => {
    const { s, events } = run(fight('bulldog', 'cockapoo', 75), 60, tap(Btn.Special), Btn.Right);
    expect(events.map((e) => e.type)).toEqual(['grab', 'throw']);
    expect(s.fighters[1].health).toBe(FIGHTERS.cockapoo.health - FIGHTERS.bulldog.moves.special.damage);
  });

  it('cannot grab a jumping opponent', () => {
    const start = run(fight('bulldog', 'cockapoo', 75), 6, 0, Btn.Up).s;
    expect(run(start, 30, tap(Btn.Special)).events).toHaveLength(0);
  });

  it('breaks simultaneous grabs', () => {
    const start = fight('bulldog', 'bulldog', 90);
    const s = step(start, [Btn.Special, Btn.Special]);
    expect(run(s, 40).events.map((e) => e.type)).toEqual(['tech']);
  });

  it('lets the cockapoo duck under the bulldog slap', () => {
    const start = fight('bulldog', 'cockapoo', 80);
    expect(run(start, 30, tap(Btn.Light), Btn.Down).events).toHaveLength(0);
    expect(run(start, 30, tap(Btn.Light)).events).toHaveLength(1);
  });

  it('combos light > heavy > special on the cockapoo, even against someone trying to block', () => {
    const order: Partial<Record<MoveId, number>> = { light: Btn.Heavy, heavy: Btn.Special };
    for (const gap of [72, 90, 110]) {
      let s = step(fight('cockapoo', 'bulldog', gap), [Btn.Light, 0]);
      const types: string[] = [];
      for (let t = 0; t < 120; t++) {
        const f = s.fighters[0];
        const next = f.hasHit && f.move && s.hitstop === 0 ? (order[f.move] ?? 0) : 0;
        s = step(s, [next, types.length ? Btn.Right : 0]);
        types.push(...outcomes(s).map((e) => e.type));
      }
      expect(types, `gap ${gap}`).toEqual(['hit', 'hit', 'hit']);
    }
  });

  it('has no light-attack infinite, even in the corner', () => {
    for (const [a, b] of PAIRS) {
      const s = fight(a, b, 80);
      s.fighters[1].x = STAGE_WIDTH - FIGHTERS[b].halfWidth * U;
      s.fighters[0].x = s.fighters[1].x - 80 * U;
      let max = 0;
      run(s, 400, (t, now) => {
        max = Math.max(max, now.fighters[1].comboTaken);
        return t % 2 ? Btn.Light : 0;
      });
      expect(max).toBe(1);
    }
  });
});

describe('directional moves', () => {
  const types = (events: { type: string }[]) => events.map((e) => e.type);

  it.each([
    [Btn.Light, 'light'],
    [Btn.Down | Btn.Light, 'crouchLight'],
    [Btn.Down | Btn.Heavy, 'crouchHeavy'],
    [Btn.Down | Btn.Special, 'downSpecial'],
    [Btn.Left | Btn.Special, 'backSpecial'],
    [Btn.Right | Btn.Special, 'special'],
  ])('input %i gives %s', (input, move) => {
    expect(step(fight('cockapoo', 'bulldog', 300), [input, 0]).fighters[0].move).toBe(move);
  });

  it('reads back relative to facing', () => {
    expect(step(fight(), [0, Btn.Right | Btn.Special]).fighters[1].move).toBe('backSpecial');
  });

  it('needs lows blocked crouching and overheads blocked standing', () => {
    const low = tap(Btn.Down | Btn.Light);
    expect(types(run(fight(), 20, low, Btn.Right).events)).toEqual(['hit']);
    expect(types(run(fight(), 20, low, Btn.Right | Btn.Down).events)).toEqual(['block']);
    // Cornered, so that holding away doesn't walk out of range.
    const cornered = fight();
    cornered.fighters[1].x = STAGE_WIDTH - FIGHTERS.bulldog.halfWidth * U;
    cornered.fighters[0].x = cornered.fighters[1].x - 80 * U;
    const overhead = (t: number) => (t === 0 ? Btn.Up : t === 28 ? Btn.Heavy : 0);
    expect(types(run(cornered, 50, overhead, Btn.Right | Btn.Down).events)).toEqual(['hit']);
    expect(types(run(cornered, 50, overhead, Btn.Right).events)).toEqual(['block']);
  });

  it('throws one ball at a time, which hits from range and can be blocked', () => {
    const ball = tap(Btn.Left | Btn.Special);
    const far = () => fight('cockapoo', 'bulldog', 350);
    expect(types(run(far(), 90, ball).events)).toEqual(['hit']);
    const blocked = run(far(), 90, ball, Btn.Right);
    expect(types(blocked.events)).toEqual(['block']);
    expect(blocked.s.projectiles).toHaveLength(0);
    run(fight('cockapoo', 'bulldog', 500), 130, (t, s) => {
      expect(s.projectiles.length).toBeLessThanOrEqual(1);
      return t % 2 ? Btn.Left | Btn.Special : 0;
    });
  });

  it('ducks under high attacks while picking the ball up', () => {
    const slap = (ballAt: number) => {
      const start = step(fight('bulldog', 'cockapoo', 85), [Btn.Light, 0]);
      let s = start;
      const seen: string[] = [];
      for (let t = 1; t < 12; t++) {
        s = step(s, [0, t === ballAt ? Btn.Right | Btn.Special : 0]);
        seen.push(...types(outcomes(s)));
      }
      return seen;
    };
    expect(slap(4)).toEqual([]);
    expect(slap(99)).toEqual(['hit']);
  });

  it('cancels out balls that meet', () => {
    const s = step(fight('cockapoo', 'cockapoo', 400), [Btn.Left | Btn.Special, Btn.Right | Btn.Special]);
    expect(types(run(s, 90).events)).toEqual(['clash']);
  });

  it('lets Bull Rush absorb one hit but not two', () => {
    const start = fight('bulldog', 'cockapoo', 95);
    const rush = step(start, [Btn.Left | Btn.Special, Btn.Light]);
    const once = run(rush, 60);
    expect(types(once.events)).toEqual(['armour', 'hit']);
    expect(once.s.fighters[0].health).toBe(FIGHTERS.bulldog.health - 2);
    let s = rush;
    const seen: string[] = [];
    for (let t = 0; t < 40; t++) {
      s = step(s, [0, t === 5 ? Btn.Heavy : 0]);
      seen.push(...types(outcomes(s)));
    }
    expect(seen.slice(0, 2)).toEqual(['armour', 'hit']);
  });

  it('makes Sky Scamper rise through attacks, then land with a punishable recovery', () => {
    const s = step(fight('cockapoo', 'bulldog', 300), [Btn.Down | Btn.Special, 0]);
    expect(s.fighters[0].invuln).toBeGreaterThan(0);
    let peak = 0;
    let landTicks = 0;
    run(s, 90, (_, now) => {
      peak = Math.max(peak, now.fighters[0].y);
      if (now.fighters[0].action === 'land') landTicks++;
      return 0;
    });
    expect(peak).toBeGreaterThan(100 * U);
    expect(landTicks).toBeGreaterThanOrEqual(15);
  });

  it('has no low-attack infinite in the corner', () => {
    for (const [a, b] of PAIRS) {
      const s = fight(a, b, 80);
      s.fighters[1].x = STAGE_WIDTH - FIGHTERS[b].halfWidth * U;
      s.fighters[0].x = s.fighters[1].x - 80 * U;
      let max = 0;
      run(s, 400, (t, now) => {
        max = Math.max(max, now.fighters[1].comboTaken);
        return Btn.Down | (t % 2 ? Btn.Light : 0);
      });
      expect(max).toBe(1);
    }
  });
});

describe('throws', () => {
  const THROW = Btn.Light | Btn.Heavy;
  const types = (events: { type: string }[]) => events.map((e) => e.type);

  it('beats blocking, for both dogs', () => {
    for (const [a, b] of PAIRS) {
      const { s, events } = run(fight(a, b, 75), 50, tap(THROW), Btn.Right | Btn.Down);
      expect(types(events)).toEqual(['grab', 'throw']);
      expect(s.fighters[1].health).toBe(FIGHTERS[b].health - FIGHTERS[a].moves.throw.damage);
    }
  });

  it('accepts the two buttons a few ticks apart, in either order', () => {
    for (const [first, second] of [[Btn.Light, Btn.Heavy], [Btn.Heavy, Btn.Light]]) {
      for (const apart of [1, 2, 3]) {
        const { events } = run(fight('cockapoo', 'bulldog', 75), 50, (t) => (t < apart ? first : t === apart ? first | second : 0));
        expect(types(events), `${apart} apart`).toEqual(['grab', 'throw']);
      }
    }
  });

  it('sends the victim the right way', () => {
    const forward = run(fight('cockapoo', 'bulldog', 75), 80, tap(THROW)).s.fighters;
    expect(forward[1].x).toBeGreaterThan(forward[0].x);
    const back = run(fight('cockapoo', 'bulldog', 75), 80, tap(THROW | Btn.Left)).s.fighters;
    expect(back[1].x).toBeLessThan(back[0].x);
  });

  it('can be broken in time from either side, but not late', () => {
    const attempt = (breakAt: number, thrower: 0 | 1) => {
      let s = fight('cockapoo', 'cockapoo', 70);
      const seen: string[] = [];
      for (let t = 0; t < 60; t++) {
        const inputs: [number, number] = [0, 0];
        if (t === 0) inputs[thrower] = THROW;
        if (t === breakAt) inputs[1 - thrower] = THROW;
        s = step(s, inputs);
        seen.push(...types(outcomes(s)));
      }
      return { seen, health: s.fighters[1 - thrower].health };
    };
    for (const thrower of [0, 1] as const) {
      expect(attempt(12, thrower)).toEqual({ seen: ['grab', 'tech'], health: 100 });
      expect(attempt(2, thrower)).toEqual({ seen: ['tech'], health: 100 });
      expect(attempt(20, thrower).seen).toEqual(['grab', 'throw']);
    }
  });

  it('lets the one-key throw break throws while another attack is held', () => {
    for (const held of [Btn.Light, Btn.Heavy]) {
      let s = fight('cockapoo', 'cockapoo', 66);
      s.fighters[0].prevInput = held;
      const seen: string[] = [];
      for (let t = 0; t < 50; t++) {
        s = step(s, [held | (t === 10 ? Btn.Throw : 0), t === 0 ? Btn.Throw : 0]);
        seen.push(...types(outcomes(s)));
      }
      expect(seen).toEqual(['grab', 'tech']);
    }
  });

  it('cannot break the Squeaky Toy Slam', () => {
    let s = fight('bulldog', 'cockapoo', 75);
    const seen: string[] = [];
    for (let t = 0; t < 60; t++) {
      s = step(s, [t === 0 ? Btn.Special : 0, t === 13 ? THROW : 0]);
      seen.push(...types(outcomes(s)));
    }
    expect(seen).toEqual(['grab', 'throw']);
  });

  it('loses to a strike and misses jumpers and distant opponents', () => {
    let s = fight('cockapoo', 'cockapoo', 70);
    s = step(s, [THROW, Btn.Light]);
    expect(types(run(s, 10).events)).toEqual(['hit']);
    const jumping = run(fight('cockapoo', 'bulldog', 75), 6, 0, Btn.Up).s;
    expect(run(jumping, 30, tap(THROW)).events).toHaveLength(0);
    expect(run(fight('cockapoo', 'bulldog', 130), 30, tap(THROW)).events).toHaveLength(0);
  });

  it('back throws out of the corner without leaving the stage', () => {
    const s = fight('cockapoo', 'bulldog', 75);
    s.fighters[0].x = FIGHTERS.cockapoo.halfWidth * U;
    s.fighters[1].x = s.fighters[0].x + 75 * U;
    const end = run(s, 160, tap(THROW | Btn.Left)).s;
    for (const f of end.fighters) expect(f.x).toBeGreaterThanOrEqual(FIGHTERS[f.def].halfWidth * U);
    expect(Math.abs(end.fighters[0].x - end.fighters[1].x)).toBeGreaterThanOrEqual(70 * U);
  });
});

describe('movement', () => {
  it('dashes on a double tap', () => {
    const start = fight('cockapoo', 'bulldog', 400);
    const { s } = run(start, 5, (t) => (t === 0 || t === 3 ? Btn.Right : 0));
    expect(s.fighters[0].action).toBe('dash');
  });

  it('keeps the full protection of getting up when backdashing', () => {
    let s = fight('cockapoo', 'cockapoo', 300);
    s.fighters[0].action = 'knockdown';
    s.fighters[0].frame = 0;
    for (let t = 0; s.fighters[0].action === 'knockdown'; t++) s = step(s, [t === 26 || t === 29 ? Btn.Left : 0, 0]);
    expect(s.fighters[0].action).toBe('backdash');
    expect(s.fighters[0].invuln).toBe(12);
  });

  it('turns to face the opponent after jumping over them', () => {
    const { s } = run(fight('cockapoo', 'bulldog', 100), 60, (t) => (t < 5 ? Btn.Up | Btn.Right : 0));
    expect(s.fighters[0].x).toBeGreaterThan(s.fighters[1].x);
    expect(s.fighters[0].facing).toBe(-1);
    expect(s.fighters[1].facing).toBe(1);
  });

  it('keeps fighters on stage and apart on the ground in CPU matches', () => {
    for (let seed = 1; seed <= 10; seed++) {
      let s = createMatch({ fighters: ['cockapoo', 'bulldog'], cpu: [true, true], seed });
      for (let i = 0; i < 4000; i++) {
        s = step(s, [0, 0]);
        for (const f of s.fighters) {
          const half = FIGHTERS[f.def].halfWidth * U;
          expect(f.x).toBeGreaterThanOrEqual(half);
          expect(f.x).toBeLessThanOrEqual(STAGE_WIDTH - half);
          expect(f.y).toBeGreaterThanOrEqual(0);
        }
        const [a, b] = s.fighters;
        const solid = [a, b].every((f) => !['knockdown', 'ko', 'grabbed'].includes(f.action));
        if (solid && a.y === 0 && b.y === 0) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(70 * U);
      }
    }
  });
});

describe('rounds', () => {
  it('ends the round on a KO and the match after two wins', () => {
    let s = fight();
    for (let round = 1; round <= 2; round++) {
      while (s.phase !== 'fight') s = step(s, [0, 0]);
      s.fighters[0].x = 400 * U;
      s.fighters[1].x = 490 * U;
      s.fighters[1].health = 1;
      s = run(s, 12, tap(Btn.Light)).s;
      expect(s.phase).toBe('roundEnd');
      expect(s.fighters[1].action).toBe('ko');
      expect(s.wins).toEqual([round, 0]);
    }
    s = run(s, 400).s;
    expect(s.phase).toBe('matchEnd');
    expect(s.winner).toBe(0);
  });

  it('decides a timeout by share of health left', () => {
    const s = fight('cockapoo', 'bulldog', 300);
    s.roundTicks = 1;
    // The bulldog has more health left, but a smaller share of it.
    s.fighters[0].health = Math.floor(FIGHTERS.cockapoo.health * 0.9);
    s.fighters[1].health = Math.floor(FIGHTERS.bulldog.health * 0.88);
    expect(s.fighters[1].health).toBeGreaterThan(s.fighters[0].health);
    expect(step(s, [0, 0]).winner).toBe(0);
  });

  it('counts a double KO as a draw', () => {
    const s = fight('cockapoo', 'cockapoo', 80);
    s.fighters[0].health = s.fighters[1].health = 1;
    const after = run(step(s, [Btn.Light, Btn.Light]), 20).s;
    expect(after.phase).toBe('roundEnd');
    expect(after.winner).toBeNull();
    expect(after.wins).toEqual([0, 0]);
  });

  it('ends the match even if every round is a draw', () => {
    let s = createMatch({ fighters: ['cockapoo', 'bulldog'] });
    for (let i = 0; i < 30000 && s.phase !== 'matchEnd'; i++) {
      if (s.phase === 'fight') s.roundTicks = 1;
      s = step(s, [0, 0]);
    }
    expect(s.phase).toBe('matchEnd');
    expect(s.round).toBe(MAX_ROUNDS);
    expect(s.winner).toBeNull();
  });
});

describe('counter', () => {
  const types = (events: { type: string }[]) => events.map((e) => e.type);
  /** The dachshund plays dead on tick 0; the cockapoo does `input` on tick `at`. */
  const bait = (input: number, at: number, gap = 80) => {
    let s = fight('dachshund', 'cockapoo', gap);
    const seen: string[] = [];
    for (let t = 0; t < 110; t++) {
      s = step(s, [t === 0 ? Btn.Special : 0, t === at ? input : 0]);
      seen.push(...types(outcomes(s)));
    }
    return { seen, health: s.fighters.map((f) => f.health) };
  };
  const { special } = FIGHTERS.dachshund.moves;

  it('turns any strike back on the attacker', () => {
    for (const input of [Btn.Light, Btn.Heavy, Btn.Special, Btn.Down | Btn.Light])
      expect(bait(input, 6)).toEqual({
        seen: ['counter', 'hit'],
        health: [FIGHTERS.dachshund.health, FIGHTERS.cockapoo.health - special.damage],
      });
  });

  it('loses to throws, and to waiting it out', () => {
    expect(bait(Btn.Light | Btn.Heavy, 6).seen).toEqual(['grab', 'throw']);
    expect(bait(Btn.Light, special.startup + special.active).seen).toEqual(['hit']);
  });

  it('is not hit by a ball landing on the same tick as the strike', () => {
    let s = fight('dachshund', 'cockapoo', 80);
    const seen: string[] = [];
    for (let t = 0; t < 14; t++) {
      if (t === 10) s.projectiles = [{ owner: 1, move: 'backSpecial', x: s.fighters[0].x + 600, y: 5000, vx: -620, vy: 0, life: 50 }];
      s = step(s, [t === 0 ? Btn.Special : 0, t === 6 ? Btn.Light : 0]);
      seen.push(...types(outcomes(s)));
    }
    expect(seen).toEqual(['counter', 'hit', 'block']);
    expect(s.fighters[0].health).toBe(FIGHTERS.dachshund.health);
  });

  it('shrugs off projectiles without hurting anyone', () => {
    const { seen, health } = bait(Btn.Right | Btn.Special, 0, 130);
    expect(seen).toEqual(['block']);
    expect(health).toEqual([FIGHTERS.dachshund.health, FIGHTERS.cockapoo.health]);
  });
});

describe('burrow', () => {
  const types = (events: { type: string }[]) => events.map((e) => e.type);
  const dig = (t: number) => (t === 0 ? Btn.Left | Btn.Special : 0);

  it('surfaces under a distant opponent', () => {
    expect(types(run(fight('dachshund', 'bulldog', 350), 70, dig).events)).toEqual(['hit']);
    const cornered = fight('dachshund', 'bulldog', 350);
    cornered.fighters[1].x = STAGE_WIDTH - FIGHTERS.bulldog.halfWidth * U;
    cornered.fighters[0].x = cornered.fighters[1].x - 350 * U;
    expect(types(run(cornered, 70, dig, Btn.Right).events)).toEqual(['block']);
  });

  it('cannot be hit underground, and can be jumped', () => {
    const start = fight('dachshund', 'cockapoo', 90);
    const mash = (from: number, to: number) => {
      let s = start;
      const seen: string[] = [];
      for (let t = 0; t < 43; t++) {
        s = step(s, [dig(t), t >= from && t < to && t % 2 ? Btn.Light : 0]);
        seen.push(...types(outcomes(s)));
      }
      return seen;
    };
    expect(mash(9, 34)).toEqual([]);
    let s = fight('dachshund', 'cockapoo', 200);
    const seen: string[] = [];
    for (let t = 0; t < 110; t++) {
      s = step(s, [dig(t), t >= 34 && t < 40 ? Btn.Up | Btn.Right : 0]);
      seen.push(...types(outcomes(s)));
    }
    expect(seen).toEqual([]);
  });
});

describe('herding', () => {
  const types = (events: { type: string }[]) => events.map((e) => e.type);
  const { special } = FIGHTERS.collie.moves;
  const stare = tap(Btn.Special);

  it('makes them trot away, unable to act, without leaving time for a free hit', () => {
    for (const foe of IDS) {
      const hit = run(fight('collie', foe, 180), special.startup + special.hitstop + 2, stare);
      expect(types(hit.events), foe).toEqual(['hit']);
      expect(hit.s.fighters[1].action).toBe('herded');
      const before = hit.s.fighters[1].x;
      const { s, events } = run(hit.s, special.hitstun - 4, 0, Btn.Light);
      expect(s.fighters[1].action).toBe('herded');
      expect(s.fighters[1].x - before).toBeGreaterThan(100 * U);
      expect(events).toEqual([]);
      // She is free by now, but only just.
      expect(special.hitstun - special.active - special.recovery).toBeLessThan(FIGHTERS.collie.moves.light.startup);
    }
  });

  it('can be ducked, jumped or blocked', () => {
    for (const foe of IDS) {
      expect(types(run(fight('collie', foe, 180), 50, stare, Btn.Down).events), foe).toEqual([]);
      expect(types(run(fight('collie', foe, 180), 50, stare, Btn.Right).events), foe).toEqual(['block']);
    }
    const jumping = run(fight('collie', 'cockapoo', 180), 3, 0, Btn.Up).s;
    expect(types(run(jumping, 24, stare).events)).toEqual([]);
  });

  it('pens them in at either edge for extra damage and a knockdown', () => {
    for (const side of [0, 1] as const) {
      const start = fight('collie', 'bulldog');
      start.fighters[1].x = (side ? 900 : 60) * U;
      start.fighters[0].x = (side ? 700 : 260) * U;
      start.fighters[0].facing = side ? 1 : -1;
      const { s, events } = run(start, 45, stare);
      expect(types(events)).toEqual(['hit', 'penned']);
      expect(s.fighters[1].action).toBe('knockdown');
      const pen = Math.floor(special.drive!.penDamage * 0.9);
      expect(s.fighters[1].health).toBe(FIGHTERS.bulldog.health - special.damage - pen);
    }
  });

  it('ends the round if being penned in finishes them', () => {
    const start = fight('collie', 'bulldog', 180);
    start.fighters[0].x = 700 * U;
    start.fighters[1].x = 900 * U;
    start.fighters[1].health = special.damage + 1;
    const { s, events } = run(start, 60, stare);
    expect(types(events)).toEqual(['hit', 'penned', 'ko']);
    expect(s.winner).toBe(0);
  });

  it('is lost on a dog playing dead', () => {
    const { s, events } = run(fight('collie', 'dachshund', 180), 40, (t) => (t === 4 ? Btn.Special : 0), Btn.Special);
    expect(types(events)).toEqual(['block']);
    expect(s.fighters.map((f) => f.health)).toEqual([FIGHTERS.collie.health, FIGHTERS.dachshund.health]);
  });
});

describe('circling', () => {
  const types = (events: { type: string }[]) => events.map((e) => e.type);
  const comeBy = tap(Btn.Left | Btn.Special);

  it('strikes from behind, so it must be blocked the other way', () => {
    for (const foe of IDS) {
      for (const gap of [75, 200]) {
        const { s, events } = run(fight('collie', foe, gap), 45, comeBy);
        expect(types(events), `${foe} ${gap}`).toEqual(['hit']);
        expect(s.fighters[0].x).toBeGreaterThan(s.fighters[1].x);
        // Holding left is towards her at first, and away once she's behind.
        const late = run(fight('collie', foe, gap), 25, comeBy).s;
        expect(types(run(late, 20, 0, Btn.Left).events), `${foe} ${gap}`).toEqual(['block']);
        expect(types(run(late, 20, 0, Btn.Right).events), `${foe} ${gap}`).toEqual(['hit']);
      }
    }
  });

  it('can be stopped on the way past', () => {
    const { events } = run(fight('collie', 'bulldog', 160), 30, comeBy, Btn.Down | Btn.Light);
    expect(events.some((e) => e.type === 'hit' && e.target === 0)).toBe(true);
  });

  it('keeps everyone on stage and apart in the corner', () => {
    for (const foe of IDS) {
      const start = fight('collie', foe);
      start.fighters[1].x = STAGE_WIDTH - FIGHTERS[foe].halfWidth * U;
      start.fighters[0].x = start.fighters[1].x - 100 * U;
      const { s } = run(start, 120, comeBy);
      const [a, b] = s.fighters;
      for (const f of [a, b]) {
        expect(f.x).toBeGreaterThanOrEqual(FIGHTERS[f.def].halfWidth * U);
        expect(f.x).toBeLessThanOrEqual(STAGE_WIDTH - FIGHTERS[f.def].halfWidth * U);
      }
      expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual((FIGHTERS.collie.halfWidth + FIGHTERS[foe].halfWidth) * U - 2);
    }
  });
});

describe('the cat', () => {
  const types = (events: { type: string }[]) => events.map((e) => e.type);
  const { health, spareLife, thrownTicks, moves } = FIGHTERS.cat;

  it('gets back up from one knockout a match, and only one', () => {
    const start = fight('cockapoo', 'cat', 70);
    start.fighters[1].health = 1;
    const first = run(start, 12, tap(Btn.Light));
    expect(types(first.events)).toEqual(['hit', 'revive']);
    expect(first.s.phase).toBe('fight');
    expect(first.s.fighters[1]).toMatchObject({ health: spareLife, action: 'knockdown', spareLifeUsed: true });
    const up = run(first.s, 150).s;
    expect(up.fighters[1].action).toBe('idle');

    up.fighters[0].x = up.fighters[1].x - 70 * U;
    up.fighters[1].health = 1;
    const second = run(up, 12, tap(Btn.Light));
    expect(types(second.events)).toEqual(['hit', 'ko']);
    expect(second.s.winner).toBe(0);
    // Still used up in the next round.
    const next = run(second.s, 400).s;
    expect(next.round).toBe(2);
    expect(next.fighters[1]).toMatchObject({ health, spareLifeUsed: true });
  });

  it('wins a double knockout if she has a life left', () => {
    const start = fight('cat', 'cockapoo', 70);
    start.fighters[0].health = start.fighters[1].health = 1;
    const { s, events } = run(start, 12, tap(Btn.Light), Btn.Light);
    expect(types(events)).toContain('revive');
    expect(s.winner).toBe(0);
  });

  it('lands on her feet after a throw, but not after other knockdowns', () => {
    const downFor = (id: string, buttons: number) => {
      let s = fight('cockapoo', id, 60);
      let ticks = 0;
      for (let t = 0; t < 200; t++) {
        s = step(s, [t === 0 ? buttons : 0, 0]);
        const f = s.fighters[1];
        if (f.action === 'knockdown' && f.y === 0 && s.hitstop === 0) ticks++;
      }
      return ticks;
    };
    const throwing = Btn.Throw;
    const sweep = Btn.Down | Btn.Heavy;
    expect(downFor('cat', throwing)).toBeLessThanOrEqual(thrownTicks! + 1);
    expect(downFor('cat', sweep)).toBe(downFor('bulldog', sweep));
    expect(downFor('bulldog', throwing)).toBeGreaterThan(25);
  });

  it('never gets up from a throw in time to hit the thrower back for free', () => {
    for (const id of IDS) {
      for (const buttons of [Btn.Throw, Btn.Left | Btn.Throw]) {
        let s = fight(id, 'cat', 60);
        let free = -1;
        let up = -1;
        for (let t = 0; t < 200 && up < 0; t++) {
          s = step(s, [t === 0 ? buttons : 0, 0]);
          if (t > 10 && free < 0 && s.fighters[0].action === 'idle') free = t;
          if (t > 10 && s.fighters[1].action === 'idle') up = t;
        }
        expect(free, id).toBeGreaterThan(0);
        expect(up, id).toBeGreaterThan(free);
      }
    }
  });

  it('hits harder only when they are recovering', () => {
    const { heavy } = moves;
    const hitAt = (frame: number | null) => {
      const start = fight('cat', 'bulldog', 80);
      const f = start.fighters[1];
      if (frame !== null) Object.assign(f, { action: 'attack', move: 'heavy', frame, hasHit: true });
      const { s, events } = run(start, heavy.startup + 1, tap(Btn.Heavy));
      return { lost: FIGHTERS.bulldog.health - s.fighters[1].health, punished: types(events).includes('punish') };
    };
    expect(hitAt(null)).toEqual({ lost: heavy.damage, punished: false });
    const { startup, active } = FIGHTERS.bulldog.moves.heavy;
    expect(hitAt(startup + active)).toEqual({ lost: heavy.damage + heavy.punish!, punished: true });
  });

  it('kicks turf low at people, which must be blocked crouching and only goes so far', () => {
    const kick = tap(Btn.Left | Btn.Special);
    const turf = (held: number) => types(run(run(fight('cat', 'bulldog', 150), 18, kick).s, 40, 0, held).events);
    expect(turf(Btn.Right | Btn.Down)).toEqual(['smash', 'block']);
    expect(turf(Btn.Right)).toEqual(['smash', 'hit']);
    const missed = run(fight('cat', 'bulldog', 500), 70, kick);
    expect(types(missed.events)).toEqual(['smash']);
    expect(missed.s.projectiles).toEqual([]);
  });
});

describe('CPU', () => {
  it.each(PAIRS.filter(([a, b]) => a < b))('%s vs %s always finishes, and either can win', (a, b) => {
    const wins = [0, 0];
    const seeds = 60;
    for (let seed = 1; seed <= seeds; seed++) {
      let s = createMatch({ fighters: [a, b], cpu: [true, true], seed: seed * 1237 });
      while (s.phase !== 'matchEnd') s = step(s, [0, 0]);
      if (s.winner !== null) wins[s.winner]++;
    }
    expect(wins[0]).toBeGreaterThan(seeds * 0.2);
    expect(wins[1]).toBeGreaterThan(seeds * 0.2);
  }, 60000);
});

describe('difficulty', () => {
  it.each(IDS)('gets harder at each level for the %s', (id) => {
    const winRate = (a: Difficulty, b: Difficulty) => {
      let wins = 0;
      for (let seed = 1; seed <= 60; seed++) {
        let s = createMatch({ fighters: [id, id], cpu: [a, b], seed: seed * 1237 });
        while (s.phase !== 'matchEnd') s = step(s, [0, 0]);
        if (s.winner === 0) wins++;
      }
      return wins / 60;
    };
    expect(winRate('normal', 'easy')).toBeGreaterThan(0.65);
    expect(winRate('hard', 'normal')).toBeGreaterThan(0.65);
  }, 60000);
});

describe('combos', () => {
  const INPUTS: Partial<Record<MoveId, number>> = {
    light: Btn.Light,
    heavy: Btn.Heavy,
    special: Btn.Special,
    crouchLight: Btn.Down | Btn.Light,
    crouchHeavy: Btn.Down | Btn.Heavy,
    downSpecial: Btn.Down | Btn.Special,
  };
  const cancels = IDS.flatMap((id) =>
    Object.entries(FIGHTERS[id].moves).flatMap(([from, m]) =>
      (m.cancels ?? []).map((to) => [id, from as MoveId, to] as const),
    ),
  );

  it.each(cancels)('%s: %s into %s connects in open ground, even if they try to block', (id, from, to) => {
    for (const foe of IDS) {
      for (const extra of [2, 12]) {
        const gap = FIGHTERS[id].halfWidth + FIGHTERS[foe].halfWidth + extra;
        for (const guard of [Btn.Right, Btn.Right | Btn.Down]) {
          let s = step(fight(id, foe, gap), [INPUTS[from]!, 0]);
          const seen: string[] = [];
          for (let t = 0; t < 70; t++) {
            const f = s.fighters[0];
            const next = f.move === from && f.hasHit && s.hitstop === 0 ? INPUTS[to]! : 0;
            s = step(s, [next, seen.length ? guard : 0]);
            seen.push(...outcomes(s).map((e) => e.type));
          }
          expect(seen, `against ${foe}, ${extra} apart`).toEqual(['hit', 'hit']);
        }
      }
    }
  });
});

describe('fighter data', () => {
  it.each(Object.entries(FIGHTERS))('%s is valid', (id, def) => {
    expect(def.id).toBe(id);
    for (const boxes of Object.values(def.hurtboxes)) expect(boxes.length).toBeGreaterThan(0);
    for (const [moveId, m] of Object.entries(def.moves)) {
      if (m.projectile) expect(m.hitbox.y, 'projectile hitboxes are centred').toBeLessThan(0);
      for (const n of [m.startup, m.active, m.recovery, m.damage, m.knockback])
        expect(n, moveId).toBeGreaterThan(0);
      expect(m.hitbox.w * m.hitbox.h).toBeGreaterThan(0);
      for (const c of m.cancels ?? [])
        expect(def.moves[c].startup, `${moveId} > ${c} should combo`).toBeLessThan(m.hitstun - 1);
    }
  });
});
