// CPU vs CPU win rates, and which moves do the damage.
// Usage: node balance.mjs [fighterId] [--matches 600]
import { loadSim, parseArgs } from './load.mjs';

const { flags, positional } = parseArgs();
const { createMatch, step, FIGHTERS } = await loadSim();
const matches = Number(flags.matches ?? 600);
const ids = Object.keys(FIGHTERS);
const focus = positional[0];
if (focus && !FIGHTERS[focus]) throw new Error(`No fighter "${focus}". Registered: ${ids.join(', ')}`);

const pairs = ids
  .flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b]))
  .filter((pair) => !focus || pair.includes(focus))
  .map(([a, b]) => (b === focus ? [b, a] : [a, b]));
const damage = {};

for (const pair of pairs) {
  const wins = [0, 0];
  for (let n = 1; n <= matches; n++) {
    let s = createMatch({ fighters: pair, cpu: [true, true], seed: n * 1237 });
    while (s.phase !== 'matchEnd') {
      const before = s;
      s = step(s, [0, 0]);
      if (s.round !== before.round) continue;
      for (const i of [0, 1]) {
        const lost = before.fighters[1 - i].health - s.fighters[1 - i].health;
        if (lost <= 0) continue;
        const ball = before.projectiles.some((p) => p.owner === i) && !s.projectiles.some((p) => p.owner === i);
        const move = ball ? before.projectiles.find((p) => p.owner === i).move : (s.fighters[i].move ?? 'other');
        const row = (damage[pair[i]] ??= {});
        row[move] = (row[move] ?? 0) + lost;
      }
    }
    if (s.winner !== null) wins[s.winner]++;
  }
  const pct = Math.round((wins[0] / matches) * 100);
  const verdict = pct >= 40 && pct <= 60 ? 'ok' : pct > 60 ? `${pair[0]} too strong` : `${pair[0]} too weak`;
  console.log(`${pair[0]} ${wins[0]} - ${wins[1]} ${pair[1]}  (${pct}%)  ${verdict}`);
}

for (const id of focus ? [focus] : ids) {
  const total = Object.values(damage[id]).reduce((a, b) => a + b, 0);
  console.log(`\n${id}: share of damage dealt`);
  for (const [move, d] of Object.entries(damage[id]).sort((a, b) => b[1] - a[1]))
    console.log(`  ${String(Math.round((d / total) * 100)).padStart(3)}%  ${move}  ${FIGHTERS[id].moves[move]?.name ?? ''}`);
  const unused = Object.keys(FIGHTERS[id].moves).filter((m) => !damage[id][m]);
  if (unused.length) console.log(`  never landed: ${unused.join(', ')}`);
}
