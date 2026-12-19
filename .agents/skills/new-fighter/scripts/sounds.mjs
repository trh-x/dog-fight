// Measures every sound: how long, how loud, and where its energy is. Catches silence and clipping, not bad taste.
// Usage: node sounds.mjs [--only bark] [--out dir]   (--out also writes them as WAV files)
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { build } from 'vite';
import { ROOT, parseArgs } from './load.mjs';

const { flags } = parseArgs();
const RATE = 48000;
const site = mkdtempSync(join(tmpdir(), 'dog-fight-sounds-'));
await build({ root: ROOT, configFile: false, base: './', logLevel: 'error', build: { outDir: site, emptyOutDir: true, rollupOptions: { input: join(ROOT, 'sounds.html') } } });
const server = createServer((req, res) => {
  try {
    const path = new URL(req.url, 'http://x').pathname;
    const body = readFileSync(join(site, path));
    res.setHeader('Content-Type', extname(path) === '.js' ? 'text/javascript' : 'text/html');
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

function wav(samples) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + samples.length * 2, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return out;
}

const problems = [];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/sounds.html`);
  await page.waitForFunction(() => window.record, { timeout: 10000 });
  const names = (await page.evaluate(() => window.soundNames)).filter((n) => !flags.only || n.includes(flags.only));
  if (flags.out) mkdirSync(resolve(flags.out), { recursive: true });
  console.log('sound                         length   peak  loudest 50ms  centre Hz');
  for (const name of names) {
    const s = await page.evaluate((n) => window.record(n), name);
    const peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const length = (s.findLastIndex((v) => Math.abs(v) > 0.003) + 1) / RATE;
    let loudest = 0;
    for (let i = 0; i + 2400 <= s.length; i += 1200) {
      let sum = 0;
      for (let k = i; k < i + 2400; k++) sum += s[k] ** 2;
      loudest = Math.max(loudest, Math.sqrt(sum / 2400));
    }
    // The RMS frequency, from how fast the signal changes.
    let change = 0, power = 0;
    for (let i = 1; i < s.length; i++) { change += (s[i] - s[i - 1]) ** 2; power += s[i] ** 2; }
    const centre = power ? (Math.sqrt(change / power) * RATE) / (2 * Math.PI) : 0;
    console.log(`${name.padEnd(28)} ${length.toFixed(2).padStart(6)}s ${peak.toFixed(2).padStart(6)} ${loudest.toFixed(3).padStart(13)} ${centre.toFixed(0).padStart(10)}`);
    if (loudest < 0.01) problems.push(`too quiet to hear: ${name}`);
    if (peak > 0.99) problems.push(`clips: ${name}`);
    if (flags.out) writeFileSync(join(resolve(flags.out), `${name.replace(':', '-')}.wav`), wav(s));
  }
} finally {
  await browser.close();
  server.close();
}
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'No problems.');
process.exitCode = problems.length ? 1 : 0;
