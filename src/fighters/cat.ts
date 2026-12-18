import type { FighterDef } from '../sim/types';

/** Aloof. Doesn't hit hard until you make a mistake, and is very hard to get rid of. */
export const cat: FighterDef = {
  id: 'cat',
  name: 'TABBY CAT',
  blurb: 'Waits for your mistakes',
  praise: 'PERFECT! NOT THAT SHE CARES',
  health: 93,
  walkForward: 390,
  walkBack: 350,
  dashSpeed: 1050,
  dashTicks: 14,
  jumpSpeed: 1680,
  jumpDrift: 440,
  gravity: 76,
  halfWidth: 27,
  spareLife: 15,
  thrownTicks: 8,
  hurtboxes: {
    stand: [{ x: -27, y: 0, w: 54, h: 124 }],
    // At 69 the Dachshund and Collie can still hit her standing up. Much lower and they can't.
    crouch: [{ x: -32, y: 0, w: 66, h: 69 }],
    air: [{ x: -27, y: 10, w: 54, h: 100 }],
  },
  moves: {
    light: {
      name: 'Bap',
      startup: 4, active: 3, recovery: 8,
      damage: 4, hitstun: 12, blockstun: 9, knockback: 300, hitstop: 5,
      hitbox: { x: 15, y: 70, w: 60, h: 26 },
      cancels: ['heavy'],
    },
    heavy: {
      name: 'Claws Out',
      startup: 9, active: 4, recovery: 18,
      damage: 8, hitstun: 20, blockstun: 13, knockback: 480, hitstop: 9,
      hitbox: { x: 15, y: 40, w: 80, h: 62 },
      advance: 200, punish: 4,
      cancels: ['special'],
    },
    crouchLight: {
      name: 'Toe Beans',
      startup: 4, active: 3, recovery: 9,
      damage: 3, hitstun: 12, blockstun: 9, knockback: 250, hitstop: 5,
      hitbox: { x: 12, y: 2, w: 62, h: 26 },
      height: 'low', crouching: true,
      cancels: ['crouchHeavy'],
    },
    crouchHeavy: {
      name: 'Underfoot',
      startup: 9, active: 7, recovery: 21,
      damage: 7, hitstun: 20, blockstun: 12, knockback: 420, hitstop: 8,
      hitbox: { x: 0, y: 0, w: 78, h: 30 },
      advance: 420,
      height: 'low', crouching: true, knockdown: true,
    },
    special: {
      name: 'Pounce',
      startup: 15, active: 16, recovery: 24,
      damage: 7, hitstun: 24, blockstun: 13, knockback: 560, hitstop: 11,
      hitbox: { x: 0, y: 0, w: 66, h: 72 },
      duckTicks: 15, // Down low, wiggling.
      advance: 980, rise: 720, landing: 18, knockdown: true, punish: 5,
    },
    backSpecial: {
      name: 'Cover It Up',
      startup: 15, active: 1, recovery: 20,
      damage: 10, hitstun: 22, blockstun: 14, knockback: 300, hitstop: 8,
      hitbox: { x: -22, y: -15, w: 44, h: 30 },
      duckTicks: 17, // Down on all fours, scraping, and up as soon as the turf goes.
      height: 'low',
      // Turf scraped back at them, low over the grass. It breaks up where it lands, so it only goes so far.
      projectile: { x: 34, y: 22, speed: 640, lift: 160, gravity: 7, bounce: 0, life: 90, breaks: true },
    },
    downSpecial: {
      name: 'Hissy Fit',
      startup: 6, active: 9, recovery: 24,
      damage: 8, hitstun: 24, blockstun: 14, knockback: 620, hitstop: 9,
      // Both sides of her, so it also catches someone jumping over, but no bigger than she looks.
      hitbox: { x: -54, y: 38, w: 122, h: 97 },
      invuln: 4, knockdown: true,
    },
    throw: {
      name: 'Belly Trap',
      startup: 5, active: 2, recovery: 24,
      damage: 12, hitstun: 0, blockstun: 0, knockback: 900, hitstop: 8,
      hitbox: { x: 0, y: 20, w: 56, h: 80 },
      grab: { hold: 40, breakable: true },
    },
    backThrow: {
      name: 'Scratching Post',
      startup: 5, active: 2, recovery: 24,
      damage: 12, hitstun: 0, blockstun: 0, knockback: 700, hitstop: 8,
      hitbox: { x: 0, y: 20, w: 56, h: 80 },
      grab: { hold: 38, breakable: true, back: true },
    },
    airLight: {
      name: 'Mid-air Bap',
      startup: 4, active: 10, recovery: 8,
      damage: 4, hitstun: 16, blockstun: 11, knockback: 300, hitstop: 5,
      hitbox: { x: 5, y: 15, w: 60, h: 42 },
      height: 'overhead',
    },
    airHeavy: {
      name: 'Bunny Kick',
      startup: 6, active: 12, recovery: 10,
      damage: 7, hitstun: 19, blockstun: 13, knockback: 400, hitstop: 8,
      hitbox: { x: -5, y: -5, w: 72, h: 48 },
      height: 'overhead', punish: 4,
    },
  },
};
