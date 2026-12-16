import { Btn, type Input } from '../sim/types';

const KEYS: Record<string, [player: 0 | 1, button: number]> = {
  KeyA: [0, Btn.Left],
  KeyD: [0, Btn.Right],
  KeyW: [0, Btn.Up],
  KeyS: [0, Btn.Down],
  KeyF: [0, Btn.Light],
  KeyG: [0, Btn.Heavy],
  KeyH: [0, Btn.Special],
  KeyT: [0, Btn.Light | Btn.Heavy], // One-key throw
  ArrowLeft: [1, Btn.Left],
  ArrowRight: [1, Btn.Right],
  ArrowUp: [1, Btn.Up],
  ArrowDown: [1, Btn.Down],
  KeyJ: [1, Btn.Light],
  KeyK: [1, Btn.Heavy],
  KeyL: [1, Btn.Special],
  KeyI: [1, Btn.Light | Btn.Heavy],
};

/** Standard gamepad layout: A jumps, X/Y/B attack, RB throws. */
const PAD: Record<number, number> = {
  0: Btn.Up,
  1: Btn.Special,
  2: Btn.Light,
  3: Btn.Heavy,
  5: Btn.Light | Btn.Heavy,
  12: Btn.Up,
  13: Btn.Down,
  14: Btn.Left,
  15: Btn.Right,
};

function readPad(index: number): Input {
  const pad = navigator.getGamepads?.().filter((p) => p !== null)[index];
  if (!pad) return 0;
  let bits = 0;
  for (const [i, bit] of Object.entries(PAD)) if (pad.buttons[Number(i)]?.pressed) bits |= bit;
  const [x = 0, y = 0] = pad.axes;
  if (x < -0.5) bits |= Btn.Left;
  if (x > 0.5) bits |= Btn.Right;
  if (y < -0.6) bits |= Btn.Up;
  if (y > 0.6) bits |= Btn.Down;
  return bits;
}

class Controls {
  private held: [Input, Input] = [0, 0];
  /** Presses since the last read, so a tap shorter than a tick is never lost. */
  private tapped: [Input, Input] = [0, 0];
  /** Releases since the last read. */
  private released: [Input, Input] = [0, 0];
  private last: [Input, Input] = [0, 0];

  constructor(onCommand: (code: string) => void) {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = KEYS[e.code];
      if (key) {
        e.preventDefault();
        if (e.repeat) return;
        this.held[key[0]] |= key[1];
        this.tapped[key[0]] |= key[1];
      } else if (!e.repeat) {
        onCommand(e.code);
      }
    });
    window.addEventListener('keyup', (e) => {
      const key = KEYS[e.code];
      if (!key) return;
      this.held[key[0]] &= ~key[1];
      this.released[key[0]] |= key[1];
    });
    window.addEventListener('blur', () => {
      this.held = [0, 0];
    });
  }

  /** Call once per simulation tick. */
  read(): [Input, Input] {
    const out: [Input, Input] = [0, 0];
    for (const i of [0, 1] as const) {
      // Let go and pressed again since the last tick: show a one-tick gap first,
      // otherwise a fast double tap would look like one long press.
      const gap = this.last[i] & this.released[i] & this.tapped[i];
      out[i] = ((this.held[i] | this.tapped[i]) & ~gap) | readPad(i);
      this.tapped[i] = gap;
      this.released[i] = 0;
      this.last[i] = out[i];
    }
    return out;
  }
}

/** One shared set of listeners, pointed at whichever scene is showing. */
let onCommand: (code: string) => void = () => {};
export const controls = new Controls((code) => onCommand(code));
export function setCommandHandler(handler: (code: string) => void): void {
  onCommand = handler;
}
