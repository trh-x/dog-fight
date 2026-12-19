import { getDef } from '../fighters';
import type { MoveId } from '../sim/types';
import type { Synth } from './synth';

/** How a fighter sounds. Pitches are in Hz. */
interface Voice {
  /** Barks, or whatever it does instead. */
  bark: (s: Synth) => void;
  /** Knocked down. */
  yelp: (s: Synth) => void;
}

/** One woof. A bigger dog has a lower pitch and, with a bigger mouth, lower resonances. */
function woof(s: Synth, { pitch, mouth, length, gain = 1, at = 0, rough = 0.3 }: { pitch: number; mouth: number; length: number; gain?: number; at?: number; rough?: number }): void {
  s.tone({
    wave: 'sawtooth', at, length, attack: 0.012, gain: gain * 1.5,
    hz: [pitch * 0.75, pitch * 1.25, pitch, pitch * 0.55],
    // Opens and shuts.
    mouth: [[mouth * 0.6, mouth, mouth * 0.9, mouth * 0.5], [mouth * 1.5, mouth * 2.3, mouth * 2, mouth * 1.3]],
    q: 3.5,
  });
  s.noise({ at, length: length * 0.7, attack: 0.008, gain: gain * rough, hz: [mouth * 1.2, mouth * 2, mouth], q: 1.2 });
}

function yelp(s: Synth, pitch: number, gain = 0.7): void {
  s.tone({ wave: 'sawtooth', length: 0.2, attack: 0.01, gain, hz: [pitch, pitch * 1.7, pitch * 1.25, pitch * 0.9], mouth: [[pitch * 1.4, pitch * 2.2, pitch * 1.6], [pitch * 3, pitch * 4, pitch * 3]], q: 2 });
  s.tone({ wave: 'triangle', length: 0.2, attack: 0.01, gain: gain * 0.25, hz: [pitch, pitch * 1.7, pitch * 1.25, pitch * 0.9] });
}

/** Mouth shut, open, then shut again: m, ee, ow. */
function meow(s: Synth, { pitch, length, gain, wobble = 0.015 }: { pitch: number; length: number; gain: number; wobble?: number }): void {
  s.tone({
    wave: 'sawtooth', length, gain, attack: length * 0.2, wobble: [7, wobble],
    hz: [pitch * 0.85, pitch * 1.15, pitch * 1.1, pitch * 0.7],
    mouth: [[350, 700, 1000, 450], [2300, 2500, 1500, 900]],
    q: 4,
  });
}

/** Fighters without a voice sound like the Cockapoo. */
export const VOICES: Record<string, Voice> = {
  // Two excited yaps.
  cockapoo: {
    bark: (s) => {
      woof(s, { pitch: 430, mouth: 950, length: 0.11 });
      woof(s, { pitch: 470, mouth: 1050, length: 0.12, at: 0.15 });
    },
    yelp: (s) => yelp(s, 620),
  },
  // One from the bottom of the barrel.
  bulldog: {
    bark: (s) => woof(s, { pitch: 135, mouth: 420, length: 0.28, gain: 1.4, rough: 0.5 }),
    yelp: (s) => yelp(s, 330),
  },
  // Far too deep for the size of him.
  dachshund: {
    bark: (s) => {
      woof(s, { pitch: 205, mouth: 560, length: 0.15, gain: 1.2 });
      woof(s, { pitch: 190, mouth: 540, length: 0.2, at: 0.22, gain: 1.3 });
    },
    yelp: (s) => yelp(s, 500),
  },
  // Crisp, and three of them, because she's working.
  collie: {
    bark: (s) => [0, 0.13, 0.26].forEach((at, i) => woof(s, { pitch: 310 + i * 12, mouth: 780, length: 0.1, at, gain: 1.1 })),
    yelp: (s) => yelp(s, 560),
  },
  cat: {
    bark: (s) => meow(s, { pitch: 560, length: 0.55, gain: 0.75 }),
    yelp: (s) => meow(s, { pitch: 820, length: 0.3, gain: 1.2, wobble: 0.06 }),
  },
};

const voice = (id: string) => VOICES[id] ?? VOICES.cockapoo;

/** A dull knock, the body of most impacts. */
function thump(s: Synth, hz: number, length: number, gain: number, at = 0): void {
  s.tone({ hz: [hz * 2.2, hz, hz * 0.6], length, gain, at, attack: 0.002 });
}

function squeak(s: Synth, length: number, gain: number, pitch = 1): void {
  s.tone({ wave: 'square', hz: [700 * pitch, 1500 * pitch, 1250 * pitch, 1650 * pitch, 850 * pitch], length, gain, attack: 0.01, mouth: [[1300, 2200, 1600], [3200, 3600, 3000]], q: 2, wobble: [38, 0.05] });
  s.noise({ hz: [3500, 5000, 3000], length: length * 0.8, gain: gain * 0.25 });
}

function bell(s: Synth, at: number, gain: number): void {
  [[1, 0.5, 1.1], [2.02, 0.3, 0.8], [2.76, 0.28, 0.6], [5.4, 0.14, 0.25]].forEach(([ratio, level, length]) =>
    s.tone({ hz: [620 * ratio, 618 * ratio], length, gain: gain * level, at, attack: 0.001 }));
  s.noise({ hz: [4000], length: 0.03, gain: gain * 0.4, at });
}

function notes(s: Synth, tune: [hz: number, at: number, length: number][], gain: number): void {
  for (const [hz, at, length] of tune) {
    s.tone({ wave: 'square', hz: [hz, hz], length, gain, at, attack: 0.006, lowpass: 2600 });
    s.tone({ wave: 'triangle', hz: [hz / 2, hz / 2], length, gain: gain * 1.3, at, attack: 0.006 });
  }
}

/** A missed swing, shaped by the move: slow ones are deeper and longer. */
function whoosh(s: Synth, fighter: string, id: MoveId): void {
  const { startup, height } = getDef(fighter).moves[id];
  // From 0 for a quick swish to 1 for a big lumbering swing.
  const weight = Math.min(1, Math.max(0, (startup - 8) / 6));
  const length = 0.13 + weight * 0.13;
  const hz = 2000 - weight * 1250;
  if (id.startsWith('air')) {
    s.noise({ hz: [2200, 3600, 2600], length: 0.16, gain: 0.14, q: 0.8, attack: 0.07 });
  } else if (height === 'low') {
    // Through the grass: lower, with blades flicking past.
    s.noise({ hz: [hz * 0.35, hz * 0.6, hz * 0.4], length, gain: 0.26, q: 1.2, attack: length * 0.35 });
    [0.2, 0.4, 0.55, 0.75].forEach((t) => s.noise({ hz: [4600 - t * 2000], length: 0.025, gain: 0.12, q: 2.5, at: length * t, attack: 0.008 }));
  } else {
    s.noise({ hz: [hz * 0.4, hz, hz * 0.5], length, gain: 0.26 + weight * 0.1, q: 1.6, attack: length * 0.4 });
  }
}

/** Every other sound. */
const EFFECTS = {
  // Fighting
  hitLight: (s: Synth) => {
    s.noise({ hz: [2600, 900], length: 0.06, gain: 0.8, q: 0.8 });
    thump(s, 170, 0.08, 0.6);
  },
  hitHeavy: (s: Synth) => {
    s.noise({ hz: [1800, 400], length: 0.13, gain: 1.1, q: 0.7 });
    s.noise({ hz: [4200], length: 0.025, gain: 0.5 });
    thump(s, 85, 0.2, 1);
  },
  block: (s: Synth) => {
    s.noise({ hz: [700, 450], length: 0.07, gain: 0.7, q: 1.5 });
    thump(s, 240, 0.06, 0.35);
  },
  armour: (s: Synth) => {
    thump(s, 110, 0.16, 0.8);
    s.tone({ wave: 'square', hz: [320, 300], length: 0.12, gain: 0.16, lowpass: 1400 });
  },
  clash: (s: Synth) => {
    s.noise({ hz: [3000, 1200], length: 0.08, gain: 0.6 });
    s.tone({ wave: 'triangle', hz: [900, 1500], length: 0.1, gain: 0.35 });
  },
  // A missed light attack: barely there, since there are so many.
  flick: (s: Synth) => s.noise({ hz: [1500, 2600], length: 0.06, gain: 0.2, q: 1.2, attack: 0.02 }),
  // Someone being swung about.
  whooshLight: (s: Synth) => s.noise({ hz: [900, 2200, 1300], length: 0.1, gain: 0.3, q: 1.6, attack: 0.035 }),
  whooshHeavy: (s: Synth) => s.noise({ hz: [350, 1300, 600], length: 0.2, gain: 0.32, q: 1.5, attack: 0.07 }),
  grab: (s: Synth) => {
    s.noise({ hz: [500, 1100], length: 0.07, gain: 0.5, q: 2 });
    thump(s, 200, 0.07, 0.4);
  },
  breakFree: (s: Synth) => {
    s.noise({ hz: [1500, 3500], length: 0.1, gain: 0.5 });
    s.tone({ wave: 'triangle', hz: [420, 900], length: 0.14, gain: 0.45 });
  },
  throwLand: (s: Synth) => {
    thump(s, 62, 0.32, 1.1);
    s.noise({ hz: [900, 200], length: 0.24, gain: 0.9, q: 0.6 });
  },
  knockout: (s: Synth) => {
    thump(s, 48, 0.7, 1.2);
    s.noise({ hz: [2500, 120], length: 0.6, gain: 1, q: 0.5 });
    s.tone({ wave: 'sawtooth', hz: [300, 60], length: 0.6, gain: 0.3, lowpass: 700 });
  },
  counter: (s: Synth) => {
    s.tone({ wave: 'square', hz: [520, 520], length: 0.06, gain: 0.2, lowpass: 2500 });
    s.tone({ wave: 'square', hz: [1040, 1060], length: 0.16, gain: 0.22, at: 0.06, lowpass: 3000 });
  },
  // A tut.
  punish: (s: Synth) => [0, 0.09].forEach((at) => s.noise({ hz: [3200, 2400], q: 6, length: 0.03, gain: 1, at })),
  penned: (s: Synth) => {
    // A wooden gate.
    thump(s, 130, 0.16, 0.9);
    s.noise({ hz: [1300, 700], length: 0.1, gain: 0.8, q: 3 });
    s.noise({ hz: [2100], length: 0.04, gain: 0.5, q: 8, at: 0.12 });
  },

  // Moving about
  jump: (s: Synth) => s.tone({ hz: [210, 460], length: 0.11, gain: 0.22, attack: 0.02 }),
  land: (s: Synth) => {
    thump(s, 95, 0.08, 0.3);
    s.noise({ hz: [500, 250], length: 0.06, gain: 0.2 });
  },
  fall: (s: Synth) => {
    thump(s, 70, 0.2, 0.8);
    s.noise({ hz: [700, 200], length: 0.15, gain: 0.5, q: 0.7 });
  },
  dash: (s: Synth) => [0, 0.05, 0.1].forEach((at) => s.noise({ hz: [900, 400], length: 0.045, gain: 0.32, at })),
  leap: (s: Synth) => {
    s.tone({ wave: 'triangle', hz: [260, 900], length: 0.22, gain: 0.3, attack: 0.03 });
    s.noise({ hz: [600, 2400], length: 0.2, gain: 0.3, attack: 0.05 });
  },

  // Dogs and their things
  ballThrow: (s: Synth) => {
    s.tone({ hz: [320, 640], length: 0.09, gain: 0.4 });
    s.noise({ hz: [800, 1900], length: 0.1, gain: 0.3, attack: 0.03 });
  },
  ballBounce: (s: Synth) => {
    s.tone({ hz: [520, 260], length: 0.07, gain: 0.5, attack: 0.001 });
    s.noise({ hz: [1500], length: 0.02, gain: 0.25 });
  },
  squeak: (s: Synth) => squeak(s, 0.13, 0.55),
  bigSqueak: (s: Synth) => {
    squeak(s, 0.42, 0.8, 1.15);
    thump(s, 70, 0.25, 1);
  },
  dig: (s: Synth) => {
    s.noise({ hz: [1400, 600], length: 0.07, gain: 0.5, q: 0.9, attack: 0.015 });
    s.noise({ hz: [380, 220], length: 0.08, gain: 0.5, at: 0.02 });
  },
  turf: (s: Synth) => {
    s.noise({ hz: [900, 300], length: 0.12, gain: 0.8, q: 0.8 });
    [0.03, 0.06, 0.1].forEach((at) => s.noise({ hz: [2200 - at * 8000], length: 0.02, gain: 0.35, q: 3, at }));
  },
  erupt: (s: Synth) => {
    s.noise({ hz: [250, 1600, 500], length: 0.3, gain: 1, q: 0.7, attack: 0.02 });
    thump(s, 75, 0.2, 0.8);
  },
  growl: (s: Synth) => {
    s.tone({ wave: 'sawtooth', hz: [78, 92, 84], length: 0.42, gain: 1.1, attack: 0.06, mouth: [[380, 520, 420], [1100, 1300, 1100]], q: 2, wobble: [27, 0.25] });
    s.noise({ hz: [500, 700, 450], length: 0.4, gain: 0.2, attack: 0.08 });
  },
  // A hard stare, as heard by a sheep.
  stare: (s: Synth) => s.tone({ wave: 'triangle', hz: [880, 830, 560], length: 0.42, gain: 0.45, attack: 0.05, wobble: [11, 0.03] }),
  bigBark: (s: Synth) => {
    woof(s, { pitch: 120, mouth: 480, length: 0.42, gain: 2, rough: 0.9 });
    thump(s, 60, 0.25, 0.7);
  },
  hiss: (s: Synth) => {
    s.noise({ filter: 'highpass', hz: [2600, 4200, 3000], length: 0.42, gain: 0.5, attack: 0.02 });
    s.noise({ hz: [1800, 3000, 2200], length: 0.35, gain: 0.5, q: 2, attack: 0.02 });
  },
  scritch: (s: Synth) => s.noise({ hz: [2200, 4200], length: 0.05, gain: 0.5, q: 2, attack: 0.01 }),
  wrap: (s: Synth) => s.noise({ hz: [500, 1500, 700], length: 0.13, gain: 0.45, attack: 0.05 }),
  slide: (s: Synth) => s.tone({ hz: [1150, 420], length: 0.4, gain: 0.35, attack: 0.03, wobble: [9, 0.02] }),
  flop: (s: Synth) => {
    thump(s, 90, 0.14, 0.6);
    s.tone({ wave: 'triangle', hz: [420, 190], length: 0.24, gain: 0.25 });
  },
  spareLife: (s: Synth) => notes(s, [[523, 0, 0.1], [659, 0.09, 0.1], [784, 0.18, 0.1], [1047, 0.27, 0.3]], 0.16),

  // The match
  bell: (s: Synth) => {
    bell(s, 0, 0.7);
    bell(s, 0.2, 0.8);
  },
  timeUp: (s: Synth) => [0, 0.2, 0.4].forEach((at) => bell(s, at, 0.7)),
  jingle: (s: Synth) =>
    notes(s, [[392, 0, 0.13], [523, 0.13, 0.13], [659, 0.26, 0.13], [784, 0.39, 0.26], [659, 0.65, 0.13], [784, 0.78, 0.13], [1047, 0.91, 0.65]], 0.2),
  draw: (s: Synth) => notes(s, [[392, 0, 0.2], [370, 0.22, 0.2], [349, 0.44, 0.45]], 0.17),
  menuMove: (s: Synth) => s.tone({ wave: 'triangle', hz: [660, 700], length: 0.045, gain: 0.35 }),
  menuChoose: (s: Synth) => notes(s, [[587, 0, 0.06], [880, 0.06, 0.12]], 0.15),
  menuBack: (s: Synth) => notes(s, [[587, 0, 0.06], [392, 0.06, 0.1]], 0.13),
};

/** A voice is written as `bark:cat` or `yelp:bulldog`, and a swing as `whoosh:cat.heavy`. */
export type SoundName = keyof typeof EFFECTS | `${'bark' | 'yelp' | 'whoosh'}:${string}`;

export const EFFECT_NAMES = Object.keys(EFFECTS) as (keyof typeof EFFECTS)[];

/** Tunes, and bells, which shouldn't wander off key. */
export const STEADY: SoundName[] = ['bell', 'timeUp', 'jingle', 'draw', 'spareLife', 'menuMove', 'menuChoose', 'menuBack'];

/** Sets a sound up to play. */
export function perform(name: SoundName, s: Synth): void {
  const [kind, id] = name.split(':');
  if (kind === 'bark' || kind === 'yelp') voice(id)[kind](s);
  else if (kind === 'whoosh') {
    const [fighter, move] = id.split('.');
    whoosh(s, fighter, move as MoveId);
  } else EFFECTS[name as keyof typeof EFFECTS](s);
}
