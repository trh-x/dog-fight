import type { FighterDef } from '../sim/types';

/** Slow, sturdy grappler. Wants to get close and stay there. */
export const bulldog: FighterDef = {
  id: 'bulldog',
  name: 'BULLDOG',
  health: 115,
  walkForward: 290,
  walkBack: 220,
  dashSpeed: 780,
  dashTicks: 17,
  jumpSpeed: 1450,
  jumpDrift: 320,
  gravity: 76,
  halfWidth: 42,
  hurtboxes: {
    stand: [{ x: -42, y: 0, w: 84, h: 136 }],
    crouch: [{ x: -46, y: 0, w: 92, h: 92 }],
    air: [{ x: -42, y: 8, w: 84, h: 112 }],
  },
  moves: {
    light: {
      name: 'Jowl Slap',
      startup: 6, active: 3, recovery: 11,
      damage: 6, hitstun: 16, blockstun: 11, knockback: 340, hitstop: 6,
      hitbox: { x: 20, y: 72, w: 72, h: 28 },
      cancels: ['heavy'],
    },
    heavy: {
      name: 'Big Haymaker',
      startup: 14, active: 5, recovery: 24,
      damage: 15, hitstun: 24, blockstun: 17, knockback: 850, hitstop: 13,
      hitbox: { x: 20, y: 50, w: 100, h: 50 },
      advance: 200,
    },
    special: {
      name: 'Squeaky Toy Slam',
      startup: 9, active: 3, recovery: 34,
      damage: 18, hitstun: 0, blockstun: 0, knockback: 600, hitstop: 12,
      hitbox: { x: 10, y: 10, w: 78, h: 100 },
      grab: true,
    },
    air: {
      name: 'Belly Flop',
      startup: 7, active: 16, recovery: 12,
      damage: 11, hitstun: 22, blockstun: 15, knockback: 480, hitstop: 10,
      hitbox: { x: -40, y: -8, w: 84, h: 50 },
    },
  },
};
