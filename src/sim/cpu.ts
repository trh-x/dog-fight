import { getDef } from '../fighters';
import { Btn, U, type CpuState, type GameState, type Input } from './types';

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
  const gap =
    Math.abs(foe.x - me.x) / U - def.halfWidth - getDef(foe.def).halfWidth;

  // Follow up a move that connected.
  if (me.action === 'attack' && me.hasHit) {
    const next = me.move && def.moves[me.move].cancels?.[0];
    if (next && roll(c) < 12) return next === 'heavy' ? Btn.Heavy : Btn.Special;
    return 0;
  }

  // React once to each incoming attack, after a human-ish delay.
  if (foe.action !== 'attack') c.reacted = false;
  else if (!c.reacted && foe.frame >= 5 && gap < 110) {
    c.reacted = true;
    const r = roll(c);
    if (r < 55) {
      c.hold = 'back';
      c.timer = 22;
    } else if (r < 65) {
      c.hold = 'jump';
      c.timer = 3;
    }
  }

  let press = 0;
  if (c.timer > 0) {
    c.timer--;
  } else {
    c.timer = 8 + Math.floor(roll(c) / 6);
    const r = roll(c);
    const special = def.moves.special;
    if (me.y > 0) {
      c.hold = 'none';
      if (gap < 60) press = Btn.Heavy;
    } else if (gap > 130) {
      c.hold = r < 72 ? 'forward' : r < 84 ? 'jump' : 'none';
    } else if (gap > 45) {
      if (r < 40) c.hold = 'forward';
      else if (r < 55) c.hold = 'back';
      else if (r < 64) c.hold = 'jump';
      else if (r < 82) {
        c.hold = 'none';
        press = Btn.Heavy;
      } else if (!special.grab && r < 92) {
        c.hold = 'none';
        press = Btn.Special;
      } else c.hold = 'none';
    } else {
      c.hold = r < 15 ? 'back' : r < 22 ? 'crouch' : 'none';
      if (r >= 30 && r < 60) press = Btn.Light;
      else if (r >= 60 && r < 74) press = Btn.Heavy;
      else if (r >= 74 && r < 88) press = Btn.Special;
    }
  }

  const held = { none: 0, forward, back, crouch: Btn.Down, jump: Btn.Up | forward }[c.hold];
  return held | press;
}
