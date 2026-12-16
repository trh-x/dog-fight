import type { FighterDef } from '../sim/types';

/** Bouncy all-rounder. Quick paws, and light > heavy > special is a true combo. */
export const cockapoo: FighterDef = {
  id: 'cockapoo',
  name: 'COCKAPOO',
  health: 100,
  walkForward: 400,
  walkBack: 310,
  dashSpeed: 950,
  dashTicks: 15,
  jumpSpeed: 1600,
  jumpDrift: 430,
  gravity: 72,
  halfWidth: 28,
  hurtboxes: {
    stand: [{ x: -28, y: 0, w: 56, h: 130 }],
    crouch: [{ x: -32, y: 0, w: 64, h: 68 }],
    air: [{ x: -28, y: 10, w: 56, h: 105 }],
  },
  moves: {
    light: {
      name: 'Paw Jab',
      startup: 4, active: 3, recovery: 8,
      damage: 4, hitstun: 12, blockstun: 9, knockback: 320, hitstop: 5,
      hitbox: { x: 15, y: 72, w: 62, h: 24 },
      cancels: ['heavy', 'special'],
    },
    heavy: {
      name: 'Walkies Kick',
      startup: 9, active: 4, recovery: 17,
      damage: 9, hitstun: 20, blockstun: 14, knockback: 560, hitstop: 9,
      hitbox: { x: 15, y: 45, w: 82, h: 38 },
      advance: 220,
      cancels: ['special'],
    },
    special: {
      name: 'Curly Whirl',
      startup: 10, active: 16, recovery: 20,
      damage: 12, hitstun: 24, blockstun: 14, knockback: 700, hitstop: 10,
      hitbox: { x: -45, y: 12, w: 100, h: 100 },
      advance: 680,
      knockdown: true,
    },
    air: {
      name: 'Flying Fluff',
      startup: 5, active: 12, recovery: 10,
      damage: 7, hitstun: 19, blockstun: 13, knockback: 380, hitstop: 7,
      hitbox: { x: -10, y: -5, w: 65, h: 48 },
    },
  },
};
