import { STEADY, perform, type SoundName } from './sounds';
import { Synth, type Variation } from './synth';

const VOLUME = 0.5;
/** Sounds sit this far towards their side of the stage, so that fights near an edge aren't in one ear. */
const PAN_WIDTH = 0.55;
/** How far each playing strays from the last, as a share, so that repeated sounds aren't mechanical. */
const STRAY: Variation = { pitch: 0.05, length: 0.12, gain: 0.15, brightness: 0.18 };
const FADE = 0.02;
const REMEMBER = 'dog-fight-muted';

interface Playing {
  synth: Synth;
  out: GainNode;
  /** The effect it belongs to, if that might be taken back. */
  effect?: number;
}

export interface PlayOptions {
  /** From -1 (left) to 1 (right). */
  pan?: number;
  effect?: number;
}

function variation(): Variation {
  const stray = (by: number) => 1 + (Math.random() * 2 - 1) * by;
  return { pitch: stray(STRAY.pitch), length: stray(STRAY.length), gain: stray(STRAY.gain), brightness: stray(STRAY.brightness) };
}

/** The volume and limiter that everything goes through. */
export function createOutput(ctx: BaseAudioContext): GainNode {
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -12, knee: 6, ratio: 12, attack: 0.002, release: 0.12 });
  const master = new GainNode(ctx, { gain: VOLUME });
  master.connect(limiter).connect(ctx.destination);
  return master;
}

class SoundPlayer {
  muted = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private playing: Playing[] = [];

  constructor() {
    try {
      this.muted = localStorage.getItem(REMEMBER) === '1';
    } catch {
      // Storage can be switched off, in which case it just won't be remembered.
    }
    // Browsers won't make a sound until a key or button is pressed.
    for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => this.wake(), { capture: true });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) this.toggleMute();
    });
  }

  play(name: SoundName, { pan = 0, effect }: PlayOptions = {}): void {
    // Anything queued on a sleeping context would all go off at once when it woke.
    if (this.muted || this.ctx?.state !== 'running') return;
    const { ctx } = this;
    this.playing = this.playing.filter((p) => {
      if (p.synth.end + FADE > ctx.currentTime) return true;
      p.out.disconnect();
      return false;
    });
    const out = new GainNode(ctx);
    out.connect(new StereoPannerNode(ctx, { pan: pan * PAN_WIDTH })).connect(this.master);
    const synth = new Synth(ctx, out, ctx.currentTime, STEADY.includes(name) ? undefined : variation());
    perform(name, synth);
    this.playing.push({ synth, out, effect });
  }

  /** Takes back the sounds of something that turned out not to have happened. */
  cancel(effect: number): void {
    this.stop((p) => p.effect === effect);
  }

  stopAll(): void {
    this.stop(() => true);
  }

  private stop(which: (p: Playing) => boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const { synth, out } of this.playing.filter(which)) {
      out.gain.setTargetAtTime(0, now, FADE / 4); // Stopping dead would click.
      synth.stop(now + FADE);
      synth.end = now;
    }
  }

  private toggleMute(): void {
    this.muted = !this.muted;
    if (this.muted) this.stopAll();
    try {
      localStorage.setItem(REMEMBER, this.muted ? '1' : '0');
    } catch {
      // As above.
    }
  }

  private wake(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.master = createOutput(this.ctx);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }
}

export const sound = new SoundPlayer();
