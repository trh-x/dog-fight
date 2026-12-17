// Shared helpers: find the project and load its TypeScript without touching a running dev server.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

/** Bundles the simulation and fighter data to a temp folder and imports them. */
export async function loadSim() {
  const outDir = mkdtempSync(join(tmpdir(), 'dog-fight-sim-'));
  await build({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    build: {
      ssr: true,
      outDir,
      emptyOutDir: true,
      rollupOptions: {
        input: { step: join(ROOT, 'src/sim/step.ts'), fighters: join(ROOT, 'src/fighters/index.ts') },
        output: { entryFileNames: '[name].mjs', chunkFileNames: '[name]-[hash].mjs' },
      },
    },
  });
  const load = (name) => import(pathToFileURL(join(outDir, `${name}.mjs`)).href);
  return { ...(await load('step')), ...(await load('fighters')) };
}

/** Reads `--name value` and bare `--name` flags, plus positional arguments. */
export function parseArgs(argv = process.argv.slice(2)) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) positional.push(argv[i]);
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[argv[i].slice(2)] = argv[++i];
    else flags[argv[i].slice(2)] = true;
  }
  return { flags, positional };
}
