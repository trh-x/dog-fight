import { getDef } from '../fighters';
import { Btn, U, type Box, type FighterState, type GameState, type MoveDef } from './types';

/** An axis-aligned box in stage units. y is height above the floor. */
export interface WorldBox {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export const STAGE_WIDTH = 960 * U;
/** How long a grab holds its victim before the throw lands. */
export const THROW_HOLD = 28;

export function toWorld(f: FighterState, b: Box): WorldBox {
  const left = f.facing === 1 ? f.x + b.x * U : f.x - (b.x + b.w) * U;
  const bottom = f.y + b.y * U;
  return { left, right: left + b.w * U, bottom, top: bottom + b.h * U };
}

export function overlaps(a: WorldBox, b: WorldBox): boolean {
  return a.left < b.right && b.left < a.right && a.bottom < b.top && b.bottom < a.top;
}

export function currentMove(f: FighterState): MoveDef | null {
  return f.move ? getDef(f.def).moves[f.move] : null;
}

export function hurtboxes(f: FighterState): WorldBox[] {
  if (f.invuln > 0 || ['knockdown', 'ko', 'grabbed', 'throw', 'win'].includes(f.action)) return [];
  const { stand, crouch, air } = getDef(f.def).hurtboxes;
  const boxes = f.y > 0 ? air : f.action === 'crouch' ? crouch : stand;
  return boxes.map((b) => toWorld(f, b));
}

/** The live hitbox, or null outside active frames. */
export function activeHitbox(f: FighterState): WorldBox | null {
  const m = currentMove(f);
  if (!m || f.action !== 'attack') return null;
  if (f.frame < m.startup || f.frame >= m.startup + m.active) return null;
  return toWorld(f, m.hitbox);
}

function isBlocking(f: FighterState, attacker: FighterState): boolean {
  if (f.y > 0) return false;
  if (f.action === 'blockstun') return true;
  if (!['idle', 'walkForward', 'walkBack', 'crouch'].includes(f.action)) return false;
  const away = attacker.x > f.x ? Btn.Left : Btn.Right;
  return (f.prevInput & away) !== 0;
}

function canBeGrabbed(f: FighterState): boolean {
  return f.y === 0 && f.action !== 'hitstun' && f.action !== 'blockstun';
}

export function setAction(f: FighterState, action: FighterState['action']): void {
  f.action = action;
  f.frame = 0;
  f.move = null;
  f.hasHit = false;
}

interface Contact {
  attacker: 0 | 1;
  move: MoveDef;
  x: number;
  y: number;
}

function findContact(s: GameState, i: 0 | 1): Contact | null {
  const a = s.fighters[i];
  const d = s.fighters[i === 0 ? 1 : 0];
  const move = currentMove(a);
  const box = activeHitbox(a);
  if (!move || !box || a.hasHit) return null;
  if (move.grab && !canBeGrabbed(d)) return null;
  for (const h of hurtboxes(d)) {
    if (overlaps(box, h)) {
      const mid = (p: number, q: number) => Math.round((p + q) / 2);
      return {
        attacker: i,
        move,
        x: mid(Math.max(box.left, h.left), Math.min(box.right, h.right)),
        y: mid(Math.max(box.bottom, h.bottom), Math.min(box.top, h.top)),
      };
    }
  }
  return null;
}

/** Knock a fighter off their feet. `speed` is signed. */
export function launch(f: FighterState, speed: number): void {
  setAction(f, f.health <= 0 ? 'ko' : 'knockdown');
  f.y = Math.max(f.y, 1);
  f.vx = speed;
  f.vy = 850;
  f.push = 0;
  f.stun = 0;
}

export function dealDamage(s: GameState, target: 0 | 1, base: number): void {
  const f = s.fighters[target];
  const scale = Math.max(50, 100 - f.comboTaken * 10);
  f.health = Math.max(0, f.health - Math.max(1, Math.floor((base * scale) / 100)));
  f.comboTaken++;
}

function applyStrike(s: GameState, c: Contact, blocked: boolean): void {
  const di = c.attacker === 0 ? 1 : 0;
  const a = s.fighters[c.attacker];
  const d = s.fighters[di];
  const dir = d.x === a.x ? a.facing : d.x > a.x ? 1 : -1;
  const { move } = c;
  a.hasHit = true;

  // Against a wall the defender can't slide back, so the attacker does instead.
  const room = dir === 1 ? STAGE_WIDTH - d.x : d.x;
  if (room < (getDef(d.def).halfWidth + 8) * U) a.push = -dir * Math.floor(move.knockback / 2);

  s.hitstop = Math.max(s.hitstop, move.hitstop);
  s.events.push({ type: blocked ? 'block' : 'hit', x: c.x, y: c.y, target: di, strength: move.hitstop });

  if (blocked) {
    setAction(d, 'blockstun');
    d.stun = move.blockstun;
    d.vx = 0;
    d.push = dir * move.knockback;
    return;
  }

  dealDamage(s, di, move.damage);
  if (d.health <= 0 || move.knockdown || d.y > 0) {
    launch(d, dir * Math.floor(move.knockback * 0.7));
  } else {
    setAction(d, 'hitstun');
    d.stun = move.hitstun;
    d.vx = 0;
    d.push = dir * move.knockback;
  }
}

/** Find every contact first, then apply, so neither player gets priority from their slot. */
export function resolveCombat(s: GameState): void {
  const contacts = [findContact(s, 0), findContact(s, 1)].filter((c): c is Contact => c !== null);
  const strikes = contacts.filter((c) => !c.move.grab);
  const grabs = contacts.filter((c) => c.move.grab);

  const blocked = strikes.map((c) =>
    isBlocking(s.fighters[c.attacker === 0 ? 1 : 0], s.fighters[c.attacker]),
  );
  strikes.forEach((c, i) => applyStrike(s, c, blocked[i]));
  if (strikes.length > 0) return; // A strike beats a grab.

  if (grabs.length === 2) {
    const [p, q] = s.fighters;
    const dir = q.x >= p.x ? 1 : -1;
    for (const [f, away] of [[p, -dir], [q, dir]] as const) {
      setAction(f, 'blockstun');
      f.stun = 16;
      f.push = away * 900;
    }
    s.events.push({ type: 'tech', x: grabs[0].x, y: grabs[0].y });
  } else if (grabs.length === 1) {
    const [c] = grabs;
    const a = s.fighters[c.attacker];
    const d = s.fighters[c.attacker === 0 ? 1 : 0];
    const move = a.move;
    setAction(a, 'throw');
    a.move = move;
    setAction(d, 'grabbed');
    a.vx = d.vx = a.push = d.push = 0;
    s.events.push({ type: 'grab', x: c.x, y: c.y });
  }
}
