/** Anything that can carry small messages. They may arrive late, twice, out of order or not at all. */
export interface Transport {
  send(data: Uint8Array): void;
  /** Set by whoever is listening. */
  onMessage: ((data: Uint8Array) => void) | null;
}

export interface Conditions {
  /** One-way delay in milliseconds, plus or minus up to `jitter`. */
  delay: number;
  jitter: number;
  /** Chances from 0 to 1. */
  loss: number;
  duplicate?: number;
}

/** Makes a good connection behave like a bad one, for testing. Uneven delays also reorder messages. */
export function withConditions(
  inner: Transport,
  { delay, jitter, loss, duplicate = 0 }: Conditions,
  later: (run: () => void, ms: number) => void = (run, ms) => void setTimeout(run, ms),
  random: () => number = Math.random,
): Transport {
  return {
    send(data) {
      if (random() < loss) return;
      const copies = random() < duplicate ? 2 : 1;
      for (let i = 0; i < copies; i++)
        later(() => inner.send(data), Math.max(0, delay + (random() * 2 - 1) * jitter));
    },
    get onMessage() {
      return inner.onMessage;
    },
    set onMessage(handler) {
      inner.onMessage = handler;
    },
  };
}
