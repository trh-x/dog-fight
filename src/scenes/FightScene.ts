import * as Phaser from 'phaser';
import { beatSounds, eventSounds, panAt } from '../audio/cues';
import { sound } from '../audio/player';
import { getDef } from '../fighters';
import { controls, setCommandHandler } from '../input/controls';
import { BALL_X, BELLY_TRAP, DIG_PULL_FRAME, COVER, DogRenderer, SCRATCH, SIT, SLAM, drawBall, drawChicken, drawClods, drawMound, drawRope, isPuffedUp, pickupFrame, throwStyle } from '../render/drawDog';
import type { RollbackSession } from '../net/rollback';
import { drawPark } from '../render/park';
import { drawOffset, placeVictim, type Placement } from '../render/throws';
import { DIG_TICKS, activeHitbox, currentMove, hurtboxes, isUnderground, projectileBox, type WorldBox } from '../sim/combat';
import { WINS_NEEDED, createMatch, step } from '../sim/step';
import { TICKS_PER_SECOND, U, type Difficulty, type FighterState, type GameEvent, type GameState, type Input, type MoveDef, type MoveId } from '../sim/types';
import { MODE_KEYS, type MatchChoice, type Mode } from './SelectScene';

export const VIEW_W = 960;
export const VIEW_H = 540;
const FLOOR = 455;
/** How long the result of a CPU vs CPU match stays up before the next one starts. */
const REMATCH_TICKS = 300;
const TICK_MS = 1000 / TICKS_PER_SECOND;
const BAR_W = 370;
const MOVE_LIST: [MoveId, string][] = [
  ['light', 'Light'],
  ['heavy', 'Heavy'],
  ['crouchLight', 'Down + Light'],
  ['crouchHeavy', 'Down + Heavy'],
  ['airLight', 'Jump, Light'],
  ['airHeavy', 'Jump, Heavy'],
  ['throw', 'Throw'],
  ['backThrow', 'Back + Throw'],
  ['special', 'Special'],
  ['backSpecial', 'Back + Special'],
  ['downSpecial', 'Down + Special'],
];
/** How long to have been waiting for the other player before saying so. */
const WAIT_NOTICE_MS = 400;
const FONT = 'Impact, "Arial Black", sans-serif';

/** A match against someone on another computer. */
export interface Online {
  session: RollbackSession;
  picks: [string, string];
  /** Presses the buttons, instead of the keyboard or gamepad. */
  read?: (s: GameState) => Input;
  showStats?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  colour: number;
  /** The effect it belongs to, if that might be taken back. */
  effect?: number;
}

export class FightScene extends Phaser.Scene {
  /** The simulation state being shown. Everything else here is presentation only. */
  state!: GameState;
  private mode: Mode = 'vsCpu';
  private difficulty: Difficulty = 'normal';
  /** Who P1 and P2 (or the CPU) are playing as. */
  private picks: [string, string] = ['cockapoo', 'bulldog'];
  private showBoxes = false;
  /** The move list is open, which also pauses the fight. */
  private paused = false;
  private moveList!: Phaser.GameObjects.Container;
  private accumulator = 0;
  private online: Online | null = null;
  /** How long the fight has been held up waiting for the other player. */
  private waitingMs = 0;
  /** The effect being started, and which ones are behind the popup, shake and combo counters. */
  private effect: number | undefined;
  private popupEffect: number | undefined;
  private shakeEffect: number | undefined;
  private comboEffects: [number | undefined, number | undefined] = [undefined, undefined];
  private help!: Phaser.GameObjects.Text;
  private stats!: Phaser.GameObjects.Text;
  private dogs!: [DogRenderer, DogRenderer];
  private dogLayers!: [Phaser.GameObjects.Graphics, Phaser.GameObjects.Graphics];
  /** Where each dog's teeth were last drawn, in stage pixels. */
  private mouths = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private shadows!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private names!: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private timer!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private subBanner!: Phaser.GameObjects.Text;
  private combos!: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private popup!: Phaser.GameObjects.Text;
  private popupMs = 0;
  private comboMs: [number, number] = [0, 0];
  private trail: [number, number] = [1, 1];
  private particles: Particle[] = [];
  /** Spilt tea, soaking into the grass. */
  private puddles: { x: number; ms: number; effect?: number }[] = [];

  constructor() {
    super('fight');
  }

  /** Who is fighting, from the select screen. */
  init({ picks, mode, difficulty, online }: Partial<MatchChoice> & { online?: Online }): void {
    this.online = online ?? null;
    if (online) {
      this.picks = online.picks;
      this.mode = 'twoPlayer';
      return;
    }
    if (difficulty) this.difficulty = difficulty;
    if (picks) this.picks = picks;
    if (mode) this.mode = mode;
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(VIEW_W / 2, VIEW_H / 2);
    drawPark(this.add.graphics());
    this.shadows = this.add.graphics();
    this.dogLayers = [this.add.graphics(), this.add.graphics()];
    this.dogs = [new DogRenderer(this.dogLayers[0]), new DogRenderer(this.dogLayers[1])];
    this.fx = this.add.graphics().setDepth(5);
    this.hud = this.add.graphics().setDepth(10);

    this.names = [this.label(30, 52, 20), this.label(VIEW_W - 30, 52, 20).setOrigin(1, 0)];
    this.timer = this.label(VIEW_W / 2, 40, 40).setOrigin(0.5);
    this.banner = this.label(VIEW_W / 2, 190, 84).setOrigin(0.5);
    this.subBanner = this.label(VIEW_W / 2, 255, 26).setOrigin(0.5);
    this.popup = this.label(0, 0, 26, '#9fe0ff').setOrigin(0.5);
    this.combos = [
      this.label(40, 125, 34, '#ffd34d'),
      this.label(VIEW_W - 40, 125, 34, '#ffd34d').setOrigin(1, 0),
    ];
    this.help = this.add
      .text(
        VIEW_W / 2, VIEW_H - 16, '',
        { fontFamily: 'system-ui, sans-serif', fontSize: 11.5, color: '#ffffff', resolution: 2 },
      )
      .setOrigin(0.5)
      .setDepth(10);

    this.stats = this.add
      .text(8, VIEW_H - 46, '', { fontFamily: 'monospace', fontSize: 11, color: '#ffffff', backgroundColor: '#1d2733', resolution: 2 })
      .setDepth(10)
      .setVisible(!!this.online?.showStats);

    setCommandHandler((code) => this.onCommand(code));
    this.newMatch();
  }

  private label(x: number, y: number, size: number, color = '#ffffff'): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, '', {
        fontFamily: FONT, fontSize: size, color,
        stroke: '#1d2733', strokeThickness: Math.max(4, size / 8),
        padding: { x: 6, y: 4 }, resolution: 2,
      })
      .setDepth(10);
  }

  private onCommand(code: string): void {
    if (code === 'KeyM' || (code === 'Escape' && this.moveList.visible)) {
      this.moveList.setVisible(!this.moveList.visible);
      this.paused = this.moveList.visible && !this.online; // There's no pausing someone else's fight.
    } else if (code === 'Backquote' || code === 'IntlBackslash') {
      this.showBoxes = !this.showBoxes;
    } else if (this.online) {
      // Everything else restarts or leaves the match, which one side can't do alone.
    } else if (MODE_KEYS[code]) {
      this.mode = MODE_KEYS[code];
      this.newMatch();
    } else if (code === 'KeyC') {
      this.scene.start('select', { picks: this.picks, mode: this.mode, difficulty: this.difficulty });
    } else if (code === 'KeyR') {
      this.newMatch();
    }
  }

  private helpText(): string {
    const audio = `V Sound (${sound.muted ? 'off' : 'on'})`;
    return this.online
      ? `WASD + F G H  or  Arrows + J K L      F+G / J+K = throw      away = block      double-tap = dash      M Moves   ${audio}`
      : `P1  WASD + F G H      P2  Arrows + J K L      F+G / J+K = throw      away = block      double-tap = dash      C Choose fighters   M Moves   R Rematch   ${audio}   \` Boxes`;
  }

  private buildMoveList(): Phaser.GameObjects.Container {
    const panel = this.add.graphics();
    panel.fillStyle(0x16202b, 0.93).fillRoundedRect(60, 84, VIEW_W - 120, 410, 14);
    const items: Phaser.GameObjects.GameObject[] = [panel];
    const text = (x: number, y: number, str: string, size: number, color: string) =>
      items.push(
        this.add.text(x, y, str, { fontFamily: 'system-ui, sans-serif', fontSize: size, color, resolution: 2 }),
      );
    this.picks.forEach((id, col) => {
      const def = getDef(id);
      const x = 90 + col * 400;
      text(x, 102, def.name, 22, '#ffd34d');
      MOVE_LIST.forEach(([move, command], row) => {
        const m = def.moves[move];
        const notes = [
          m.height === 'low' && 'low',
          m.height === 'overhead' && 'overhead',
          m.grab && (m.grab.breakable ? 'unblockable' : 'unblockable, unbreakable'),
          m.projectile && 'projectile',
          m.counter && 'counters strikes',
          m.burrow && 'tunnels to them',
          m.drive && 'herds them away',
          m.circle && 'runs behind',
          m.punish && 'punishes',
          m.armour && 'absorbs a hit',
          m.invuln && 'invincible start',
          m.knockdown && 'knocks down',
        ].filter(Boolean);
        const y = 138 + row * 26;
        text(x, y, command, 14, '#9fb4c8');
        text(x + 115, y, m.name, 14, '#ffffff');
        text(x + 240, y + 2, notes.join(', '), 11, '#8fd08a');
      });
    });
    text(90, 430, 'Throw: light + heavy together up close (or T for P1, I for P2, RB on a gamepad). Press throw as you are grabbed to break free.', 13, '#ffffff');
    text(90, 450, 'Block lows crouching (down + away) and overheads standing (away). Everything else can be blocked either way.', 13, '#ffffff');
    text(90, 471, 'M  Back to the fight', 13, '#ffd34d');
    return this.add.container(0, 0, items).setDepth(20).setVisible(false);
  }

  private playerLabel(i: number): string {
    if (this.online) return i === this.online.session.local ? 'YOU' : `P${i + 1}`;
    if (this.mode === 'cpuVsCpu') return `CPU ${i + 1}`;
    return this.isCpu(i) ? 'CPU' : `P${i + 1}`;
  }

  private isCpu(i: number): boolean {
    return this.mode === 'cpuVsCpu' || (this.mode === 'vsCpu' && i === 1);
  }

  private newMatch(): void {
    sound.stopAll();
    this.paused = false;
    this.moveList?.destroy();
    this.moveList = this.buildMoveList();
    this.dogs[1].alt = this.picks[0] === this.picks[1];
    this.state = this.online?.session.state ?? createMatch({
      fighters: this.picks,
      cpu: [this.isCpu(0) && this.difficulty, this.isCpu(1) && this.difficulty],
      seed: Date.now() >>> 0,
    });
    this.accumulator = 0;
    this.waitingMs = 0;
    this.particles = [];
    this.puddles = [];
    this.comboMs = [0, 0];
    this.popupMs = 0;
    this.trail = [1, 1];
    this.names.forEach((t, i) => {
      t.setText(`${getDef(this.state.fighters[i].def).name}  ${this.playerLabel(i)}${this.isCpu(i) ? ` (${this.difficulty.toUpperCase()})` : ''}`);
    });
  }

  override update(time: number, delta: number): void {
    this.help.setText(this.helpText());
    if (this.paused) {
      controls.read(); // Discard presses made while paused.
      return;
    }
    const dt = Math.min(delta, 100); // Don't fast-forward after the tab has been hidden.
    this.accumulator += dt;
    const tickMs = TICK_MS / (this.online?.session.speed ?? 1);
    while (this.accumulator >= tickMs) {
      this.accumulator -= tickMs;
      if (!this.advance()) {
        this.accumulator = 0; // Don't rush to catch up afterwards.
        this.waitingMs += dt;
        break;
      }
      this.waitingMs = 0;
      // These go by the present, so they aren't repeated by a replay. By the time a throw
      // reaches its first beat it's too old to be a wrong guess.
      if (this.state.hitstop === 0) {
        this.sprayDirt();
        this.shedFur();
        this.throwEffects();
        for (const f of this.state.fighters) for (const name of beatSounds(f)) sound.play(name, { pan: panAt(f.x) });
      }
    }
    // Watching the CPU play itself: after a while on the result, go again.
    if (this.mode === 'cpuVsCpu' && !this.online && this.state.phase === 'matchEnd' && this.state.phaseTicks >= REMATCH_TICKS) this.newMatch();
    this.drawFighters(time, dt);
    this.drawEffects(dt);
    this.drawHud(dt);
  }

  /** Plays one tick. Returns false if it's held up waiting for the other player. */
  private advance(): boolean {
    if (!this.online) {
      this.state = step(this.state, controls.read());
      this.state.events.forEach((e) => this.onEvent(e, this.state));
      return true;
    }
    const { session, read } = this.online;
    // Either set of keys will do, since there's only one player here.
    const { advanced, play, cancel } = session.tick(() => {
      const [a, b] = controls.read();
      return read ? read(session.state) : a | b;
    });
    this.state = session.state;
    cancel.forEach((id) => this.cancelEffect(id));
    for (const { id, event, state } of play) {
      this.effect = id;
      this.onEvent(event, state);
    }
    this.effect = undefined;
    return advanced;
  }

  /** Takes back an effect for something that turned out not to have happened. */
  private cancelEffect(id: number): void {
    sound.cancel(id);
    this.particles = this.particles.filter((p) => p.effect !== id);
    this.puddles = this.puddles.filter((p) => p.effect !== id);
    if (this.popupEffect === id) this.popupMs = 0;
    if (this.shakeEffect === id) this.cameras.main.shakeEffect.reset();
    this.comboEffects.forEach((effect, side) => {
      if (effect === id) this.comboMs[side] = 0;
    });
  }

  private shake(ms: number, px: number): void {
    this.cameras.main.shake(ms, px / VIEW_W, true);
    this.shakeEffect = this.effect;
  }

  private say(text: string, x: number, y: number, ms: number): void {
    this.popup.setText(text).setPosition(x, y);
    this.popupMs = ms;
    this.popupEffect = this.effect;
  }

  /** `state` is the one the event happened in, which may be slightly in the past. */
  private onEvent(e: GameEvent, state: GameState): void {
    for (const name of eventSounds(e, state)) sound.play(name, { pan: panAt(e.x), effect: this.effect });
    const x = e.x / U;
    const y = FLOOR - e.y / U;
    switch (e.type) {
      case 'hit': {
        this.burst(x, y, 6 + e.strength, [0xffd34d, 0xffffff, 0xff8a3d]);
        if (e.strength >= 9) this.shake(120, e.strength * 0.45);
        if (state.fighters[e.target].action === 'herded') this.say('baa?', state.fighters[e.target].x / U, FLOOR - 165, 650);
        const hits = state.fighters[e.target].comboTaken;
        if (hits >= 2) {
          const side = e.target === 0 ? 1 : 0;
          this.combos[side].setText(`${hits} HITS!`);
          this.comboMs[side] = 1100;
          this.comboEffects[side] = this.effect;
        }
        break;
      }
      case 'block':
        this.burst(x, y, 6, [0x9fe0ff, 0xffffff]);
        break;
      case 'armour':
        this.burst(x, y, 10, [0xff5a3d, 0xffd34d]);
        break;
      case 'tech':
        this.say('BREAK!', x, y - 85, 700);
        this.burst(x, y, 14, [0x9fe0ff, 0xffffff]);
        break;
      case 'counter':
        this.say('GOTCHA!', x, y - 70, 800);
        break;
      case 'punish':
        this.say('TSK!', x, y - 60, 600);
        this.burst(x, y, 8, [0xff5a3d, 0xffd34d]);
        break;
      case 'smash': {
        // Turf breaking up, on the grass or on someone.
        const floor = e.y === 0;
        this.burst(x, floor ? FLOOR - 6 : y, 14, [0x7a5232, 0x4f9a4a, 0x9a6a42, 0x6db65a]);
        if (floor) this.puddles.push({ x, ms: 1600, effect: this.effect });
        break;
      }
      case 'revive':
        this.say('8 LIVES LEFT', Phaser.Math.Clamp(x, 100, VIEW_W - 100), FLOOR - 175, 1300);
        this.burst(x, y - 50, 22, [0xc6e645, 0xffffff]);
        this.shake(250, 8);
        break;
      case 'penned':
        this.say('PENNED IN!', Phaser.Math.Clamp(x, 90, VIEW_W - 90), y - 90, 800);
        this.burst(x, y, 14, [0xd9c49a, 0xffffff]);
        this.shake(150, 6);
        break;
      case 'clash':
        this.burst(x, y, 14, [0x9fe0ff, 0xffffff]);
        break;
      case 'grab':
        this.burst(x, y, 5, [0xff6b8b]);
        break;
      case 'throw':
        this.burst(x, FLOOR - 10, 20, [0xd9c49a, 0xffffff]);
        this.shake(220, 9);
        break;
      case 'ko':
        this.burst(x, y - 50, 30, [0xffd34d, 0xff5a5a, 0xffffff]);
        this.shake(350, 10);
        break;
    }
  }

  /** Effects for particular beats of a throw. */
  private throwEffects(): void {
    this.state.fighters.forEach((f, i) => {
      if (f.action !== 'throw') return;
      const style = throwStyle(f);
      const thud = (ahead: number) => {
        this.burst(f.x / U + f.facing * ahead, FLOOR - 6, 18, [0xd9c49a, 0xffffff]);
        this.shake(180, 8);
      };
      if (style === 'sit' && f.frame === SIT.plonk) thud(-50);
      if (style === 'slam' && f.frame === SLAM.impact) thud(88);
      if (style === 'bellyTrap') {
        const at = [BELLY_TRAP.rolled, BELLY_TRAP.snap].indexOf(f.frame);
        if (at >= 0) this.say(['belly rub?', 'NOPE!'][at], f.x / U + f.facing * 30, FLOOR - 150, at ? 450 : 150);
        if (f.frame > BELLY_TRAP.snap && f.frame < currentMove(f)!.grab!.hold && f.frame % 4 === 0)
          this.burst(f.x / U + f.facing * 62, FLOOR - 62, 4, [0xffffff, 0xffd34d]);
      }
      if (style === 'scratch' && f.frame >= SCRATCH.start && f.frame < SCRATCH.hop) {
        if (f.frame === SCRATCH.start) this.say('scritch scratch', f.x / U + f.facing * 45, FLOOR - 160, 330);
        if (f.frame % 4 === 0) this.burst(f.x / U + f.facing * 46, FLOOR - 70, 4, [0xffffff, 0xd9c49a]);
      }
      const bonk = [...SLAM.bonks, SLAM.impact].indexOf(f.frame);
      if (style === 'slam' && bonk >= 0) {
        const { x } = this.mouths[i];
        this.say(
          ['squeak!', 'squeak!', 'SQUEAK!', 'SQUEEEAK!!'][bonk],
          x + f.facing * (55 + (bonk % 2) * 25), FLOOR - 120 - bonk * 10,
          bonk === 3 ? 450 : 110,
        );
      }
    });
  }

  /** Puffing up that fast leaves some of it behind. */
  private shedFur(): void {
    for (const f of this.state.fighters)
      if (isPuffedUp(f) && f.frame === currentMove(f)!.startup)
        this.burst(f.x / U, FLOOR - 85, 7, [0xf6f2ec, 0xffffff]);
  }

  /** Digging kicks soil out behind the dog. */
  private sprayDirt(): void {
    for (const f of this.state.fighters) {
      const move = currentMove(f);
      const digging =
        f.action === 'throw' && throwStyle(f) === 'dig' && f.frame >= DIG_PULL_FRAME && f.frame <= move!.grab!.hold + 4;
      const burrowing = f.action === 'attack' && move?.burrow && f.frame < move.startup + 3;
      if (!digging && !burrowing) continue;
      for (let n = 0; n < 2; n++) {
        const maxLife = 300 + Math.random() * 250;
        this.particles.push({
          x: f.x / U + f.facing * (25 - Math.random() * 50),
          y: FLOOR - 4,
          vx: -f.facing * (140 + Math.random() * 260),
          vy: -120 - Math.random() * 220,
          life: maxLife,
          maxLife,
          size: 4 + Math.random() * 5,
          colour: [0x6b4526, 0x8a5c34, 0x4f9a50][Math.floor(Math.random() * 3)],
        });
      }
    }
  }

  private burst(x: number, y: number, count: number, colours: number[]): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 320;
      const maxLife = 180 + Math.random() * 260;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 60,
        life: maxLife,
        maxLife,
        size: 3 + Math.random() * 6,
        colour: colours[i % colours.length],
        effect: this.effect,
      });
    }
  }

  private drawFighters(time: number, dt: number): void {
    const { fighters, hitstop } = this.state;
    this.shadows.clear();
    for (const p of this.puddles) {
      p.ms -= dt;
      const left = Math.min(1, p.ms / 600);
      this.shadows.fillStyle(0x7a4f26, 0.75 * left).fillEllipse(p.x, FLOOR + 3, 46 + (1 - left) * 10, 9);
    }
    this.puddles = this.puddles.filter((p) => p.ms > 0);
    // A thrower goes first, because its victim is positioned from its mouth.
    const order = fighters[1].action === 'throw' ? [1, 0] : [0, 1];
    order.forEach((i) => {
      const f = fighters[i];
      const foe = fighters[1 - i];
      let x = f.x / U;
      let y = FLOOR - f.y / U;
      const offset = drawOffset(f);
      x += f.facing * offset.dx;
      y -= offset.height;
      let held: Placement | null = null;
      // Turned round: on the far side of a lap, or trotting away from a hard stare.
      if (offset.turned || (f.action === 'herded' && f.vx * f.facing < 0))
        held = { x, height: 0, rot: null, facing: f.facing === 1 ? -1 : 1 };
      if (currentMove(f)?.burrow && f.frame < DIG_TICKS)
        held = { x, height: 0, rot: null, squash: 1 - (f.frame / DIG_TICKS) * 0.85 }; // Down the hole
      if (f.action === 'grabbed' && foe.action === 'throw') {
        held = placeVictim(foe, f, this.dogs[1 - i].mouth);
        x = Phaser.Math.Clamp(held.x, 25, VIEW_W - 25);
        y = FLOOR - held.height;
      }
      const stunned = f.action === 'hitstun' || f.action === 'knockdown' || f.action === 'ko';
      if (hitstop > 0 && stunned && f.frame === 0) x += hitstop % 2 ? 3 : -3;
      const w = getDef(f.def).halfWidth * 2.3 * Math.max(0.5, 1 - (FLOOR - y) / 400);
      this.shadows.fillStyle(0x1f4a24, 0.35).fillEllipse(x, FLOOR + 2, w, 14);
      const flash = stunned && f.frame === 0 && hitstop > 0 && hitstop % 8 > 4;
      const move = currentMove(f);
      const holdingBall = this.hasBall(i) && f.frame >= pickupFrame(move!);
      this.dogs[i].draw(f, x, y, time, dt, flash, holdingBall, held);
      const { mouth } = this.dogs[i];
      this.mouths[i] = { x: x + (held?.facing ?? f.facing) * mouth.x, y: y - mouth.h * (held?.squash ?? 1) };
      // Whoever is attacking is drawn in front.
      this.dogLayers[i].setDepth(offset.behind ? 0.5 : f.action === 'attack' || f.action === 'throw' ? 2 : 1);
    });
  }

  /** Winding up a real throw. If a ball is already out it's a fake, with no ball to show. */
  private hasBall(i: number): boolean {
    const f = this.state.fighters[i];
    const move = currentMove(f);
    return (
      f.action === 'attack' && move?.projectile !== undefined && f.frame < move.startup &&
      !this.state.projectiles.some((p) => p.owner === i)
    );
  }

  private drawEffects(dt: number): void {
    const g = this.fx.clear();
    const s = dt / 1000;
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.vy += 700 * s;
      if (p.life > 0) g.fillStyle(p.colour).fillCircle(p.x, p.y, p.size * (p.life / p.maxLife));
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const p of this.state.projectiles) {
      const def = getDef(this.state.fighters[p.owner].def).moves[p.move];
      if (def.projectile!.breaks) {
        // Crumbs falling off behind it.
        const age = def.projectile!.life - p.life;
        for (let k = 1; k <= Math.min(3, age); k++)
          g.fillStyle(k === 2 ? 0x7a5232 : 0x5da54c).fillCircle((p.x - p.vx * k * 1.6) / U, FLOOR - (p.y - p.vy * k * 1.6 + k * k * 30) / U, 3.5 - k * 0.7);
        drawClods(g, p.x / U, FLOOR - p.y / U, age, Math.sign(p.vx));
      }
      else drawBall(g, p.x / U, FLOOR - p.y / U, p.x / 2600);
    }
    this.state.fighters.forEach((f, i) => {
      if (f.action === 'throw' && throwStyle(f) === 'tug' && this.state.fighters[1 - i].action === 'grabbed') {
        const [a, b] = [this.mouths[i], this.mouths[1 - i]];
        drawRope(g, a.x, a.y, b.x, b.y);
      }
      if (isUnderground(f)) drawMound(g, f.x / U, FLOOR, this.time.now);
      if (f.action === 'throw' && throwStyle(f) === 'slam') {
        const { x, y } = this.mouths[i];
        drawChicken(g, x, y, f.facing, f.frame);
      }
      const move = currentMove(f);
      if (f.action !== 'attack' || !move) return;
      if (move.projectile?.breaks && f.frame < move.startup) {
        // The scrapes before the real one: a spray of grass and earth that doesn't get far.
        for (const scrape of COVER.scrapes.slice(0, -1)) {
          const t = f.frame - scrape;
          if (t < 0 || t >= 10) continue;
          for (let n = 0; n < 5; n++) {
            const reach = 14 + t * (3 + n * 1.3);
            const rise = 18 + t * (4 - n * 0.4) - t * t * 0.55;
            if (rise < 0) continue;
            g.fillStyle(n === 2 ? 0x7a5232 : 0x5da54c).fillCircle(f.x / U + f.facing * (22 + reach), FLOOR - rise, 4.6 - n * 0.4);
          }
        }
      } else if (this.hasBall(i) && f.frame < pickupFrame(move)) drawBall(g, f.x / U + f.facing * BALL_X, FLOOR - 10, 0);
      if (f.def === 'bulldog' && f.move === 'downSpecial' && f.frame >= move.startup && f.frame < move.startup + move.active + 5) {
        // Sound waves from the bark.
        const t = f.frame - move.startup;
        const angle = f.facing === 1 ? -0.8 : Math.PI + 0.8;
        for (let ring = 0; ring < 3; ring++) {
          const r = 22 + ring * 20 + t * 2.5;
          g.lineStyle(6 - ring, 0xffffff, Math.max(0, 0.95 - t * 0.06));
          g.beginPath().arc(f.x / U + f.facing * 22, FLOOR - 100, r, angle - 0.65, angle + 0.65).strokePath();
        }
      }
      if (isPuffedUp(f) && f.frame >= move.startup) this.drawHiss(g, f, move);
      if (move.drive && f.frame >= move.startup - 4 && f.frame < move.startup + move.active + 4) this.drawGaze(g, f, move);
      if (move.armour && !f.armourUsed && f.frame < move.startup + move.active) {
        g.lineStyle(4, 0xff5a3d, 0.5 + 0.4 * Math.sin(f.frame * 0.8));
        g.strokeEllipse(f.x / U + f.facing * 12, FLOOR - 52, 150, 120);
      }
    });

    if (!this.showBoxes) return;
    const box = (b: WorldBox, colour: number) => {
      const args = [b.left / U, FLOOR - b.top / U, (b.right - b.left) / U, (b.top - b.bottom) / U] as const;
      g.fillStyle(colour, 0.25).fillRect(...args);
      g.lineStyle(2, colour).strokeRect(...args);
    };
    for (const f of this.state.fighters) {
      hurtboxes(f).forEach((b) => box(b, 0x3d8bff));
      const hit = activeHitbox(f);
      if (hit) box(hit, 0xff2d2d);
    }
    for (const p of this.state.projectiles) box(projectileBox(this.state, p), 0xff2d2d);
  }

  /** Jagged waves going both ways, because the hiss does too. */
  private drawHiss(g: Phaser.GameObjects.Graphics, f: FighterState, move: MoveDef): void {
    const t = f.frame - move.startup;
    const fade = Math.max(0, 1 - t / (move.active + 6));
    const x = f.x / U;
    for (const side of [1, -1]) {
      const r = 62 + t * 1.2;
      const points = Array.from({ length: 9 }, (_, i) => {
        const a = -0.95 + (i / 8) * 1.1;
        const jag = r + (i % 2 ? 4 : -3);
        return new Phaser.Math.Vector2(x + side * Math.cos(a) * jag, FLOOR - 88 + Math.sin(a) * jag);
      });
      g.lineStyle(3, 0xffffff, fade * 0.85).strokePoints(points);
    }
    // Said again every frame, so that it stops by itself if this turns out not to have happened.
    this.say('hisss!', x, FLOOR - 178, 60);
  }

  /** A hard stare, as long as it reaches. */
  private drawGaze(g: Phaser.GameObjects.Graphics, f: FighterState, move: MoveDef): void {
    const live = f.frame >= move.startup && f.frame < move.startup + move.active;
    const { x, y, w, h } = move.hitbox;
    const at = (ahead: number) => f.x / U + f.facing * ahead;
    const mid = FLOOR - y - h / 2;
    const start = 42;
    const end = live ? x + w : x + w * 0.4;
    g.fillStyle(0xffd21f, live ? 0.6 : 0.35);
    g.fillTriangle(at(start), mid, at(end), mid - h / 2, at(end), mid + h / 2);
    g.lineStyle(3.5, 0x8a4b00, live ? 0.85 : 0.4);
    for (let d = start + 26 + ((f.frame * 7) % 34); d < end - 4; d += 34) {
      const r = (h / 2) * ((d - start) / (x + w - start));
      g.lineBetween(at(d - r * 0.5), mid - r, at(d), mid).lineBetween(at(d), mid, at(d - r * 0.5), mid + r);
    }
  }

  private drawHud(dt: number): void {
    const { state } = this;
    const g = this.hud.clear();
    state.fighters.forEach((f, i) => {
      const share = f.health / getDef(f.def).health;
      // The pale trail catches up once the combo is over.
      if (f.comboTaken === 0 || f.action === 'ko') this.trail[i] -= Math.max(0, this.trail[i] - share) * Math.min(1, dt / 180);
      if (share > this.trail[i]) this.trail[i] = share;
      const left = i === 0 ? 30 : VIEW_W - 30 - BAR_W;
      const bar = (amount: number, colour: number) => {
        const w = BAR_W * amount;
        // Both bars drain towards the timer.
        g.fillStyle(colour).fillRect(i === 0 ? left + BAR_W - w : left, 26, w, 22);
      };
      g.fillStyle(0x1d2733).fillRect(left - 4, 22, BAR_W + 8, 30);
      bar(1, 0x5a2630);
      bar(this.trail[i], 0xffe9b0);
      bar(share, share > 0.5 ? 0x58c84d : share > 0.25 ? 0xf5b52e : 0xe8452f);
      if (getDef(f.def).spareLife && !f.spareLifeUsed) {
        // A heart for the life in hand.
        const x = i === 0 ? left + BAR_W - 62 : left + 62;
        for (const [colour, r] of [[0x1d2733, 8.5], [0xff6b8b, 5.5]]) {
          g.fillStyle(colour).fillCircle(x - 5, 64, r).fillCircle(x + 5, 64, r);
          g.fillTriangle(x - 5 - r * 0.95, 67, x + 5 + r * 0.95, 67, x, 68 + r * 1.35);
        }
      }
      for (let w = 0; w < WINS_NEEDED; w++) {
        const x = i === 0 ? left + BAR_W - 10 - w * 24 : left + 10 + w * 24;
        g.fillStyle(0x1d2733).fillCircle(x, 67, 10);
        g.fillStyle(w < state.wins[i] ? 0xffd34d : 0x52606e).fillCircle(x, 67, 7);
      }
      this.comboMs[i] -= dt;
      this.combos[i].setVisible(this.comboMs[i] > 0);
    });
    this.popupMs -= dt;
    this.popup.setVisible(this.popupMs > 0);
    this.timer.setText(String(Math.ceil(state.roundTicks / TICKS_PER_SECOND)));

    if (this.online?.showStats) {
      const { session } = this.online;
      const { lastRollback, worstRollback, rollbacks, stalls } = session.stats;
      this.stats.setText(
        ` frame ${session.frame}  replayed ${lastRollback} (most ${worstRollback})  rewinds ${rollbacks}  waits ${stalls}  lead ${session.lead.toFixed(1)} `,
      );
    }
    const [title, subtitle] = this.bannerText();
    this.banner.setText(title);
    this.subBanner.setText(subtitle);
  }

  private bannerText(): [string, string] {
    if (this.online && this.online.session.desyncedAt !== null) return ['', 'THE TWO GAMES NO LONGER MATCH'];
    if (this.waitingMs > WAIT_NOTICE_MS) return ['', 'WAITING FOR OPPONENT'];
    const { phase, phaseTicks, winner, fighters, round, wins } = this.state;
    const name = winner === null ? '' : getDef(fighters[winner].def).name;
    switch (phase) {
      case 'intro':
        return [`ROUND ${round}`, ''];
      case 'fight':
        return [phaseTicks < 40 ? 'FIGHT!' : '', ''];
      case 'roundEnd': {
        const ko = fighters.some((f) => f.health <= 0);
        if (phaseTicks < 70) return [winner === null && ko ? 'DOUBLE K.O.!' : ko ? 'K.O.!' : 'TIME UP!', ''];
        if (winner === null) return ['DRAW', ''];
        return [`${name} WINS`, fighters[winner].health === getDef(fighters[winner].def).health ? (getDef(fighters[winner].def).praise ?? 'PERFECT! WHO\'S A GOOD DOG?') : ''];
      }
      case 'matchEnd':
        return [winner === null ? 'DRAW' : 'BEST IN SHOW', `${winner === null ? '' : `${name} ${this.playerLabel(winner)}  `}${Math.max(...wins)} - ${Math.min(...wins)}${this.online ? '' : '     R  REMATCH     C  CHOOSE FIGHTERS'}`];
    }
  }
}
