// node scripts/editor-check.mjs: a stranger draws a night in Midnight Ward's editor (level-editor E7.1).
//
// It builds the app into a temporary folder, serves it and opens Chromium with nothing remembered. It opens `Draw a night`, draws Night I's
// room with the mouse (a bed and two wisps), watches the count change as it adds the bell and the two cards, shares the night, reloads the
// editor to see that the drawing is in the address, opens the link in a fresh browser and sees the night in play with the folio
// `Drawn by a player`, and opens a broken link to see the note. It fails on a console error or a page error, and on a count that does not change.
//
//   node scripts/editor-check.mjs [--viewport 1280x720] [--url http://localhost:4173] [--shots docs/screenshots]
//
// `--shots` saves the editor with its verdict and the shared night in play. Playwright finds its own browser; PLAYWRIGHT_CHROMIUM_PATH names another.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { cachedChromium, serve } from './new-player.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Waits until the editor has asked the solver (the ledger is no longer waiting) and returns the count line. */
export async function settledCount(page) {
  await page.waitForFunction(() => document.querySelector('.draw-ledger')?.getAttribute('aria-busy') === 'false', null, { timeout: 15000 });
  return (await page.textContent('.draw-count')).trim();
}

/** Puts a pen in hand and clicks tiles with the mouse. `tiles` are [column, row] counted inside the room. */
export async function drawWith(page, pen, tiles) {
  await page.click(`[data-pen="${pen}"]`);
  for (const [x, y] of tiles) await page.click(`.tile[data-x="${x}"][data-y="${y}"]`);
}

/** The room of Night I: the bed in the middle, a wisp in the north-west corner and one in the south-east corner. The room is 8 rows tall. */
export async function drawRoom(page) {
  await drawWith(page, 'bed', [[4, 4]]);
  await drawWith(page, 'wisp', [[1, 1], [7, 6]]);
}

/** The bell and the two cards of Night I. */
export async function givePieces(page) {
  await page.click('[data-key="item-bell-more"]');
  const first = await settledCount(page);
  await page.click('.draw-card-row .card[data-card="0"]');
  await page.click('.draw-card-row .card[data-card="0"]');
  return first;
}

/** Plays the whole check. Returns what it saw. Throws on the first thing that is wrong. */
export async function editorCheck(options = {}) {
  const viewport = options.viewport ?? { width: 1280, height: 720 };
  const log = options.log ?? (() => {});
  const site = options.url ? { url: options.url.replace(/\/$/, ''), stop: async () => {} } : await serve();
  const executablePath = cachedChromium() ?? undefined;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const errors = [];
  const watch = (page) => {
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|net::ERR/.test(m.text())) errors.push(m.text());
    });
  };
  const shot = async (page, name) => {
    if (!options.shots) return;
    mkdirSync(options.shots, { recursive: true });
    await page.screenshot({ path: resolve(options.shots, `${name}-${viewport.width}x${viewport.height}.png`) });
  };
  try {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500 });
    const page = await context.newPage();
    watch(page);
    await page.goto(`${site.url}/#/draw`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    await page.waitForSelector('.tile', { timeout: 15000 });
    if ((await page.evaluate(() => localStorage.getItem('mw.cleared'))) !== null) throw new Error('the browser did not start clean');

    const counts = [await settledCount(page)];
    log(`  an empty room: ${counts[0]}`);
    await drawRoom(page);
    counts.push(await settledCount(page));
    log(`  a bed and two wisps: ${counts.at(-1)}`);
    counts.push(await givePieces(page));
    log(`  and a bell: ${counts.at(-1)}`);
    counts.push(await settledCount(page));
    log(`  and two cards: ${counts.at(-1)}`);
    if (new Set(counts).size !== counts.length) throw new Error(`the count did not change at every step: ${counts.join(' | ')}`);
    if (!/^\d[\d,]* of [\d,]+ setups? survives?$/.test(counts.at(-1))) throw new Error(`the last count is not "n of m setups survive": ${counts.at(-1)}`);
    const targets = await page.$$eval('.target', (n) => n.map((t) => ({ id: t.dataset.target, ok: t.classList.contains('holds') })));
    if (targets.length !== 4) throw new Error(`the verdict has ${targets.length} targets, expected 4`);
    const pieces = await page.getAttribute('.draw-fewest [role="img"]', 'aria-label');
    log(`  verdict: ${targets.map((t) => `${t.id} ${t.ok ? 'holds' : 'missed'}`).join(', ')}; ${pieces}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'midnight-ward-editor');

    // Share: the link is in a field, and the drawing is in the address.
    await page.click('#share');
    const link = await page.inputValue('.draw-link-field');
    if (!/#\/drawn\/v1\.[A-Za-z0-9_-]+$/.test(link)) throw new Error(`the shared link is not #/drawn/<code>: ${link}`);
    const hash = await page.evaluate(() => location.hash);
    if (!/^#\/draw\/v1\./.test(hash)) throw new Error(`the address does not hold the drawing: ${hash}`);
    log(`  shared: ${link.slice(link.indexOf('#'))} (${link.length - link.indexOf('#') - 8} characters of code)`);

    // A reload keeps the drawing: the same count at once.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.tile');
    const again = await settledCount(page);
    if (again !== counts.at(-1)) throw new Error(`after a reload the count is "${again}", not "${counts.at(-1)}"`);
    log('  reloaded: the same count');
    await context.close();

    // The link in a fresh browser: straight into play with the folio.
    const guest = await browser.newContext({ viewport, hasTouch: viewport.width < 500 });
    const play = await guest.newPage();
    watch(play);
    await play.goto(link, { waitUntil: 'load' });
    await play.evaluate(() => document.fonts?.ready).catch(() => {});
    await play.waitForSelector('canvas#room', { timeout: 15000 });
    const folio = (await play.textContent('.bar .numeral')).trim();
    if (folio !== 'Drawn by a player') throw new Error(`the shared night opens with the folio "${folio}"`);
    const pages = await play.locator('.hk-spec').count();
    if (pages < 3) throw new Error(`the shared night shows ${pages} spec pages, expected 3`);
    if ((await play.locator('.journal').count()) !== 0) throw new Error('the shared night opens with a diary page');
    await play.waitForTimeout(700);
    await shot(play, 'midnight-ward-shared-play');
    log(`  opened: ${folio}, ${pages} spec pages`);

    // A link that cannot be read is a note, not an error.
    await play.goto(`${site.url}/#/drawn/v1.nonsense`, { waitUntil: 'load' });
    await play.waitForSelector('[data-note="link"]', { timeout: 10000 });
    log('  a broken link: a note');
    await guest.close();
    if (errors.length > 0) throw new Error(`console errors: ${errors.join('; ')}`);
    return { viewport: `${viewport.width}x${viewport.height}`, counts, targets, pieces, link };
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
    const report = await editorCheck({ viewport: { width, height }, url: argValue('--url', ''), shots: shots ? resolve(root, shots) : '', log: (line) => console.log(line) });
    console.log(`editor-check: ok at ${report.viewport}: the count went ${report.counts.join(' > ')}`);
  } catch (error) {
    console.error(`editor-check: FAILED: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
