/**
 * Builds sounds out of oscillators and noise, so there are no audio files.
 * Pitches given as a list are glided through in equal steps over the length of the sound.
 */
export interface Tone {
  wave?: OscillatorType;
  hz: number[];
  /** Seconds. */
  length: number;
  gain: number;
  /** Seconds after the start of the sound. */
  at?: number;
  attack?: number;
  /** Shapes the tone like a mouth would: each entry is a resonance, gliding like `hz`. */
  mouth?: number[][];
  /** How sharply the mouth resonates. */
  q?: number;
  lowpass?: number;
  /** A wobble in pitch: how many times a second, and how far as a share of the pitch. */
  wobble?: [rate: number, depth: number];
}

export interface Noise {
  filter?: BiquadFilterType;
  hz: number[];
  q?: number;
  length: number;
  gain: number;
  at?: number;
  attack?: number;
}

const SILENCE = 0.0001;
/** Filtering takes most of the energy out of noise, so this puts some back to match the tones. */
const NOISE_BOOST = 3;
const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

/** How one playing differs from the next. Each multiplies what the sound asks for. */
export interface Variation {
  pitch: number;
  length: number;
  gain: number;
  /** The pitch of noise, on top of the above. */
  brightness: number;
}

const AS_WRITTEN: Variation = { pitch: 1, length: 1, gain: 1, brightness: 1 };

/** One playing of one sound. */
export class Synth {
  /** When the last part of it finishes. */
  end: number;
  private sources: AudioScheduledSourceNode[] = [];

  constructor(
    private ctx: BaseAudioContext,
    private out: AudioNode,
    private start: number,
    private vary = AS_WRITTEN,
  ) {
    this.end = start;
  }

  tone({ wave = 'sine', hz, length, gain, at = 0, attack = 0.004, mouth, q = 5, lowpass, wobble }: Tone): void {
    length *= this.vary.length;
    const t = this.start + at * this.vary.length;
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    this.glide(osc.frequency, hz, t, length);
    if (wobble) {
      const lfo = this.ctx.createOscillator();
      const depth = this.ctx.createGain();
      lfo.frequency.value = wobble[0];
      depth.gain.value = hz[0] * this.vary.pitch * wobble[1];
      lfo.connect(depth).connect(osc.frequency);
      this.run(lfo, t, length);
    }
    const amp = this.envelope(t, length, gain, attack);
    if (mouth) {
      for (const formant of mouth) {
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = q;
        this.glide(f.frequency, formant, t, length);
        osc.connect(f).connect(amp);
      }
    } else if (lowpass) {
      const f = this.ctx.createBiquadFilter();
      f.frequency.value = lowpass;
      osc.connect(f).connect(amp);
    } else osc.connect(amp);
    this.run(osc, t, length);
  }

  noise({ filter = 'bandpass', hz, q = 1, length, gain, at = 0, attack = 0.002 }: Noise): void {
    length *= this.vary.length;
    const t = this.start + at * this.vary.length;
    const source = this.ctx.createBufferSource();
    source.buffer = noiseBuffer(this.ctx);
    source.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    this.glide(f.frequency, hz.map((p) => p * this.vary.brightness), t, length);
    source.connect(f).connect(this.envelope(t, length, gain * NOISE_BOOST, attack));
    this.run(source, t, length, Math.random());
  }

  /** Cuts it off, whatever it has left to play. */
  stop(when: number): void {
    for (const s of this.sources) s.stop(when);
  }

  private glide(param: AudioParam, points: number[], t: number, length: number): void {
    param.setValueAtTime(points[0] * this.vary.pitch, t);
    points.slice(1).forEach((p, i) =>
      param.exponentialRampToValueAtTime(p * this.vary.pitch, t + (length * (i + 1)) / (points.length - 1)));
  }

  private envelope(t: number, length: number, gain: number, attack: number): GainNode {
    gain *= this.vary.gain;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(SILENCE, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + Math.min(attack, length * 0.5));
    // Most of the way down by the end and then quickly out, so that its length is how long it's heard for.
    amp.gain.exponentialRampToValueAtTime(gain * 0.06, t + length * 0.85);
    amp.gain.exponentialRampToValueAtTime(SILENCE, t + length);
    amp.connect(this.out);
    return amp;
  }

  private run(source: AudioScheduledSourceNode, t: number, length: number, offset?: number): void {
    if (offset === undefined) source.start(t);
    else (source as AudioBufferSourceNode).start(t, offset);
    source.stop(t + length);
    this.sources.push(source);
    this.end = Math.max(this.end, t + length);
  }
}
