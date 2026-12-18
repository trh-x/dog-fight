import type { GameEvent, GameState } from '../sim/types';

export interface Effect {
  /** Identifies the effect if it has to be taken back. */
  id: number;
  event: GameEvent;
  /** The state just after it happened. */
  state: GameState;
}

interface Entry extends Effect {
  frame: number;
  shown: boolean;
}

/** An event that moves by no more than this many frames in a replay is the same one. */
const SAME_WITHIN = 4;
/** Too big to show and then take back, so these wait until they're certain. */
const WAITS: GameEvent['type'][] = ['ko', 'revive'];

const sameKind = (a: GameEvent, b: GameEvent) =>
  a.type === b.type &&
  ('target' in a ? a.target : null) === ('target' in b ? b.target : null) &&
  ('who' in a ? a.who : null) === ('who' in b ? b.who : null) &&
  ('move' in a ? a.move : null) === ('move' in b ? b.move : null);

/**
 * Turns the events of a simulation that keeps rewinding into effects that each play once.
 * A replayed hit stays quiet, and one that turns out not to have happened is taken back.
 */
export class EffectLog {
  private entries: Entry[] = [];
  private nextId = 1;

  /**
   * `after` holds the state following each frame from `from` up to the present, replacing what was
   * recorded for them before. Frames up to `confirmed` can't change again.
   */
  update(from: number, after: GameState[], confirmed: number): { play: Effect[]; cancel: number[] } {
    const replaced = this.entries.filter((e) => e.frame >= from);
    this.entries = this.entries.filter((e) => e.frame < from);

    after.forEach((state, i) => {
      const frame = from + i;
      for (const event of state.events) {
        let match = -1;
        replaced.forEach((old, n) => {
          const gap = Math.abs(old.frame - frame);
          if (sameKind(old.event, event) && gap <= SAME_WITHIN && (match < 0 || gap < Math.abs(replaced[match].frame - frame)))
            match = n;
        });
        const old = match < 0 ? null : replaced.splice(match, 1)[0];
        this.entries.push({ id: old?.id ?? this.nextId++, event, state, frame, shown: old?.shown ?? false });
      }
    });

    const play: Effect[] = [];
    for (const e of this.entries) {
      if (e.shown || (WAITS.includes(e.event.type) && e.frame > confirmed)) continue;
      e.shown = true;
      play.push({ id: e.id, event: e.event, state: e.state });
    }
    this.entries = this.entries.filter((e) => e.frame > confirmed);
    return { play, cancel: replaced.filter((e) => e.shown).map((e) => e.id) };
  }
}
