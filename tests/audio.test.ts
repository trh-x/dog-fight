import { describe, expect, it } from 'vitest';
import { beatSounds, eventSounds } from '../src/audio/cues';
import { EFFECT_NAMES, VOICES, type SoundName } from '../src/audio/sounds';
import { FIGHTERS } from '../src/fighters';
import { createMatch, step } from '../src/sim/step';
import { Btn, U, type GameEvent, type GameState, type Input } from '../src/sim/types';

function fight(p1: string, p2: string, gap: number): GameState {
  let s = createMatch({ fighters: [p1, p2] });
  while (s.phase !== 'fight') s = step(s, [0, 0]);
  s.fighters[0].x = 400 * U;
  s.fighters[1].x = (400 + gap) * U;
  return s;
}

/** Plays on, collecting what happens and what would be heard. */
function listen(s: GameState, ticks: number, press: (t: number) => Input = () => 0) {
  const events: GameEvent[] = [];
  const sounds: SoundName[] = [];
  for (let t = 0; t < ticks; t++) {
    s = step(s, [press(t), 0]);
    events.push(...s.events);
    sounds.push(...s.events.flatMap((e) => eventSounds(e, s)));
    if (s.hitstop === 0) sounds.push(...s.fighters.flatMap(beatSounds));
  }
  return { s, events, sounds, types: events.map((e) => e.type) };
}
const first = (button: Input) => (t: number) => (t === 0 ? button : 0);

describe('movement events', () => {
  it('reports a swing once, whether it misses or hits', () => {
    expect(listen(fight('cockapoo', 'bulldog', 400), 40, first(Btn.Light)).types).toEqual(['start', 'swing']);
    expect(listen(fight('cockapoo', 'bulldog', 80), 40, first(Btn.Light)).types).toEqual(['start', 'swing', 'hit']);
  });

  it('reports a jump and its landing once, even with an attack on the way', () => {
    expect(listen(fight('cockapoo', 'bulldog', 400), 70, first(Btn.Up)).types).toEqual(['jump', 'land']);
    const attack = (t: number) => (t === 0 ? Btn.Up : t === 8 ? Btn.Light : 0);
    expect(listen(fight('cockapoo', 'bulldog', 400), 70, attack).types).toEqual(['jump', 'start', 'swing', 'land']);
  });

  it('reports someone thrown hitting the ground', () => {
    expect(listen(fight('cockapoo', 'bulldog', 75), 100, first(Btn.Throw)).types).toEqual(['start', 'swing', 'grab', 'throw', 'fall']);
  });

  it('rings in the round, and calls time on it', () => {
    let s = createMatch({ fighters: ['cockapoo', 'bulldog'] });
    expect(listen(s, 120).types).toEqual(['fight']);
    s = fight('cockapoo', 'bulldog', 400);
    s.roundTicks = 3;
    expect(listen(s, 10).sounds).toEqual(['timeUp']);
  });
});

describe('sounds', () => {
  it('gives every fighter a voice', () => {
    expect(Object.keys(VOICES).sort()).toEqual(Object.keys(FIGHTERS).sort());
  });

  it('whooshes only when a swing misses, and by its own move', () => {
    expect(listen(fight('cockapoo', 'bulldog', 400), 40, first(Btn.Heavy)).sounds).toEqual(['whoosh:cockapoo.heavy']);
    expect(listen(fight('cockapoo', 'bulldog', 80), 40, first(Btn.Heavy)).sounds).toEqual(['hitHeavy']);
    expect(listen(fight('cockapoo', 'bulldog', 400), 40, first(Btn.Light)).sounds).toEqual(['flick']);
    expect(listen(fight('cockapoo', 'bulldog', 80), 40, first(Btn.Light)).sounds).toEqual(['hitLight']);
  });

  it('makes the thrown one yelp, not the thrower', () => {
    const { sounds } = listen(fight('cockapoo', 'cat', 75), 100, first(Btn.Throw));
    expect(sounds.filter((n) => n.startsWith('yelp'))).toEqual(['yelp:cat']);
  });

  it('squeaks the chicken on every bonk', () => {
    const { sounds } = listen(fight('bulldog', 'cockapoo', 75), 60, first(Btn.Special));
    expect(sounds.filter((n) => /squeak/i.test(n))).toEqual(['squeak', 'squeak', 'squeak', 'bigSqueak']);
  });

  it('only makes sounds that exist, and uses every one of them', () => {
    const heard = new Set<string>();
    const ids = Object.keys(FIGHTERS);
    ids.forEach((a, i) => {
      for (let seed = 1; seed <= 4; seed++) {
        let s = createMatch({ fighters: [a, ids[(i + seed) % ids.length]], cpu: [true, true], seed });
        for (let t = 0; t < 30000 && !(s.phase === 'matchEnd' && s.phaseTicks > 5); t++) {
          s = step(s, [0, 0]);
          s.events.forEach((e) => eventSounds(e, s).forEach((n) => heard.add(n)));
          if (s.hitstop === 0) s.fighters.forEach((f) => beatSounds(f).forEach((n) => heard.add(n)));
        }
      }
    });
    const effects = [...heard].filter((n) => !n.includes(':'));
    expect(effects.filter((n) => !(EFFECT_NAMES as string[]).includes(n))).toEqual([]);
    // These are too rare to wait for, or belong to the menus.
    const rare = ['clash', 'timeUp', 'draw', 'penned', 'menuMove', 'menuChoose', 'menuBack'];
    expect(EFFECT_NAMES.filter((n) => !heard.has(n) && !rare.includes(n))).toEqual([]);
  });
});
