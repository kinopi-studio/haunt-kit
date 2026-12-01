// node scripts/new-player.mjs: a stranger plays Midnight Ward (first-night F8.1).
//
// It builds the app into a temporary folder, serves it, and opens Chromium with nothing remembered. It starts at the title and clicks
// `Begin` and the first page of the nights (the Prologue), and from there it clicks only what the guide spotlights: the element that
// carries `data-guide-aim`. It knows nothing else about the game. It must win the Prologue in at most 8 clicks counted from the title
// (the title's `Begin` and the page of the nights included). Then it goes on to Night I (the spotlight of the dawn points at it),
// turns the page of the diary, and follows the first-visit steps to a win.
//
// It prints every step with its sentence and the clicks so far, and exits with an error when it cannot win, or needs more clicks.
//
//   node scripts/new-player.mjs [--viewport 1280x720] [--shots docs/screenshots] [--url http://localhost:4173]
//
// `--shots` saves a screenshot of each step, named `first-night-<level>-<step>-<viewport>.png` (`options.keep(level, step)` chooses which,
// `options.inspect(page, level, step)` is called at each step before the click, for the checks of the screenshots script). `--url` plays a site that is already up
// instead of building one. Playwright finds its own browser; PLAYWRIGHT_CHROMIUM_PATH names another Chromium.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build, preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The most clicks a stranger may need from the title to a win in the Prologue. */
export const MAX_PROLOGUE_CLICKS = 8;

/** A headless Chromium from the Playwright cache, if the machine has one. */
export function cachedChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM_PATH && existsSync(process.env.PLAYWRIGHT_CHROMIUM_PATH)) return process.env.PLAYWRIGHT_CHROMIUM_PATH;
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

/** True when a browser can be started here. */
export const hasBrowser = () => {
  try {
    return existsSync(chromium.executablePath()) || cachedChromium() !== null;
  } catch {
    return cachedChromium() !== null;
  }
};

/** Builds the app into a temporary folder and serves it. Returns the address and a function that stops it and removes the folder. */
export async function serve() {
  const appRoot = join(root, 'apps/midnight-ward');
  const outDir = join(tmpdir(), `haunt-kit-new-player-${process.pid}`);
  await build({ root: appRoot, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  const server = await preview({ root: appRoot, logLevel: 'silent', build: { outDir }, preview: { port: 4390, strictPort: false } });
  const url = server.resolvedUrls?.local?.[0]?.replace(/\/$/, '');
  if (!url) throw new Error('the preview server has no address');
  return {
    url,
    stop: async () => {
      await server.close();
      rmSync(outDir, { recursive: true, force: true });
    },
  };
}

/**
 * Plays as a stranger. Returns `{ prologue, night1 }`: for each, the steps (id, sentence, the click that was made) and the clicks it took
 * (the Prologue's counted from the title). Throws on a stuck guide, a missing aim, a console error or too many clicks.
 */
export async function newPlayer(options = {}) {
  const viewport = options.viewport ?? { width: 1280, height: 720 };
  const label = `${viewport.width}x${viewport.height}`;
  const log = options.log ?? (() => {});
  const site = options.url ? { url: options.url.replace(/\/$/, ''), stop: async () => {} } : await serve();
  const executablePath = cachedChromium() ?? undefined;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    // A new browser context holds no localStorage: this is a first visit.
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|net::ERR/.test(m.text())) errors.push(m.text());
    });
    await page.goto(`${site.url}/`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    // The pictures of the paper are painted after the first frame (parchment P1.4): a shot waits for them, so that it shows the parchment and not the fallback.
    await page.waitForFunction(() => ['ready', 'static'].includes(document.documentElement.dataset.parchment ?? ''), null, { timeout: 10000 }).catch(() => {});
    if ((await page.evaluate(() => localStorage.length)) !== 0) throw new Error('the browser did not start clean');

    let clicks = 0;
    const clickAt = async (x, y) => {
      await page.mouse.click(x, y);
      clicks++;
    };
    const centre = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
    const shot = async (level, step) => {
      if (!options.shots || (options.keep && !options.keep(level, step))) return;
      mkdirSync(options.shots, { recursive: true });
      // The pen circle draws itself in half a second and the diary fades in: the shot is taken when both are finished.
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(options.shots, `first-night-${level}-${step}-${label}.png`) });
    };

    // The title: `Begin`, then the first page of the nights, which is the Prologue.
    await page.waitForSelector('button.primary', { timeout: 15000 });
    await page.waitForTimeout(600);
    const begin = await page.locator('button.primary').boundingBox();
    if (!begin) throw new Error('the title has no Begin');
    await clickAt(centre(begin).x, centre(begin).y);
    await page.waitForSelector('a.folio', { timeout: 10000 });
    const first = await page.locator('a.folio').first().boundingBox();
    await clickAt(centre(first).x, centre(first).y);

    /** The aim, once it has stopped moving: the page may still be scrolling to the thing it points at. */
    const settledAim = async () => {
      let last = null;
      for (let i = 0; i < 30; i++) {
        const box = await page.locator('[data-guide-aim]').boundingBox();
        if (box && last && Math.abs(box.x - last.x) < 0.5 && Math.abs(box.y - last.y) < 0.5) return box;
        last = box;
        await page.waitForTimeout(120);
      }
      return last;
    };

    /** Follows the spotlight until the night is won. The dawn step is recorded and not clicked. */
    const follow = async (level) => {
      const steps = [];
      let stuck = 0;
      let previous = '';
      for (let i = 0; i < 24; i++) {
        await page.waitForFunction(
          () => {
            if (document.querySelector('.verdict.won')) return true;
            const layer = document.querySelector('.guide');
            const aim = document.querySelector('[data-guide-aim]');
            return !!layer && !layer.hidden && !!aim && !aim.hidden && layer.dataset.step !== 'watch';
          },
          null,
          { timeout: 45000 },
        );
        // Let the arrow settle (the page may still be scrolling to the thing it points at).
        await page.waitForTimeout(650);
        const won = await page.evaluate(() => !!document.querySelector('.verdict.won'));
        const info = await page.evaluate(() => ({
          step: document.querySelector('.guide')?.dataset.step ?? '',
          text: (document.querySelector('.coach .text')?.textContent ?? '').trim(),
          dim: document.querySelector('.guide-dim')?.style.display !== 'none',
        }));
        const aim = await settledAim();
        if (won) {
          steps.push({ step: info.step || 'won', text: info.text, click: null, dim: info.dim });
          await shot(level, info.step || 'won');
          await options.inspect?.(page, level, info.step || 'won');
          return { steps, aim: aim ? centre(aim) : null };
        }
        if (!aim) throw new Error(`${level}: step ${info.step} has no aim`);
        const key = `${info.step}@${Math.round(aim.x)},${Math.round(aim.y)}`;
        stuck = key === previous ? stuck + 1 : 0;
        previous = key;
        if (stuck >= 2) throw new Error(`${level}: stuck on step ${info.step}: clicking its aim does nothing`);
        await shot(level, info.step);
        await options.inspect?.(page, level, info.step);
        const at = centre(aim);
        steps.push({ step: info.step, text: info.text, click: { x: Math.round(at.x), y: Math.round(at.y) }, dim: info.dim });
        log(`  ${String(clicks + 1).padStart(2)}. ${info.step.padEnd(11)} ${info.text}`);
        await clickAt(at.x, at.y);
        await page.waitForTimeout(350);
      }
      throw new Error(`${level}: no win after 24 steps`);
    };

    log('Prologue');
    const prologue = await follow('prologue');
    const prologueClicks = clicks;
    log(`  won after ${prologueClicks} clicks from the title (Begin and the first page of the nights included)`);
    if (prologueClicks > MAX_PROLOGUE_CLICKS) throw new Error(`the Prologue took ${prologueClicks} clicks, more than ${MAX_PROLOGUE_CLICKS}`);

    // The dawn points at the next night: that click is the way on, not part of the Prologue's count.
    if (!prologue.aim) throw new Error('the dawn does not point at the next night');
    await clickAt(prologue.aim.x, prologue.aim.y);
    // The diary of Night I lies over the board the first time: its one button turns the page.
    await page.waitForSelector('.journal-turn', { timeout: 10000 });
    const turn = await page.locator('.journal-turn').boundingBox();
    await shot('night1', 'diary');
    await clickAt(centre(turn).x, centre(turn).y);
    const before = clicks;
    log('Night I');
    const night1 = await follow('night1');
    log(`  won after ${clicks - before} more clicks`);
    if (errors.length > 0) throw new Error(`console errors: ${errors.join('; ')}`);
    return {
      viewport: label,
      prologue: { clicks: prologueClicks, steps: prologue.steps },
      night1: { clicks: clicks - before, steps: night1.steps },
    };
  } finally {
    await browser.close();
    await site.stop();
  }
}

const args = process.argv.slice(2);
const argValue = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [width, height] = argValue('--viewport', '1280x720').split('x').map(Number);
  const shots = argValue('--shots', '');
  try {
    const report = await newPlayer({ viewport: { width, height }, url: argValue('--url', ''), shots: shots ? resolve(root, shots) : '', log: (line) => console.log(line) });
    console.log('');
    console.log(`Prologue: ${report.prologue.steps.map((s) => s.step).join(' > ')}`);
    console.log(`Night I:  ${report.night1.steps.map((s) => s.step).join(' > ')}`);
    console.log(`new-player: ok, the Prologue was won in ${report.prologue.clicks} clicks (at most ${MAX_PROLOGUE_CLICKS}), then Night I in ${report.night1.clicks} more (${report.viewport})`);
  } catch (error) {
    console.error(`new-player: FAILED: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
