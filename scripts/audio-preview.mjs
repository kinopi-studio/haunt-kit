// node scripts/audio-preview.mjs: renders the sound of Midnight Ward offline and measures it.
//
// A person cannot listen for the author, so this script does. It serves scripts/audio-preview/ with Vite, opens it in
// Chromium (Playwright), and renders five clips with an OfflineAudioContext from the same code the game uses, with a
// clock that it steps by hand:
//
//   title          20 s   the title and the level select
//   planning       20 s   the planning ambience
//   night1-loss    25 s   a Night I replay to a loss
//   night1-win     25 s   a Night I win, through dawn
//   night4-rewrite 10 s   the Night IV rewrite at bell 6
//
// It writes each as 16-bit WAV to out/audio-preview/, prints the peak and the RMS in dBFS, and exits with an error when
// a peak is above -1 dBFS or a level is outside its target:
//   planning RMS            -40 to -32 dBFS
//   night RMS (Night I)     -22 to -16 dBFS, from Ring midnight to a second after the last bell
//
//   node scripts/audio-preview.mjs [--only night1-win] [--out out/audio-preview] [--music off] [--reduced] [--stress]
//
// `--music off` renders with the Music setting off, `--reduced` with reduced motion, `--stress` adds a worst-case clip
// (the fast replay with every kind of sound at once; only its peak is checked). The level targets are checked only
// on the default render.
//
// Playwright finds its own browser. To use another Chromium, set PLAYWRIGHT_CHROMIUM_PATH to its executable.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const argValue = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const ONLY = argValue('--only', null);
const OPTIONS = { musicMuted: argValue('--music', 'on') === 'off', reduced: args.includes('--reduced') };
const DEFAULT = !OPTIONS.musicMuted && !OPTIONS.reduced;
const OUT = join(root, argValue('--out', 'out/audio-preview'));
const PEAK_LIMIT = -1;
const STING_SOFTER_DB = 3;
const TARGETS = {
  planning: { label: 'RMS -40..-32', window: false, min: -40, max: -32 },
  'night1-loss': { label: 'night RMS -22..-16', window: true, min: -22, max: -16 },
  'night1-win': { label: 'night RMS -22..-16', window: true, min: -22, max: -16 },
};

/** A headless Chromium from an older Playwright install, if the machine has one. */
function cachedChromium() {
  const bases = [process.env.PLAYWRIGHT_BROWSERS_PATH, join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')].filter(Boolean);
  for (const base of bases) {
    if (!existsSync(base)) continue;
    for (const dir of readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const arch of ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell-mac-x64', 'chrome-headless-shell-linux64', 'chrome-headless-shell-linux']) {
        const file = join(base, dir, arch, 'chrome-headless-shell');
        if (existsSync(file)) return file;
      }
    }
  }
  return null;
}

const db = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-inf');
const pad = (s, n) => String(s).padEnd(n);

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  server: { port: 4184, strictPort: true, host: '127.0.0.1', hmr: false, watch: null },
  // The page imports the app's sources, which import the kit by name.
  resolve: { alias: { 'haunt-kit': join(root, 'packages/haunt-kit/src/index.ts') } },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await server.listen();
let browser;
const rows = [];
const problems = [];
let sting = null;
try {
  const { encodeWav, peakDb, rmsDb } = await server.ssrLoadModule('/apps/midnight-ward/src/sound/measure.ts');
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
  try {
    browser = await chromium.launch({ executablePath });
  } catch (error) {
    const cached = cachedChromium();
    if (!cached) throw error;
    console.log(`Using the Chromium in the Playwright cache: ${cached}`);
    browser = await chromium.launch({ executablePath: cached });
  }
  const page = await (await browser.newContext()).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('http://127.0.0.1:4184/scripts/audio-preview/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 }).catch(() => {
    throw new Error(`the preview page did not load${errors.length > 0 ? `: ${errors.join('; ')}` : ''}`);
  });
  mkdirSync(OUT, { recursive: true });
  const names = ['title', 'planning', 'night1-loss', 'night1-win', 'night4-rewrite', ...(args.includes('--stress') || ONLY === 'stress' ? ['stress'] : [])].filter((n) => !ONLY || n === ONLY);
  for (const name of names) {
    const started = performance.now();
    const clip = await page.evaluate(([n, o]) => window.renderClip(n, o), [name, OPTIONS]);
    const pcm = new Int16Array(Buffer.from(clip.pcm, 'base64').buffer.slice(0));
    const file = join(OUT, `${name}.wav`);
    writeFileSync(file, encodeWav(pcm, clip.rate, clip.channels));
    const peak = peakDb(pcm);
    const rms = rmsDb(pcm, clip.rate, clip.channels);
    const windowRms = rmsDb(pcm, clip.rate, clip.channels, clip.window[0], clip.window[1]);
    const target = DEFAULT ? TARGETS[name] : undefined;
    const measured = target ? (target.window ? windowRms : rms) : null;
    const peakOk = peak <= PEAK_LIMIT;
    const rmsOk = !target || (measured >= target.min && measured <= target.max);
    const silent = !(rms > -90);
    if (!peakOk) problems.push(`${name}: peak ${db(peak)} dBFS is above ${PEAK_LIMIT} dBFS`);
    if (!rmsOk) problems.push(`${name}: ${target.label} is ${db(measured)} dBFS`);
    if (silent) problems.push(`${name}: the clip is silent`);
    rows.push({ name, seconds: clip.seconds, peak, rms, windowRms, window: clip.window, target, status: peakOk && rmsOk && !silent ? 'ok' : 'FAIL', bells: clip.bells, outcome: clip.outcome, took: ((performance.now() - started) / 1000).toFixed(1) });
  }
  // Under reduced motion a sudden sting is at least 3 dB softer: render the capture alone, both ways, and compare.
  if (DEFAULT && !ONLY) {
    const render = async (reduced) => {
      const clip = await page.evaluate(([n, o]) => window.renderClip(n, o), ['sting', { reduced }]);
      const pcm = new Int16Array(Buffer.from(clip.pcm, 'base64').buffer.slice(0));
      return { peak: peakDb(pcm.subarray(Math.floor(clip.window[0] * clip.rate) * 2, Math.floor(clip.window[1] * clip.rate) * 2)), rms: rmsDb(pcm, clip.rate, clip.channels, clip.window[0], clip.window[1]) };
    };
    const normal = await render(false);
    const soft = await render(true);
    sting = { peak: soft.peak - normal.peak, rms: soft.rms - normal.rms, normal, soft };
    if (!(sting.peak <= -STING_SOFTER_DB) || !(sting.rms <= -STING_SOFTER_DB)) problems.push(`reduced motion: the sting is only ${db(-sting.peak)} dB (peak) and ${db(-sting.rms)} dB (RMS) softer, not ${STING_SOFTER_DB} dB`);
  }
  if (errors.length > 0) problems.push(`page errors: ${errors.join('; ')}`);
} finally {
  await browser?.close();
  await server.close();
}

console.log(`${pad('clip', 15)}${pad('length', 8)}${pad('peak dBFS', 11)}${pad('RMS dBFS', 10)}${pad('night RMS dBFS', 26)}${pad('target', 22)}${pad('night', 16)}status`);
for (const r of rows) {
  const window = `${r.window[0].toFixed(1)}-${r.window[1].toFixed(1)} s`;
  const night = r.bells ? `${r.bells} bells, ${r.outcome}` : '-';
  console.log(`${pad(r.name, 15)}${pad(`${r.seconds} s`, 8)}${pad(db(r.peak), 11)}${pad(db(r.rms), 10)}${pad(r.target?.window || r.window[1] - r.window[0] < r.seconds ? `${db(r.windowRms)} (${window})` : '-', 26)}${pad(r.target?.label ?? '-', 22)}${pad(night, 16)}${r.status}`);
}
if (sting) console.log(`\nreduced motion, the capture alone: peak ${db(sting.normal.peak)} -> ${db(sting.soft.peak)} dBFS (${db(sting.peak)} dB), RMS ${db(sting.normal.rms)} -> ${db(sting.soft.rms)} dBFS (${db(sting.rms)} dB); required: at least ${STING_SOFTER_DB} dB softer`);
console.log(`WAV files: ${OUT}`);
if (problems.length > 0) {
  console.error(`\naudio-preview: FAILED\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('audio-preview: ok');
