import { getDef } from '../fighters';
import { Btn, U, type Box, type FighterState, type GameState, type MoveDef, type Projectile } from './types';

/** An axis-aligned box in stage units. y is height above the floor. */
export interface WorldBox {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export const STAGE_WIDTH = 960 * U;
/** How long the victim of a breakable throw has to press throw. */
export const BREAK_TICKS = 10;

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

/** Ticks a burrowing fighter takes to dig down. */
export const DIG_TICKS = 8;

export function isUnderground(f: FighterState): boolean {
  const m = currentMove(f);
  return f.action === 'attack' && !!m?.burrow && f.frame >= DIG_TICKS && f.frame < m.startup;
}

export function hurtboxes(f: FighterState): WorldBox[] {
  if (f.invuln > 0 || isUnderground(f) || ['knockdown', 'ko', 'grabbed', 'throw', 'win'].includes(f.action)) return [];
  const { stand, crouch, air } = getDef(f.def).hurtboxes;
  const move = currentMove(f);
  const low = f.action === 'crouch' || move?.crouching || f.frame < (move?.duckTicks ?? 0);
  const boxes = f.y > 0 ? air : low ? crouch : stand;
  return boxes.map((b) => toWorld(f, b));
}

/** Running round the opponent, so the two can pass through each other. */
export function isCircling(f: FighterState): boolean {
  const m = currentMove(f);
  return f.action === 'attack' && !!m?.circle && f.frame < m.startup;
}

/** The live hitbox, or null outside active frames. */
export function activeHitbox(f: FighterState): WorldBox | null {
  const m = currentMove(f);
  if (!m || m.projectile || m.counter || f.action !== 'attack') return null;
  if (f.frame < m.startup || f.frame >= m.startup + m.active) return null;
  return toWorld(f, m.hitbox);
}

export function projectileBox(s: GameState, p: Projectile): WorldBox {
  const b = getDef(s.fighters[p.owner].def).moves[p.move].hitbox;
  const left = p.x + b.x * U;
  const bottom = p.y + b.y * U;
  return { left, right: left + b.w * U, bottom, top: bottom + b.h * U };
}

/** `dir` is the way the attack is travelling, so blocking means holding that way. */
function isBlocking(f: FighterState, dir: 1 | -1, move: MoveDef): boolean {
  if (f.y > 0) return false;
  if (f.action === 'blockstun') return true;
  if (!['idle', 'walkForward', 'walkBack', 'crouch'].includes(f.action)) return false;
  const crouching = (f.prevInput & Btn.Down) !== 0;
  if (move.height === 'low' && !crouching) return false;
  if (move.height === 'overhead' && crouching) return false;
  return (f.prevInput & (dir === 1 ? Btn.Right : Btn.Left)) !== 0;
}

/** Finished attacking or landing from a jump, and not yet able to do anything about it. */
export function isRecovering(f: FighterState): boolean {
  const m = currentMove(f);
  return f.action === 'land' || (f.action === 'attack' && !!m && f.frame >= m.startup + m.active);
}

function canBeGrabbed(f: FighterState): boolean {
  return f.y === 0 && !['hitstun', 'blockstun', 'herded'].includes(f.action);
}

export function setAction(f: FighterState, action: FighterState['action']): void {
  f.action = action;
  f.frame = 0;
  f.move = null;
  f.hasHit = false;
  f.armourUsed = false;
}

interface Contact {
  attacker: 0 | 1;
  move: MoveDef;
  dir: 1 | -1;
  /** Set when something thrown made the contact, rather than the attacker. */
  projectile?: Projectile;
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
  if (move.drive && d.y > 0) return null;
  for (const h of hurtboxes(d)) {
    if (overlaps(box, h)) {
      const dir = d.x === a.x ? a.facing : d.x > a.x ? 1 : -1;
      return { attacker: i, move, dir, ...centreOfOverlap(box, h) };
    }
  }
  return null;
}

function centreOfOverlap(a: WorldBox, b: WorldBox): { x: number; y: number } {
  const mid = (p: number, q: number) => Math.round((p + q) / 2);
  return {
    x: mid(Math.max(a.left, b.left), Math.min(a.right, b.right)),
    y: mid(Math.max(a.bottom, b.bottom), Math.min(a.top, b.top)),
  };
}

/** Projectiles that touch each other cancel out. */
function clashProjectiles(s: GameState): void {
  const mine = s.projectiles.find((p) => p.owner === 0);
  const theirs = s.projectiles.find((p) => p.owner === 1);
  if (!mine || !theirs) return;
  const a = projectileBox(s, mine);
  const b = projectileBox(s, theirs);
  if (!overlaps(a, b)) return;
  s.projectiles = [];
  s.events.push({ type: 'clash', ...centreOfOverlap(a, b) });
}

function findProjectileContacts(s: GameState): Contact[] {
  const contacts: Contact[] = [];
  for (const p of s.projectiles) {
    const box = projectileBox(s, p);
    const hurt = hurtboxes(s.fighters[p.owner === 0 ? 1 : 0]).find((h) => overlaps(box, h));
    if (!hurt) continue;
    contacts.push({
      attacker: p.owner,
      move: getDef(s.fighters[p.owner].def).moves[p.move],
      dir: p.vx > 0 ? 1 : -1,
      projectile: p,
      ...centreOfOverlap(box, hurt),
    });
  }
  return contacts;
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
  const { move, dir } = c;
  if (c.projectile) {
    s.projectiles = s.projectiles.filter((p) => p !== c.projectile);
    if (move.projectile?.breaks) s.events.push({ type: 'smash', x: c.projectile.x, y: c.projectile.y });
  } else a.hasHit = true;

  // Against a wall the defender can't slide back, so the attacker does instead.
  const room = dir === 1 ? STAGE_WIDTH - d.x : d.x;
  if (!c.projectile && room < (getDef(d.def).halfWidth + 8) * U) a.push = -dir * Math.floor(move.knockback / 2);

  s.hitstop = Math.max(s.hitstop, move.hitstop);

  const own = currentMove(d);
  const countering =
    own?.counter && d.action === 'attack' && !d.hasHit &&
    d.frame >= own.startup && d.frame < own.startup + own.active;
  if (own?.counter && d.hasHit && d.invuln > 0) {
    // Already turned a strike back this very tick, so nothing else gets through either.
    s.events.push({ type: 'block', x: c.x, y: c.y, target: di, strength: move.hitstop });
    return;
  }
  if (countering && (c.projectile || move.drive)) {
    // Thrown things just bounce off, and there's no herding the dead.
    s.events.push({ type: 'block', x: c.x, y: c.y, target: di, strength: move.hitstop });
    return;
  }
  if (countering) {
    d.hasHit = true;
    d.frame = own.startup + own.active;
    d.invuln = own.recovery;
    s.hitstop = own.hitstop;
    dealDamage(s, c.attacker, own.damage);
    launch(a, -dir * own.knockback);
    s.events.push({ type: 'counter', x: c.x, y: c.y });
    s.events.push({ type: 'hit', x: c.x, y: c.y, target: c.attacker, strength: own.hitstop });
    return;
  }
  const halfDamage = Math.ceil(move.damage / 2);
  if (
    own?.armour && d.action === 'attack' && !d.armourUsed &&
    d.frame < own.startup + own.active && d.health > halfDamage
  ) {
    d.armourUsed = true;
    d.health -= halfDamage;
    s.events.push({ type: 'armour', x: c.x, y: c.y, target: di, strength: move.hitstop });
    return;
  }
  s.events.push({ type: blocked ? 'block' : 'hit', x: c.x, y: c.y, target: di, strength: move.hitstop });

  if (blocked) {
    setAction(d, 'blockstun');
    d.stun = move.blockstun;
    d.vx = 0;
    d.push = dir * move.knockback;
    return;
  }

  const caught = move.punish && isRecovering(d);
  if (caught) s.events.push({ type: 'punish', x: c.x, y: c.y });
  dealDamage(s, di, move.damage + (caught ? move.punish! : 0));
  if (d.health <= 0 || move.knockdown || d.y > 0) {
    launch(d, dir * Math.floor(move.knockback * 0.7));
  } else if (move.drive) {
    setAction(d, 'herded');
    d.stun = move.hitstun;
    d.vx = dir * move.drive.speed;
    d.push = 0;
    d.penDamage = move.drive.penDamage;
  } else {
    setAction(d, 'hitstun');
    d.stun = move.hitstun;
    d.vx = 0;
    d.push = dir * move.knockback;
  }
}

/** Both fighters shove off each other, unhurt. */
function breakGrab(s: GameState, x: number, y: number): void {
  const [p, q] = s.fighters;
  const dir = q.x >= p.x ? 1 : -1;
  for (const [f, away] of [[p, -dir], [q, dir]] as const) {
    setAction(f, 'blockstun');
    f.stun = 16;
    f.push = away * 900;
    f.buffered = null;
    f.bufferTtl = 0;
  }
  s.events.push({ type: 'tech', x, y });
}

/** Runs before either fighter acts, so escaping works the same from both sides. */
export function checkThrowBreak(s: GameState): void {
  for (const i of [0, 1] as const) {
    const victim = s.fighters[i];
    const thrower = s.fighters[i === 0 ? 1 : 0];
    if (victim.action !== 'grabbed' || victim.buffered !== 'throw' || victim.frame >= BREAK_TICKS) continue;
    if (!currentMove(thrower)?.grab?.breakable) continue;
    breakGrab(s, Math.round((victim.x + thrower.x) / 2), 70 * U);
  }
}

/** Still trying to throw, so being thrown at the same moment is a break. */
function isThrowing(f: FighterState): boolean {
  const m = currentMove(f);
  return f.action === 'attack' && m?.grab?.breakable === true && f.frame < m.startup + m.active;
}

/** Find every contact first, then apply, so neither player gets priority from their slot. */
export function resolveCombat(s: GameState): void {
  clashProjectiles(s);
  const contacts = [findContact(s, 0), findContact(s, 1), ...findProjectileContacts(s)].filter(
    (c): c is Contact => c !== null,
  );
  const strikes = contacts.filter((c) => !c.move.grab);
  const grabs = contacts.filter((c) => c.move.grab);

  const blocked = strikes.map((c) =>
    isBlocking(s.fighters[c.attacker === 0 ? 1 : 0], c.dir, c.move),
  );
  strikes.forEach((c, i) => applyStrike(s, c, blocked[i]));
  if (strikes.length > 0) return; // A strike beats a grab.

  if (grabs.length === 2) {
    breakGrab(s, grabs[0].x, grabs[0].y);
  } else if (grabs.length === 1) {
    const [c] = grabs;
    const a = s.fighters[c.attacker];
    const d = s.fighters[c.attacker === 0 ? 1 : 0];
    if (c.move.grab?.breakable && isThrowing(d)) return breakGrab(s, c.x, c.y);
    const move = a.move;
    setAction(a, 'throw');
    a.move = move;
    setAction(d, 'grabbed');
    a.vx = d.vx = a.push = d.push = 0;
    s.events.push({ type: 'grab', x: c.x, y: c.y });
  }
}
