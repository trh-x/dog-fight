// Contact sheets of a fighter's every move, played through the real game with real key events.
// Usage: node capture.mjs <fighterId> [--foe bulldog] [--out dir] [--only special,throw] [--boxes]
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { build } from 'vite';
import { ROOT, loadSim, parseArgs } from './load.mjs';

const { flags, positional } = parseArgs();
const { FIGHTERS } = await loadSim();
const id = positional[0];
if (!FIGHTERS[id]) throw new Error(`Give a fighter id: ${Object.keys(FIGHTERS).join(', ')}`);
const foe = flags.foe ?? (id === 'bulldog' ? 'cockapoo' : 'bulldog');
const out = resolve(flags.out ?? mkdtempSync(join(tmpdir(), `${id}-`)));
mkdirSync(out, { recursive: true });

// A development build served separately, so it never clashes with a dev server the user has open.
process.env.NODE_ENV = 'development';
const site = mkdtempSync(join(tmpdir(), 'dog-fight-site-'));
await build({ root: ROOT, configFile: false, base: './', mode: 'development', logLevel: 'error', build: { outDir: site, emptyOutDir: true, minify: false, chunkSizeWarningLimit: 9999 } });
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    const body = readFileSync(join(site, path === '/' ? 'index.html' : path));
    res.setHeader('Content-Type', { '.js': 'text/javascript', '.html': 'text/html' }[extname(path) || '.html'] ?? 'application/octet-stream');
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const { moves } = FIGHTERS[id];
const close = FIGHTERS[id].halfWidth + FIGHTERS[foe].halfWidth + 5;
const KEYS = {
  light: ['KeyF'], heavy: ['KeyG'], special: ['KeyH'], throw: ['KeyF', 'KeyG'],
  crouchLight: ['KeyS', 'KeyF'], crouchHeavy: ['KeyS', 'KeyG'], downSpecial: ['KeyS', 'KeyH'],
  backThrow: ['KeyA', 'KeyF', 'KeyG'], backSpecial: ['KeyA', 'KeyH'],
  airLight: ['KeyF'], airHeavy: ['KeyG'],
};
const rows = Object.entries(moves).map(([move, m]) => {
  const jump = move.startsWith('air');
  const ranged = m.projectile || m.burrow || m.circle || m.drive;
  const leaps = m.rise && m.advance > 600;
  const hold = m.grab?.hold;
  const end = m.startup + m.active;
  return {
    label: `${move}: ${m.name}`,
    move, jump,
    keys: KEYS[move],
    gap: ranged ? (m.projectile?.breaks ? 190 : 260) : leaps ? 200 : jump ? close + 10 : close,
    action: hold ? 'throw' : 'attack',
    frames: hold
      ? [0.12, 0.35, 0.6, 0.85].map((t) => Math.round(hold * t)).concat(hold + 6)
      : [Math.floor(m.startup * 0.4), m.startup - 1, m.startup + 1, end - 1, end + Math.floor(m.recovery / 2)],
    // Give a counter something to counter.
    foeKeyAt: m.counter ? m.startup + 2 : null,
  };
});
rows.push({ label: 'states: idle, crouch, jump, dash, walk', states: ['idle', 'crouch', 'jump', 'dash', 'walk'] });
rows.push({ label: 'states: block, hurt, knocked down, KO, win', states: ['blockstun', 'hitstun', 'knockdown', 'ko', 'win'] });
for (const other of Object.keys(FIGHTERS).filter((o) => o !== id)) {
  for (const move of ['throw', 'backThrow', 'special']) {
    const g = FIGHTERS[other].moves[move].grab;
    if (g) rows.push({ label: `victim of ${other} ${FIGHTERS[other].moves[move].name}`, attacker: other, move, keys: KEYS[move], gap: close, action: 'throw', frames: [0.12, 0.35, 0.6, 0.85].map((t) => Math.round(g.hold * t)).concat(g.hold + 6) });
  }
}
const only = typeof flags.only === 'string' ? flags.only.split(',') : null;
const chosen = only ? rows.filter((r) => only.includes(r.move) && !r.attacker) : rows;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-unsafe-swiftshader'],
  defaultViewport: { width: 1280, height: 720 },
});
const problems = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.game?.scene?.isActive('select'));
  await new Promise((done) => setTimeout(done, 500));
  await page.screenshot({ path: join(out, 'select.png') });

  // From here the page drives the game loop by hand, so every capture is exact and repeatable.
  await page.evaluate(() => {
    const { game } = window;
    game.loop.sleep();
    let now = performance.now();
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    window.lab = {
      scene: () => game.scene.getScene('fight'),
      tick(n = 1) {
        for (let i = 0; i < n; i++) game.step((now += 1000 / 60), 1000 / 60 + 1e-6);
      },
      down: (codes) => codes.forEach((c) => key('keydown', c)),
      up: (codes) => codes.forEach((c) => key('keyup', c)),
      start(picks, gap, boxes) {
        const active = game.scene.isActive('fight') ? 'fight' : 'select';
        game.scene.getScene(active).scene.start('fight', { picks, mode: 'twoPlayer' });
        this.tick(2);
        const scene = this.scene();
        scene.showBoxes = boxes;
        for (let i = 0; i < 200 && scene.state.phase !== 'fight'; i++) this.tick();
        this.tick(45); // Let the FIGHT! banner go.
        const [a, b] = scene.state.fighters;
        a.x = 48000 - Math.round((gap * 100) / 2);
        b.x = a.x + Math.round(gap * 100);
        this.tick(2);
      },
      sheet: null,
      begin(rowCount) {
        const c = document.createElement('canvas');
        c.width = 5 * 300;
        c.height = rowCount * 220;
        this.sheet = c.getContext('2d');
        this.sheet.fillStyle = '#16202b';
        this.sheet.fillRect(0, 0, c.width, c.height);
      },
      label(row, text) {
        this.sheet.fillStyle = '#ffffff';
        this.sheet.font = '15px system-ui, sans-serif';
        this.sheet.fillText(text, 6, row * 220 + 18);
      },
      // Must run in the same task as the render, before the browser clears the WebGL canvas.
      snap(row, col, note) {
        const centre = Math.min(960 - 210, Math.max(210, this.scene().state.fighters.reduce((n, f) => n + f.x / 200, 0)));
        this.sheet.drawImage(game.canvas, (centre - 210) * 2, 225 * 2, 420 * 2, 270 * 2, col * 300 + 2, row * 220 + 26, 296, 190);
        this.sheet.fillStyle = '#16202b';
        this.sheet.font = '12px system-ui, sans-serif';
        this.sheet.fillText(note, col * 300 + 8, row * 220 + 40);
      },
    };
  });

  const PER_SHEET = 5;
  for (let first = 0; first < chosen.length; first += PER_SHEET) {
    const batch = chosen.slice(first, first + PER_SHEET);
    await page.evaluate((n) => window.lab.begin(n), batch.length);
    for (const [row, spec] of batch.entries()) {
      const missed = await page.evaluate(
        ({ row, spec, id, foe, boxes }) => {
          const { lab } = window;
          lab.label(row, spec.label);
          const missed = [];
          if (spec.states) {
            spec.states.forEach((state, col) => {
              lab.start([id, foe], 180, boxes);
              const f = lab.scene().state.fighters[0];
              const hold = { crouch: ['KeyS'], jump: ['KeyW'], walk: ['KeyD'], dash: ['KeyD'] }[state];
              if (state === 'dash') {
                lab.down(['KeyD']); lab.tick(2); lab.up(['KeyD']); lab.tick(2);
              }
              if (hold) lab.down(hold);
              else Object.assign(f, { action: state, frame: 0, stun: 99 });
              lab.tick(state === 'dash' ? 9 : 14);
              lab.snap(row, col, state);
              if (hold) lab.up(hold);
            });
            return missed;
          }
          lab.start([spec.attacker ?? id, spec.attacker ? id : foe], spec.gap, boxes);
          if (spec.jump) {
            lab.down(['KeyW']); lab.tick(3); lab.up(['KeyW']); lab.tick(14);
          }
          lab.down(spec.keys);
          let col = 0;
          let fooled = false;
          for (let t = 0; t < 220 && col < spec.frames.length; t++) {
            lab.tick();
            if (t === 2) lab.up(spec.keys);
            const f = lab.scene().state.fighters[0];
            if (spec.foeKeyAt !== null && spec.foeKeyAt !== undefined && !fooled && f.frame >= spec.foeKeyAt) {
              fooled = true;
              lab.down(['KeyJ']); lab.tick(1); lab.up(['KeyJ']);
            }
            const started = f.action === spec.action && f.move === spec.move;
            // Moves that land early go straight to 'land', so accept that for the last picture.
            if ((started && f.frame >= spec.frames[col]) || (col > 0 && f.action === 'land')) {
              lab.snap(row, col, started ? `tick ${f.frame}` : f.action);
              col++;
            }
          }
          lab.up(spec.keys);
          if (col === 0) missed.push(spec.label);
          return missed;
        },
        { row, spec, id, foe, boxes: !!flags.boxes },
      );
      missed.forEach((m) => problems.push(`never happened: ${m}`));
    }
    const data = await page.evaluate(() => window.lab.sheet.canvas.toDataURL('image/png'));
    const file = join(out, `sheet-${first / PER_SHEET + 1}.png`);
    writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
    console.log(file);
  }
  console.log(join(out, 'select.png'));
} finally {
  await browser.close();
  server.close();
}
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'No errors.');
process.exitCode = problems.length ? 1 : 0;
