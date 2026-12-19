/** A page for hearing every sound by itself, at /sounds.html while developing. It isn't in the built game. */
import { FIGHTERS } from '../fighters';
import { createOutput, sound } from './player';
import { EFFECT_NAMES, perform, type SoundName } from './sounds';
import type { MoveId } from '../sim/types';
import { Synth } from './synth';

const ids = Object.keys(FIGHTERS);
const groups: [string, SoundName[]][] = [
  ['Barks', ids.map((id): SoundName => `bark:${id}`)],
  ['Knocked down', ids.map((id): SoundName => `yelp:${id}`)],
  ['Missed swings', ids.flatMap((id) => (['heavy', 'crouchHeavy', 'airHeavy'] as const).map((move): SoundName => `whoosh:${id}.${move}`))],
  ['Everything else', EFFECT_NAMES],
];

for (const [title, names] of groups) {
  const heading = document.createElement('h2');
  heading.textContent = title;
  document.body.append(heading);
  for (const name of names) {
    const button = document.createElement('button');
    const [fighter, move] = name.replace(/^\w+:/, '').split('.');
    button.textContent = move ? FIGHTERS[fighter].moves[move as MoveId].name : fighter;
    button.onclick = () => {
      sound.stopAll();
      sound.play(name);
    };
    document.body.append(button);
  }
}

/** Plays a sound into memory, for scripts/sounds.mjs to measure. */
async function record(name: SoundName): Promise<number[]> {
  const ctx = new OfflineAudioContext(1, 48000 * 2, 48000);
  perform(name, new Synth(ctx, createOutput(ctx), 0));
  return [...(await ctx.startRendering()).getChannelData(0)];
}
Object.assign(window, { soundNames: groups.flatMap(([, names]) => names), record });
