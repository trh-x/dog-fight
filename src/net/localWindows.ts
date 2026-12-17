import { FIGHTERS } from '../fighters';
import type { Online } from '../scenes/FightScene';
import { cpuInput } from '../sim/cpu';
import { createMatch } from '../sim/step';
import type { GameState, Input } from '../sim/types';
import { RollbackSession } from './rollback';
import { withConditions, type Transport } from './transport';

/**
 * Two browser windows playing each other on one computer, with pretend lag. For development only.
 * Open /?net=1 in one and /?net=2 in the other. Options, which should match in both:
 *   p1, p2   fighter ids
 *   lag      one-way delay in ms (75), and jitter (15)
 *   loss     percentage of messages lost (5)
 *   bot      add to one window to have it play itself, since only one window can have the keyboard
 */
export function playAcrossWindows(params: URLSearchParams, start: (online: Online) => void): void {
  const slot = params.get('net') === '2' ? 1 : 0;
  const number = (name: string, fallback: number) => {
    const value = Number(params.get(name) ?? NaN);
    return Number.isFinite(value) ? value : fallback;
  };
  const fighter = (name: string, fallback: string) => {
    const id = params.get(name) ?? fallback;
    return id in FIGHTERS ? id : fallback;
  };
  const picks: [string, string] = [fighter('p1', 'cockapoo'), fighter('p2', 'collie')];
  const link = { delay: number('lag', 75), jitter: number('jitter', 15), loss: number('loss', 5) / 100 };

  // Every page load gets its own id, so that reloading one window restarts both
  // and nothing left over from the old match gets into the new one.
  const channel = new BroadcastChannel('dog-fight');
  const me = crypto.randomUUID();
  let peer = '';
  let current: Transport | null = null;

  const begin = (transport: Transport) => {
    const session = new RollbackSession({
      initial: createMatch({ fighters: picks }),
      local: slot,
      transport: withConditions(transport, link),
    });
    start({ session, picks, read: params.has('bot') ? bot(slot) : undefined, showStats: true });
  };
  const hello = () => channel.postMessage({ hello: slot, from: me });

  channel.onmessage = ({ data }) => {
    if (data.hello === 1 - slot && data.from !== peer) {
      peer = data.from;
      const to = peer;
      current = { onMessage: null, send: (bytes) => channel.postMessage({ from: me, to, bytes }) };
      hello();
      begin(current);
    } else if (data.to === me && data.from === peer) {
      current?.onMessage?.(data.bytes);
    }
  };
  // Nobody there yet, so this waits for an opponent.
  begin({ onMessage: null, send: () => {} });
  hello();
}

/** Plays like the CPU, but by pressing buttons from outside the match, as a person would. */
function bot(slot: 0 | 1): (s: GameState) => Input {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const brain = createMatch({ fighters: ['cockapoo', 'cockapoo'], cpu: [true, true], seed }).cpu[slot];
  return (s) => cpuInput({ ...s, cpu: slot === 0 ? [brain, null] : [null, brain] }, slot);
}
