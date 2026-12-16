import * as Phaser from 'phaser';
import { getDef } from '../fighters';
import { Controls } from '../input/controls';
import { DogRenderer } from '../render/drawDog';
import { THROW_HOLD, activeHitbox, hurtboxes, type WorldBox } from '../sim/combat';
import { WINS_NEEDED, createMatch, step } from '../sim/step';
import { TICKS_PER_SECOND, U, type GameEvent, type GameState } from '../sim/types';

export const VIEW_W = 960;
export const VIEW_H = 540;
const FLOOR = 455;
const TICK_MS = 1000 / TICKS_PER_SECOND;
const BAR_W = 370;
const FONT = 'Impact, "Arial Black", sans-serif';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  colour: number;
}

export class FightScene extends Phaser.Scene {
  /** The simulation state being shown. Everything else here is presentation only. */
  state!: GameState;
  private vsCpu = true;
  private showBoxes = false;
  private accumulator = 0;
  private controls!: Controls;
  private dogs!: [DogRenderer, DogRenderer];
  private dogLayers!: [Phaser.GameObjects.Graphics, Phaser.GameObjects.Graphics];
  private shadows!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private names!: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private timer!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private subBanner!: Phaser.GameObjects.Text;
  private combos!: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private comboMs: [number, number] = [0, 0];
  private trail: [number, number] = [1, 1];
  private particles: Particle[] = [];

  constructor() {
    super('fight');
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(VIEW_W / 2, VIEW_H / 2);
    this.drawBackground();
    this.shadows = this.add.graphics();
    this.dogLayers = [this.add.graphics(), this.add.graphics()];
    this.dogs = [new DogRenderer(this.dogLayers[0]), new DogRenderer(this.dogLayers[1])];
    this.fx = this.add.graphics().setDepth(5);
    this.hud = this.add.graphics().setDepth(10);

    this.names = [this.label(30, 52, 20), this.label(VIEW_W - 30, 52, 20).setOrigin(1, 0)];
    this.timer = this.label(VIEW_W / 2, 40, 40).setOrigin(0.5);
    this.banner = this.label(VIEW_W / 2, 190, 84).setOrigin(0.5);
    this.subBanner = this.label(VIEW_W / 2, 255, 26).setOrigin(0.5);
    this.combos = [
      this.label(40, 125, 34, '#ffd34d'),
      this.label(VIEW_W - 40, 125, 34, '#ffd34d').setOrigin(1, 0),
    ];
    this.add
      .text(
        VIEW_W / 2, VIEW_H - 16,
        'P1  WASD + F G H      P2  Arrows + J K L      hold away = block      double-tap = dash      1 CPU   2 Two players   R Rematch   ` Boxes',
        { fontFamily: 'system-ui, sans-serif', fontSize: 12, color: '#ffffff', resolution: 2 },
      )
      .setOrigin(0.5)
      .setDepth(10);

    this.controls = new Controls((code) => this.onCommand(code));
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
    if (code === 'Digit1' || code === 'Digit2') {
      this.vsCpu = code === 'Digit1';
      this.newMatch();
    } else if (code === 'KeyR') {
      this.newMatch();
    } else if (code === 'Backquote' || code === 'IntlBackslash') {
      this.showBoxes = !this.showBoxes;
    }
  }

  private newMatch(): void {
    this.state = createMatch({
      fighters: ['cockapoo', 'bulldog'],
      cpu: [false, this.vsCpu],
      seed: Date.now() >>> 0,
    });
    this.accumulator = 0;
    this.particles = [];
    this.comboMs = [0, 0];
    this.trail = [1, 1];
    this.names.forEach((t, i) => {
      const who = i === 1 && this.vsCpu ? 'CPU' : `P${i + 1}`;
      t.setText(`${getDef(this.state.fighters[i].def).name}  ${who}`);
    });
  }

  override update(time: number, delta: number): void {
    const dt = Math.min(delta, 100); // Don't fast-forward after the tab has been hidden.
    this.accumulator += dt;
    while (this.accumulator >= TICK_MS) {
      this.accumulator -= TICK_MS;
      this.state = step(this.state, this.controls.read());
      this.state.events.forEach((e) => this.onEvent(e));
    }
    this.drawFighters(time, dt);
    this.drawEffects(dt);
    this.drawHud(dt);
  }

  private onEvent(e: GameEvent): void {
    const x = e.x / U;
    const y = FLOOR - e.y / U;
    const shake = (ms: number, px: number) => this.cameras.main.shake(ms, px / VIEW_W, true);
    switch (e.type) {
      case 'hit': {
        this.burst(x, y, 6 + e.strength, [0xffd34d, 0xffffff, 0xff8a3d]);
        if (e.strength >= 9) shake(120, e.strength * 0.45);
        const hits = this.state.fighters[e.target].comboTaken;
        if (hits >= 2) {
          const side = e.target === 0 ? 1 : 0;
          this.combos[side].setText(`${hits} HITS!`);
          this.comboMs[side] = 1100;
        }
        break;
      }
      case 'block':
        this.burst(x, y, 6, [0x9fe0ff, 0xffffff]);
        break;
      case 'tech':
        this.burst(x, y, 14, [0x9fe0ff, 0xffffff]);
        break;
      case 'grab':
        this.burst(x, y, 5, [0xff6b8b]);
        break;
      case 'throw':
        this.burst(x, FLOOR - 10, 20, [0xd9c49a, 0xffffff]);
        shake(220, 9);
        break;
      case 'ko':
        this.burst(x, y - 50, 30, [0xffd34d, 0xff5a5a, 0xffffff]);
        shake(350, 10);
        break;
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
      });
    }
  }

  private drawFighters(time: number, dt: number): void {
    const { fighters, hitstop } = this.state;
    this.shadows.clear();
    fighters.forEach((f, i) => {
      const foe = fighters[1 - i];
      let x = f.x / U;
      let y = FLOOR - f.y / U;
      if (f.action === 'grabbed' && foe.action === 'throw') {
        // Hoisted overhead, then swung down to where the throw lands.
        const t = Math.min(1, foe.frame / THROW_HOLD);
        const lift = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.75) * 110;
        x = Phaser.Math.Linear(foe.x / U + foe.facing * 10, x, Math.abs(t - 0.4));
        y = FLOOR - lift;
      }
      const stunned = f.action === 'hitstun' || f.action === 'knockdown' || f.action === 'ko';
      if (hitstop > 0 && stunned && f.frame === 0) x += hitstop % 2 ? 3 : -3;
      const w = getDef(f.def).halfWidth * 2.3 * Math.max(0.5, 1 - (FLOOR - y) / 400);
      this.shadows.fillStyle(0x1f4a24, 0.35).fillEllipse(x, FLOOR + 2, w, 14);
      const flash = stunned && f.frame === 0 && hitstop > 0 && hitstop % 8 > 4;
      this.dogs[i].draw(f, x, y, time, dt, flash);
      // Whoever is attacking is drawn in front.
      this.dogLayers[i].setDepth(f.action === 'attack' || f.action === 'throw' ? 2 : 1);
    });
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
      for (let w = 0; w < WINS_NEEDED; w++) {
        const x = i === 0 ? left + BAR_W - 10 - w * 24 : left + 10 + w * 24;
        g.fillStyle(0x1d2733).fillCircle(x, 67, 10);
        g.fillStyle(w < state.wins[i] ? 0xffd34d : 0x52606e).fillCircle(x, 67, 7);
      }
      this.comboMs[i] -= dt;
      this.combos[i].setVisible(this.comboMs[i] > 0);
    });
    this.timer.setText(String(Math.ceil(state.roundTicks / TICKS_PER_SECOND)));

    const [title, subtitle] = this.bannerText();
    this.banner.setText(title);
    this.subBanner.setText(subtitle);
  }

  private bannerText(): [string, string] {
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
        return [`${name} WINS`, fighters[winner].health === getDef(fighters[winner].def).health ? 'PERFECT! WHO\'S A GOOD DOG?' : ''];
      }
      case 'matchEnd':
        return [winner === null ? 'DRAW' : 'BEST IN SHOW', `${name ? `${name}  ` : ''}${wins[0]} - ${wins[1]}     PRESS R FOR A REMATCH`];
    }
  }

  private drawBackground(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x6fc3ea, 0x6fc3ea, 0xd8f1f7, 0xd8f1f7).fillRect(-20, -20, VIEW_W + 40, 380);
    g.fillStyle(0xfff3c4).fillCircle(760, 130, 36);
    g.fillStyle(0xffffff);
    for (const [x, y] of [[170, 140], [520, 110], [880, 175]])
      g.fillEllipse(x, y, 90, 26).fillEllipse(x - 18, y - 12, 44, 30).fillEllipse(x + 16, y - 15, 50, 36);
    g.fillStyle(0x9ccf8b).fillEllipse(220, 400, 700, 220).fillEllipse(760, 410, 760, 190);
    for (const [x, s] of [[90, 1], [330, 0.75], [640, 0.8], [870, 1.1]]) {
      g.fillStyle(0x7a5536).fillRect(x - 7 * s, 400 - 100 * s, 14 * s, 100 * s);
      g.fillStyle(0x4f9a50).fillCircle(x, 400 - 130 * s, 42 * s).fillCircle(x - 28 * s, 400 - 105 * s, 30 * s).fillCircle(x + 28 * s, 400 - 105 * s, 32 * s);
    }
    g.fillStyle(0xf4ead6);
    for (let x = -10; x < VIEW_W + 20; x += 34) g.fillRect(x, 352, 20, 62).fillTriangle(x, 352, x + 20, 352, x + 10, 340);
    g.fillStyle(0xe2d4b8).fillRect(-20, 368, VIEW_W + 40, 8).fillRect(-20, 396, VIEW_W + 40, 8);
    g.fillStyle(0x6db65a).fillRect(-20, 412, VIEW_W + 40, 160);
    g.fillStyle(0x5da54c).fillRect(-20, 470, VIEW_W + 40, 110);
    g.fillStyle(0x4b8c3e).fillRect(-20, 508, VIEW_W + 40, 60);
  }
}
