import * as Phaser from 'phaser';
import { FIGHTERS } from '../fighters';
import { controls, setCommandHandler } from '../input/controls';
import { DogRenderer } from '../render/drawDog';
import { drawPark } from '../render/park';
import { createMatch } from '../sim/step';
import { Btn, DIFFICULTIES, type Difficulty, type FighterState, type Input } from '../sim/types';

export interface MatchChoice {
  picks: [string, string];
  vsCpu: boolean;
  difficulty: Difficulty;
}

const VIEW_W = 960;
const VIEW_H = 540;
const MAX_CARD_W = 230;
const CARD_H = 290;
const CARD_Y = 125;
const COLOURS = [0xffd34d, 0x6fd0ff];
const IDS = Object.keys(FIGHTERS);
const GAP = 24;
/** Cards shrink to fit as the roster grows. */
const CARD_W = Math.min(MAX_CARD_W, (VIEW_W - 50 - (IDS.length - 1) * GAP) / IDS.length);
const SHRINK = CARD_W / MAX_CARD_W;
const FONT = 'Impact, "Arial Black", sans-serif';

/** Pick a dog each, or both of them when playing the CPU. */
export class SelectScene extends Phaser.Scene {
  private vsCpu = true;
  private difficulty: Difficulty = 'normal';
  private cursor: [number, number] = [0, 1];
  private locked: [boolean, boolean] = [false, false];
  private previous: [Input, Input] = [0, 0];
  private startIn = 0;
  private cards: { dog: DogRenderer; state: FighterState; x: number }[] = [];
  private frames!: Phaser.GameObjects.Graphics;
  private tags!: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private title!: Phaser.GameObjects.Text;
  private level!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;

  constructor() {
    super('select');
  }

  init({ picks, vsCpu, difficulty }: Partial<MatchChoice>): void {
    if (difficulty) this.difficulty = difficulty;
    if (picks) this.cursor = [IDS.indexOf(picks[0]), IDS.indexOf(picks[1])];
    if (vsCpu !== undefined) this.vsCpu = vsCpu;
    this.locked = [false, false];
    this.startIn = 0;
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(VIEW_W / 2, VIEW_H / 2);
    drawPark(this.add.graphics());
    this.add.graphics().fillStyle(0x16202b, 0.45).fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
    this.frames = this.add.graphics();

    const left = (VIEW_W - IDS.length * CARD_W - (IDS.length - 1) * GAP) / 2;
    this.cards = IDS.map((id, i) => {
      const x = left + CARD_W / 2 + i * (CARD_W + GAP);
      const layer = this.add.graphics();
      this.add.container(x, CARD_Y + 205, layer).setScale(1.25 * SHRINK);
      this.text(x, CARD_Y + 232, FIGHTERS[id].name, 28).setScale(SHRINK);
      this.text(x, CARD_Y + 264, FIGHTERS[id].blurb, 15, '#cfe0ee', 'system-ui, sans-serif').setScale(SHRINK);
      return { dog: new DogRenderer(layer), state: createMatch({ fighters: [id, id] }).fighters[0], x };
    });

    this.title = this.text(VIEW_W / 2, 55, '', 46);
    this.tags = [this.text(0, 0, '', 24, '#ffd34d'), this.text(0, 0, '', 24, '#6fd0ff')];
    this.level = this.text(VIEW_W / 2, 455, '', 26);
    this.help = this.text(VIEW_W / 2, 500, '', 14, '#ffffff', 'system-ui, sans-serif');
    this.previous = controls.read(); // Whatever is still held shouldn't pick a dog.
    setCommandHandler((code) => this.onCommand(code));
  }

  private text(x: number, y: number, str: string, size: number, color = '#ffffff', fontFamily = FONT) {
    return this.add
      .text(x, y, str, {
        fontFamily, fontSize: size, color, stroke: '#1d2733', strokeThickness: size > 20 ? 5 : 0,
        padding: { x: 6, y: 4 }, resolution: 2,
      })
      .setOrigin(0.5);
  }

  private onCommand(code: string): void {
    if (code === 'Digit1' || code === 'Digit2') {
      this.vsCpu = code === 'Digit1';
      this.locked = [false, false];
      this.startIn = 0;
    } else if (code === 'Enter' || code === 'Space') {
      this.choose(this.vsCpu && this.locked[0] ? 1 : 0);
    } else if (code === 'Escape' || code === 'Backspace') {
      this.locked = this.vsCpu && this.locked[1] ? [true, false] : [false, false];
      this.startIn = 0;
    }
  }

  private choose(slot: 0 | 1): void {
    if (this.locked[slot]) return;
    this.locked[slot] = true;
    if (this.locked[0] && this.locked[1]) this.startIn = 650;
  }

  private handleInput(): void {
    const now = controls.read();
    if (this.vsCpu && this.startIn <= 0) {
      const pressed = now[0] & ~this.previous[0];
      const change = (pressed & Btn.Up ? 1 : 0) - (pressed & Btn.Down ? 1 : 0);
      const index = DIFFICULTIES.indexOf(this.difficulty) + change;
      this.difficulty = DIFFICULTIES[Phaser.Math.Clamp(index, 0, DIFFICULTIES.length - 1)];
    }
    for (const player of [0, 1] as const) {
      const pressed = now[player] & ~this.previous[player];
      // Against the CPU, P1 chooses their own dog and then the opponent.
      const slot = this.vsCpu ? (this.locked[0] ? 1 : 0) : player;
      if ((this.vsCpu && player === 1) || this.locked[slot]) continue;
      const move = (pressed & Btn.Right ? 1 : 0) - (pressed & Btn.Left ? 1 : 0);
      this.cursor[slot] = (this.cursor[slot] + move + IDS.length) % IDS.length;
      if (pressed & (Btn.Light | Btn.Heavy | Btn.Special | Btn.Throw)) this.choose(slot);
    }
    this.previous = now;
  }

  override update(time: number, delta: number): void {
    this.handleInput();
    const shown = ([0, 1] as const).filter((slot) => !this.vsCpu || slot === 0 || this.locked[0]);

    const g = this.frames.clear();
    this.cards.forEach(({ dog, state, x }, i) => {
      g.fillStyle(0x1d2b3a, 0.92).fillRoundedRect(x - CARD_W / 2, CARD_Y, CARD_W, CARD_H, 16);
      g.fillStyle(0x6db65a).fillEllipse(x, CARD_Y + 207, 150 * SHRINK, 26);
      const action = shown.some((slot) => this.locked[slot] && this.cursor[slot] === i) ? 'win' : 'idle';
      state.frame = state.action === action ? state.frame + delta / 16.7 : 0;
      state.action = action;
      dog.draw(state, 0, 0, time, delta, false, false);
    });

    this.tags.forEach((tag) => tag.setVisible(false));
    for (const slot of shown) {
      const { x } = this.cards[this.cursor[slot]];
      const inset = slot * 7; // So both frames show when they share a card.
      g.lineStyle(this.locked[slot] ? 7 : 4, COLOURS[slot], this.locked[slot] ? 1 : 0.65 + Math.sin(time / 150) * 0.35);
      g.strokeRoundedRect(x - CARD_W / 2 - 5 + inset, CARD_Y - 5 + inset, CARD_W + 10 - inset * 2, CARD_H + 10 - inset * 2, 18);
      this.tags[slot]
        .setText(slot === 0 ? 'P1' : this.vsCpu ? 'CPU' : 'P2')
        .setPosition(x + (slot === 0 ? -80 : 80) * SHRINK, CARD_Y + 26)
        .setVisible(true);
    }

    this.title.setText(
      this.startIn > 0 ? 'HERE WE GO!' : this.vsCpu && this.locked[0] ? 'CHOOSE YOUR OPPONENT' : this.vsCpu ? 'CHOOSE YOUR FIGHTER' : 'CHOOSE YOUR FIGHTERS',
    );
    this.level
      .setVisible(this.vsCpu)
      .setText(`CPU: ${this.difficulty.toUpperCase()}`)
      .setColor({ easy: '#8fe08a', normal: '#ffd34d', hard: '#ff7a5c' }[this.difficulty]);
    this.help.setText(
      this.vsCpu
        ? 'A / D  Move      F  Choose      W / S  Difficulty      Esc  Back            1  vs CPU  (selected)      2  Two players'
        : 'P1: A / D, F to choose      P2: Arrows, J to choose      Esc  Back            1  vs CPU      2  Two players  (selected)',
    );

    if (this.startIn > 0 && (this.startIn -= delta) <= 0) {
      const choice: MatchChoice = { picks: [IDS[this.cursor[0]], IDS[this.cursor[1]]], vsCpu: this.vsCpu, difficulty: this.difficulty };
      this.scene.start('fight', choice);
    }
  }
}
