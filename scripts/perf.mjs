// pnpm perf: measures the frame rate of the Midnight Ward play screen during a replay (art-pass A9.4).
//
// It serves the built app with `vite preview`, opens Night I at 1920x1080 in Chromium, plays the winning setup of the
// coach, rings midnight and counts requestAnimationFrame callbacks over 3 seconds of the replay. It prints the number
// and exits with an error when the page ran under 50 frames per second. Run `pnpm build` first.
//
//   node scripts/perf.mjs [--seconds 3] [--min 50] [--throttle 1] [--uncapped]
//
// `--uncapped` lifts the 60 Hz limit of the browser, to show how many frames a second the page could draw.
// `--throttle 4` slows the page's CPU four times (Chrome's own CPU throttling), to see how much room a frame has.
//
// Playwright finds its own browser. To use another Chromium, set PLAYWRIGHT_CHROMIUM_PATH to its executable.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const argValue = (name, fallback) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
const SECONDS = argValue('--seconds', 3);
const MIN_FPS = argValue('--min', 50);
const THROTTLE = argValue('--throttle', 1);
const UNCAPPED = args.includes('--uncapped');
const LAUNCH_ARGS = UNCAPPED ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [];
const VIEW = { width: 1920, height: 1080 };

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

/** Puts the winning setup of Night I on the board: the bell above the girl, and a card at line 1 of each wisp. */
async function winningSetup(page) {
  await page.click('[data-tool="bell"]');
  await page.focus('canvas#room');
  // The keyboard cursor starts at the free tile nearest the middle (5, 4). The bell goes at (4, 3).
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.click('[data-card="0"]');
  await page.click('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]');
  await page.click('[data-card="1"]');
  await page.click('.hk-spec[data-actor="wisp-2"] .hk-slot[data-at="0"]');
}

const server = await preview({
  root: join(root, 'apps/midnight-ward'),
  configFile: false,
  logLevel: 'silent',
  base: './',
  preview: { port: 4183, strictPort: true, host: '127.0.0.1' },
});
let browser;
let result;
try {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
  try {
    browser = await chromium.launch({ executablePath, args: LAUNCH_ARGS });
  } catch (error) {
    const cached = cachedChromium();
    if (!cached) throw error;
    console.log(`Using the Chromium in the Playwright cache: ${cached}`);
    browser = await chromium.launch({ executablePath: cached, args: LAUNCH_ARGS });
  }
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
  // The diary page before a night has been read, so that it does not lie over the board.
  await context.addInitScript(() => localStorage.setItem('mw.journal', JSON.stringify(['night1', 'night2', 'night3', 'night4', 'night5'])));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (THROTTLE > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await page.goto('http://127.0.0.1:4183/#/night/night1', { waitUntil: 'load' });
  await page.waitForFunction(() => ['ready', 'static'].includes(document.documentElement.dataset.parchment ?? ''), null, { timeout: 10000 }).catch(() => {});
  await page.waitForSelector('canvas#room');
  await page.waitForTimeout(600);
  await winningSetup(page);
  await page.click('#ring');
  await page.waitForFunction(() => /Bell [1-3] of 12/.test(document.querySelector('.clock-state')?.textContent ?? ''), null, { timeout: 15000 });
  // Count animation frames over the next seconds of the replay.
  result = await page.evaluate(
    (seconds) =>
      new Promise((resolve) => {
        const deltas = [];
        let last = performance.now();
        const start = last;
        const step = (now) => {
          deltas.push(now - last);
          last = now;
          if (now - start < seconds * 1000) requestAnimationFrame(step);
          else {
            const sorted = [...deltas].sort((a, b) => a - b);
            const elapsed = now - start;
            resolve({
              frames: deltas.length,
              elapsedMs: elapsed,
              fps: (deltas.length / elapsed) * 1000,
              worstFrameMs: sorted.at(-1),
              p95FrameMs: sorted[Math.floor(sorted.length * 0.95)],
              clock: document.querySelector('.clock-state')?.textContent ?? '',
            });
          }
        };
        requestAnimationFrame(step);
      }),
    SECONDS,
  );
  result.errors = errors;
} finally {
  await browser?.close();
  await server.close();
}

console.log(`Night I replay at ${VIEW.width}x${VIEW.height}${THROTTLE > 1 ? ` (CPU slowed ${THROTTLE}x)` : ''}${UNCAPPED ? ' (no 60 Hz limit)' : ''}: ${result.fps.toFixed(1)} frames per second over ${(result.elapsedMs / 1000).toFixed(2)} s`);
console.log(`  ${result.frames} frames, worst frame ${result.worstFrameMs.toFixed(1)} ms, 95th percentile ${result.p95FrameMs.toFixed(1)} ms, clock at the end: ${result.clock}`);
if (result.errors.length > 0) {
  console.error(`page errors: ${result.errors.join('; ')}`);
  process.exit(1);
}
if (result.fps < MIN_FPS) {
  console.error(`perf: ${result.fps.toFixed(1)} fps is under ${MIN_FPS}`);
  process.exit(1);
}
console.log('perf: ok');
