import { getDef } from '../fighters';
import { Btn, U, type CpuState, type GameState, type Input, type MoveId } from './types';

/** Advances the CPU's own seeded generator and returns 0-99. */
function roll(c: CpuState): number {
  c.rng = (Math.imul(c.rng, 1664525) + 1013904223) >>> 0;
  return (c.rng >>> 16) % 100;
}

/** Chooses this tick's input for a CPU fighter. Only touches its own CpuState. */
export function cpuInput(s: GameState, i: 0 | 1): Input {
  const c = s.cpu[i];
  if (!c || s.phase !== 'fight') return 0;
  const me = s.fighters[i];
  const foe = s.fighters[i === 0 ? 1 : 0];
  const def = getDef(me.def);
  const forward = foe.x >= me.x ? Btn.Right : Btn.Left;
  const back = forward === Btn.Right ? Btn.Left : Btn.Right;
  const commands: Record<MoveId, Input> = {
    light: Btn.Light,
    heavy: Btn.Heavy,
    crouchLight: Btn.Down | Btn.Light,
    crouchHeavy: Btn.Down | Btn.Heavy,
    airLight: Btn.Light,
    airHeavy: Btn.Heavy,
    throw: Btn.Throw,
    backThrow: back | Btn.Throw,
    special: Btn.Special,
    backSpecial: back | Btn.Special,
    downSpecial: Btn.Down | Btn.Special,
  };
  const gap =
    Math.abs(foe.x - me.x) / U - def.halfWidth - getDef(foe.def).halfWidth;

  // Sometimes escapes a throw. Asked once per throw, after a moment to react.
  if (me.action === 'grabbed') return me.frame === 6 && roll(c) < 35 ? commands.throw : 0;

  // Follow up a move that connected.
  if (me.action === 'attack' && me.hasHit) {
    const next = me.move && def.moves[me.move].cancels?.[0];
    if (next && roll(c) < 12) return commands[next];
    return 0;
  }

  // React to an incoming attack, after a human-ish delay. A string of attacks with no gap only gets
  // one reaction, which keeps the CPU beatable: it's hard enough already.
  const incoming = s.projectiles.some((p) => p.owner !== i && Math.abs(p.x - me.x) < 130 * U);
  if (foe.action !== 'attack' && !incoming) c.reacted = false;
  else if (!c.reacted && (incoming || (foe.frame >= 5 && gap < 110))) {
    c.reacted = true;
    const r = roll(c);
    if (r < 55) {
      // Usually guesses the right height.
      const low = foe.action === 'attack' && getDef(foe.def).moves[foe.move!].height === 'low';
      c.hold = low === r < 42 ? 'crouchBack' : 'back';
      c.timer = 22;
    } else if (r < 65) {
      c.hold = 'jump';
      c.timer = 3;
    } else if (r < 80 && def.moves.special.counter && !incoming) {
      return commands.special;
    }
  }

  let attack: MoveId | null = null;
  if (c.timer > 0) {
    c.timer--;
  } else {
    c.timer = 8 + Math.floor(roll(c) / 6);
    const r = roll(c);
    const special = def.moves.special;
    if (me.y > 0) {
      c.hold = 'none';
      if (gap < 60) attack = r < 60 ? 'airHeavy' : 'airLight';
    } else if (foe.y > 0 && gap < 70 && r < 35) {
      attack = 'downSpecial';
    } else if (gap > 130) {
      c.hold = r < 66 ? 'forward' : r < 78 ? 'jump' : 'none';
      if (r >= 86) attack = 'backSpecial';
    } else if (gap > 45) {
      if (r < 40) c.hold = 'forward';
      else if (r < 55) c.hold = 'back';
      else if (r < 64) c.hold = 'jump';
      else if (r < 82) {
        c.hold = 'none';
        attack = r < 70 ? 'backSpecial' : r < 76 ? 'crouchHeavy' : 'heavy';
      } else if (!special.grab && !special.counter && r < 92) {
        c.hold = 'none';
        attack = 'special';
      } else c.hold = 'none';
    } else {
      c.hold = r < 15 ? 'back' : r < 22 ? 'crouch' : 'none';
      if (r >= 30 && r < 46) attack = 'light';
      else if (r >= 46 && r < 60) attack = 'crouchLight';
      else if (r >= 60 && r < 68) attack = 'heavy';
      else if (r >= 68 && r < 76) attack = 'crouchHeavy';
      else if (r >= 76 && r < 88) attack = 'special';
      else if (r >= 88 && r < 94) attack = 'throw';
      else if (r >= 94) attack = 'backThrow';
    }
  }

  if (attack) {
    c.hold = 'none';
    return commands[attack];
  }
  return {
    none: 0,
    forward,
    back,
    crouchBack: back | Btn.Down,
    crouch: Btn.Down,
    jump: Btn.Up | forward,
  }[c.hold];
}
