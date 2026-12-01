// pnpm screenshots: builds nothing, serves the three built apps with `vite preview`, drives them with Playwright at
// 1920x1080, 1280x720 and 375x812, saves screenshots under docs/screenshots/ and checks the layout rules of the
// ui-polish spec (what must be visible without scrolling). Run `pnpm build` first.
//
//   node scripts/screenshots.mjs [--out docs/screenshots] [--only midnight-ward|scare-cue|spec-lint|first-night]
//
// Playwright finds its own browser. To use another Chromium (for example one that is already on the machine), set
// PLAYWRIGHT_CHROMIUM_PATH to its executable.
import { execSync } from 'node:child_process';
import { mkdirSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { newPlayer } from './new-player.mjs';
import { drawRoom, givePieces, settledCount } from './editor-check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const argValue = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const outDir = resolve(root, argValue('--out', 'docs/screenshots'));
// `--only first-night` runs the guided first night alone (the quick loop for the guide); it is the Midnight Ward site with nothing else.
const firstNightOnly = argValue('--only', '') === 'first-night';
const only = firstNightOnly ? 'midnight-ward' : argValue('--only', '');
mkdirSync(outDir, { recursive: true });

const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080, desktop: true },
  { name: '1280x720', width: 1280, height: 720, desktop: true },
  { name: '375x812', width: 375, height: 812, desktop: false },
];

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.error(`  FAIL ${message}`);
};

/** Rectangles of every element that matches, read in the page. Elements that are not rendered are left out. */
async function rects(page, selector) {
  return page.$$eval(selector, (nodes) =>
    nodes
      .map((n) => {
        const r = n.getBoundingClientRect();
        const style = getComputedStyle(n);
        return { x: r.left, y: r.top, w: r.width, h: r.height, shown: r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none', text: (n.textContent ?? '').trim().slice(0, 40) };
      })
      .filter((r) => r.shown),
  );
}

/** Fails unless at least `min` elements match and every one lies fully inside the viewport. */
async function mustBeVisible(page, label, selector, view, min = 1) {
  const found = await rects(page, selector);
  if (found.length < min) fail(`${view.name}: ${label} (${selector}) not found`);
  for (const r of found) {
    const outside = r.x < -0.5 || r.y < -0.5 || r.x + r.w > view.width + 0.5 || r.y + r.h > view.height + 0.5;
    if (outside) fail(`${view.name}: ${label} "${r.text}" is cut off: x ${r.x | 0}..${(r.x + r.w) | 0}, y ${r.y | 0}..${(r.y + r.h) | 0} in ${view.width}x${view.height}`);
  }
}

/** A10.1: the diorama frame is exactly as big as the canvas in it, so no bar of empty glass is left inside it. */
/**
 * U6.3: the interface keeps a few left edges. The back link, the lesson line and Ask the ghost share the page's edge (an ink button's
 * text starts 6 px inside its box, which the page pulls back with a negative margin), and the clock and the tutorial slip share the
 * left and right edges of the board's frame (the canvas box with its 10 px of frame).
 */
async function leftEdges(page, label, view) {
  const m = await page.evaluate(() => {
    const box = (selector) => { const e = document.querySelector(selector); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return { left: r.left, right: r.right }; };
    return { back: box('.bar .back'), lesson: box('.lesson'), ask: box('#ask'), clock: box('.clock'), coach: box('.coach:not([hidden])'), frame: box('.canvas-box'), room: box('.room') };
  });
  const near = (a, b, what) => { if (a !== null && b !== null && Math.abs(a - b) > 2.5) fail(`${view.name}: ${label}: ${what} (${a.toFixed(1)} against ${b.toFixed(1)})`); };
  if (m.back && m.lesson) near(m.back.left + 6, m.lesson.left, 'the back link does not start at the left edge of the lesson line');
  if (m.ask && m.lesson && !m.ask.hidden) near(m.ask.left + 6, m.lesson.left, 'Ask the ghost does not start at the left edge of the lesson line');
  if (m.clock && m.frame) {
    // The frame's 10 px ring may reach out of the room on a phone; the clock never does.
    near(m.clock.left, Math.max(m.frame.left - 10, m.room.left), 'the clock does not start at the left edge of the board');
    near(m.clock.right, Math.min(m.frame.right + 10, m.room.right), 'the clock does not end at the right edge of the board');
  }
  if (m.coach && m.clock) {
    // As wide as the board up to 640 px; a wider board has the slip centred under it.
    const clockWidth = m.clock.right - m.clock.left;
    const slipWidth = m.coach.right - m.coach.left;
    if (clockWidth <= 640) {
      near(m.coach.left, m.clock.left, 'the tutorial slip does not start at the left edge of the clock');
      near(slipWidth, clockWidth, 'the tutorial slip is not as wide as the board');
    } else {
      near(slipWidth, 640, 'the tutorial slip is not 640 px wide under a wide board');
      near(m.coach.left - m.clock.left, (clockWidth - slipWidth) / 2, 'the tutorial slip is not centred under a wide board');
    }
  }
}

/** U8.2: with the page scrolled to its end, the sticky dock does not cover a tool, a card, the tutorial, a spec page or the outcome. */
async function dockCovers(page, label, view) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const covered = await page.evaluate(() => {
    const dock = document.querySelector('.dock');
    if (!dock) return null;
    const d = dock.getBoundingClientRect();
    const found = [];
    for (const e of document.querySelectorAll('.tool, .card, .coach:not([hidden]), .hk-spec, .verdict')) {
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.bottom > d.top + 2 && r.top < d.bottom - 2) found.push(`${e.className.toString().split(' ')[0] || e.tagName} at ${Math.round(r.top)}..${Math.round(r.bottom)}`);
    }
    return { dock: [Math.round(d.top), Math.round(d.bottom)], found };
  });
  if (covered && covered.found.length > 0) fail(`${view.name}: ${label}: the sticky dock covers ${covered.found.join(', ')} (the dock is at ${covered.dock.join('..')})`);
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function frameHugsCanvas(page, label, view) {
  const frame = (await rects(page, '.canvas-box'))[0];
  const canvas = (await rects(page, 'canvas#room'))[0];
  if (!frame || !canvas) return fail(`${view.name}: ${label}: frame or canvas not found`);
  const gap = Math.max(Math.abs(frame.x - canvas.x), Math.abs(frame.y - canvas.y), Math.abs(frame.w - canvas.w), Math.abs(frame.h - canvas.h));
  if (gap > 1.5) fail(`${view.name}: ${label}: the frame (${frame.w | 0}x${frame.h | 0}) is not the size of the canvas (${canvas.w | 0}x${canvas.h | 0})`);
}

/** A10.5: on each page the drawing has an area of its own (no text box meets it), and the group of heading and pages is centred in the window. */
async function levelPagesClear(page, view) {
  const overlap = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
  const pages = await page.$$('a.folio');
  for (const folio of pages) {
    const found = await folio.evaluate((node) => {
      const box = (n) => {
        const r = n.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      };
      const mark = node.querySelector('.folio-mark');
      const texts = ['.folio-label:not(.unseen)', '.folio-numeral', '.folio-concept', '.folio-lesson'].map((s) => {
        const n = node.querySelector(s);
        if (!n) return null;
        // The text itself, not the grid cell: a range over its contents.
        const range = document.createRange();
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        return { name: s, x: r.left, y: r.top, w: r.width, h: r.height };
      });
      return { mark: mark ? box(mark) : null, texts: texts.filter(Boolean), page: box(node) };
    });
    if (!found.mark) continue;
    for (const t of found.texts) if (overlap(found.mark, t)) fail(`${view.name}: the drawing on a page meets its text (${t.name})`);
  }
  const stage = (await rects(page, '.nights-stage'))[0];
  if (!stage) return fail(`${view.name}: nights: stage not found`);
  const off = Math.abs(stage.y + stage.h / 2 - view.height / 2);
  if (off > view.height * 0.06) fail(`${view.name}: nights: the group is ${off | 0}px off the middle of the window`);
}

/** N4.2: a challenge seal is whole in the window, at least 36 px, and meets neither the row of the three seals nor the fewest pieces of its page. */
async function challengeSealsClear(page, view) {
  const overlap = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
  const items = await page.$$('.folios > li');
  for (const li of items) {
    const found = await li.evaluate((node) => {
      const box = (n) => {
        const r = n.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      };
      const seal = node.querySelector('.challenge-seal');
      const ink = node.querySelector('.ink-seal');
      // The text itself, not the grid cell: a range over its contents.
      const texts = ['.folio-label:not(.unseen)', '.folio-numeral', '.folio-concept', '.folio-lesson'].flatMap((q) => {
        const n = node.querySelector(q);
        if (!n) return [];
        const range = document.createRange();
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        return [[q, { x: r.left, y: r.top, w: r.width, h: r.height }]];
      });
      const mark = node.querySelector('.folio-mark');
      return { seal: seal ? box(seal) : null, ink: ink ? box(ink) : null, texts, mark: mark ? box(mark) : null, others: ['.folio .seal', '.folio-pieces', '.folio-hinted', '.folio-stamp'].flatMap((s) => [...node.querySelectorAll(s)].map((n) => [s, box(n)])) };
    });
    if (!found.seal) {
      fail(`${view.name}: a page has no challenge seal`);
      continue;
    }
    if (found.seal.w < 36 || found.seal.h < 36) fail(`${view.name}: a challenge seal is ${found.seal.w | 0}x${found.seal.h | 0}, under 36 px`);
    for (const [name, other] of found.others) if (other && overlap(found.seal, other)) fail(`${view.name}: a challenge seal meets ${name}`);
    // The ink seal (rule-forge W5.2) is the same: whole, at least 36 px, and it meets neither the other seals, the fewest pieces nor the challenge seal.
    if (found.ink) {
      if (found.ink.w < 36 || found.ink.h < 36) fail(`${view.name}: an ink seal is ${found.ink.w | 0}x${found.ink.h | 0}, under 36 px`);
      if (overlap(found.ink, found.seal)) fail(`${view.name}: an ink seal meets the challenge seal`);
      for (const [name, other] of found.others) if (other && overlap(found.ink, other)) fail(`${view.name}: an ink seal meets ${name}`);
      for (const [name, other] of found.texts) if (overlap(found.ink, other)) fail(`${view.name}: an ink seal meets the text of its page (${name})`);
      if (found.mark && overlap(found.ink, found.mark)) fail(`${view.name}: an ink seal meets the drawing of its page`);
    }
  }
}

async function noPageScroll(page, label, view) {
  const size = await page.evaluate(() => ({
    sh: document.documentElement.scrollHeight,
    sw: document.documentElement.scrollWidth,
    ih: innerHeight,
    iw: innerWidth,
  }));
  if (size.sw > size.iw + 1) fail(`${view.name}: ${label} scrolls sideways (${size.sw} > ${size.iw})`);
  if (view.desktop && size.sh > size.ih + 1) fail(`${view.name}: ${label} scrolls down (${size.sh} > ${size.ih})`);
}

/** Opens a page. The diary pages count as read, unless `unread` is true (the shot of the diary itself). `storage` seeds localStorage (values as JSON). */
async function open(browser, view, url, { unread = false, storage = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: 1, hasTouch: !view.desktop });
  if (!unread) await context.addInitScript(() => localStorage.setItem('mw.journal', JSON.stringify(['night1', 'night2', 'night3', 'night4', 'night5'])));
  // The guided first night (first-night) is finished for every shot but its own, so that the other screenshots show the screens as they were.
  await context.addInitScript(() => localStorage.setItem('mw.guide', JSON.stringify(['prologue', 'night1'])));
  // What a player's browser would hold after the nights the shot is about (the keys of src/storage.ts). Each case still starts in a fresh context.
  if (Object.keys(storage).length > 0) await context.addInitScript((entries) => { for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, JSON.stringify(value)); }, storage);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|net::ERR/.test(m.text())) errors.push(m.text());
  });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  // The pictures of the paper are painted after the first frame (parchment P1.4): a shot waits for them, so that it shows the parchment and not the fallback.
  await page.waitForFunction(() => ['ready', 'static'].includes(document.documentElement.dataset.parchment ?? ''), null, { timeout: 10000 }).catch(() => {});
  return { page, context, errors };
}

async function shot(page, name, view, extra = {}) {
  const file = join(outDir, `${name}-${view.name}.png`);
  await page.screenshot({ path: file, ...extra });
  console.log(`  saved ${file.replace(root, '')}`);
}

const PLAY_PARTS = [
  ['board', 'canvas#room'],
  ['item tray and cards', '.tray .tool, .tray .card'],
  ['spec page', '.hk-spec'],
  ['Clear board', '#clear'],
  ['Ring midnight', '#ring'],
  ['tutorial', '.coach:not([hidden])'],
];

/** Puts the winning setup of Night I on the board (the coach's own): the bell above the girl, a card at line 1 of each wisp. */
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

async function midnightWard(browser, base) {
  console.log('Midnight Ward');
  for (const view of VIEWPORTS) {
    if (firstNightOnly) {
      await firstNight(base, view);
      continue;
    }
    // Planning: Night I with the tutorial.
    {
      const { page, context, errors } = await open(browser, view, `${base}/#/night/night1`);
      await page.waitForSelector('canvas#room');
      await page.waitForTimeout(900);
      await shot(page, 'midnight-ward-night1-plan', view);
      if (view.desktop) {
        for (const [label, selector] of PLAY_PARTS) await mustBeVisible(page, `plan: ${label}`, selector, view);
        await noPageScroll(page, 'plan', view);
        await frameHugsCanvas(page, 'plan', view);
        await ringSameOnEveryNight(page, 'night1', view);
        await leftEdges(page, 'plan', view);
        const hidden = await page.locator('.hk-spec').count();
        if (hidden < 2) fail(`${view.name}: plan shows fewer than 2 spec pages`);
      } else {
        await noPageScroll(page, 'plan', view);
        await leftEdges(page, 'plan', view);
        await dockCovers(page, 'plan', view);
      }
      if (!view.desktop) await shot(page, 'midnight-ward-night1-plan-full', view, { fullPage: true });

      // The sound toggle.
      const sound = page.locator('.toggle.mute').first();
      const [soundName, soundPressed] = [await sound.getAttribute('aria-label'), await sound.getAttribute('aria-pressed')];
      if (soundName !== 'Sound' || !/^(true|false)$/.test(soundPressed ?? '')) fail(`${view.name}: the sound toggle is named "${soundName}" with aria-pressed "${soundPressed}"`);
      const soundBox = await sound.boundingBox();
      if (!soundBox || soundBox.width < 36 || soundBox.height < 36) fail(`${view.name}: the sound toggle is smaller than 36 px`);

      // Mid-replay: the board and the book stay together.
      await page.click('#ring');
      await page.waitForFunction(() => /Bell 4 of 12/.test(document.querySelector('.clock-state')?.textContent ?? ''), null, { timeout: 15000 });
      await page.waitForTimeout(120);
      await shot(page, 'midnight-ward-night1-replay', view);
      if (view.desktop) {
        for (const [label, selector] of [['board', 'canvas#room'], ['spec page', '.hk-spec'], ['replay bar', '.hk-replay']]) {
          await mustBeVisible(page, `replay: ${label}`, selector, view);
        }
        await noPageScroll(page, 'replay', view);
      }

      // After the loss.
      await page.waitForSelector('#retry', { timeout: 20000 });
      await page.waitForTimeout(900);
      await shot(page, 'midnight-ward-night1-loss', view);
      if (view.desktop) {
        for (const [label, selector] of [['board', 'canvas#room'], ['spec page', '.hk-spec'], ['loss headline', '.verdict .head'], ['loss explanation', '.verdict p'], ['Try again', '#retry'], ['replay bar', '.hk-replay']]) {
          await mustBeVisible(page, `loss: ${label}`, selector, view);
        }
        await noPageScroll(page, 'loss', view);
        await frameHugsCanvas(page, 'loss', view);
      } else await shot(page, 'midnight-ward-night1-loss-full', view, { fullPage: true });
      for (const e of errors) fail(`${view.name}: console error: ${e}`);
      await context.close();
    }
    // The win at dawn: the whole setup, twelve bells, then the morning has swept in.
    if (view.desktop) {
      const { page, context, errors } = await open(browser, view, `${base}/#/night/night1`);
      await page.waitForSelector('canvas#room');
      await page.waitForTimeout(500);
      await winningSetup(page);
      await page.click('#ring');
      await page.waitForSelector('#next', { timeout: 30000 });
      await page.waitForTimeout(2300);
      await shot(page, 'midnight-ward-night1-win', view);
      for (const [label, selector] of [['board', 'canvas#room'], ['spec page', '.hk-spec'], ['win headline', '.verdict .head'], ['next night', '#next'], ['replay bar', '.hk-replay']]) {
        await mustBeVisible(page, `win: ${label}`, selector, view);
      }
      await noPageScroll(page, 'win', view);
      await frameHugsCanvas(page, 'win', view);
      for (const e of errors) fail(`${view.name}: console error: ${e}`);
      await context.close();
    }
    // The title and the level select.
    if (view.desktop) {
      for (const [name, hash, wait] of [['title', '#/', 1500], ['nights', '#/nights', 700]]) {
        const { page, context, errors } = await open(browser, view, `${base}/${hash}`);
        await page.waitForTimeout(wait);
        await shot(page, `midnight-ward-${name}`, view);
        await mustBeVisible(page, `${name}: sound toggle`, '.toggle.mute', view);
        if (name === 'title') await mustBeVisible(page, 'title: Begin', 'button.primary', view);
        else {
          await mustBeVisible(page, 'nights: pages', 'a.folio', view, 6);
          await mustBeVisible(page, 'nights: seals', '.folio .seal', view, 18);
          await mustBeVisible(page, 'nights: challenge seals', '.challenge-seal', view, 6);
          await mustBeVisible(page, 'nights: fewest pieces', '.folio-pieces', view, 6);
          await mustBeVisible(page, 'nights: stamps', '.folio-stamp', view, 6);
          await mustBeVisible(page, 'nights: Draw a night', 'a[data-link="draw"]', view);
          await levelPagesClear(page, view);
          await sealsClear(page, view);
          await challengeSealsClear(page, view);
        }
        await noPageScroll(page, name, view);
        for (const e of errors) fail(`${view.name}: console error: ${e}`);
        await context.close();
      }
    }
    await fullGame(browser, base, view);
    await editorScreens(browser, base, view);
    await firstNight(base, view);
    // The other levels: the girl must read in every one.
    for (const id of ['prologue', 'night2', 'night3', 'night4', 'night5']) {
      const { page, context, errors } = await open(browser, view, `${base}/#/night/${id}`);
      await page.waitForSelector('canvas#room');
      await page.waitForTimeout(700);
      if (view.name !== '375x812') {
        await shot(page, `midnight-ward-${id}-plan`, view);
        if (view.desktop) {
          // Prologue and Nights II and III have a tutorial; Nights IV and V have none.
          // Night V has four spec pages: the book scrolls inside its column, so the first page must be whole and the others are reached by scrolling.
          for (const [label, selector] of PLAY_PARTS.filter(([l]) => l !== 'tutorial' || !['night4', 'night5'].includes(id)).map(([l, s]) => (id === 'night5' && l === 'spec page' ? ['first spec page', '.hk-spec:first-child'] : [l, s]))) await mustBeVisible(page, `${id}: ${label}`, selector, view);
          await noPageScroll(page, id, view);
          await frameHugsCanvas(page, id, view);
          await ringSameOnEveryNight(page, id, view);
        }
      }
      for (const e of errors) fail(`${view.name}: console error: ${e}`);
      await context.close();
    }
  }
}

/** The steps that are saved as screenshots: the whole of the Prologue's guide and the two card steps of Night I. */
const KEPT_STEPS = (level, step) => level === 'prologue' || (level === 'night1' && ['diary', 'cards', 'cards-slots'].includes(step));

/**
 * ui-craft U17.2: a tool in hand shows no caption, however the pointer or the focus got there (the mouse is still over it here, as it is
 * after a tap on a touch screen). The pseudo-element is read from its computed style.
 */
async function selectedToolHasNoCaption(page, label, view) {
  const shown = await page.evaluate(() => {
    const tool = document.querySelector('.tool[aria-pressed="true"]');
    return tool ? Number(getComputedStyle(tool, '::after').opacity) : null;
  });
  if (shown === null) fail(`${view.name}: ${label}: no tool is selected`);
  else if (shown > 0.01) fail(`${view.name}: ${label}: the selected tool still shows its caption (opacity ${shown})`);
}

/**
 * ui-craft U17.3: the caption of a tool (read from its computed style: it is a pseudo-element) lies fully inside the window, clear of the
 * tutorial slip and of the sticky dock, and the side column that holds it is above the slip.
 */
async function captionStaysClear(page, label, view) {
  const m = await page.evaluate(() => {
    const tool = document.querySelector('.tool');
    if (!tool) return null;
    const cs = getComputedStyle(tool, '::after');
    const r = tool.getBoundingClientRect();
    const num = (v) => parseFloat(v) || 0;
    const w = num(cs.width) + num(cs.paddingLeft) + num(cs.paddingRight);
    const h = num(cs.height) + num(cs.paddingTop) + num(cs.paddingBottom);
    const [tx = '0px'] = cs.translate && cs.translate !== 'none' ? cs.translate.split(' ') : ['0px'];
    const shift = tx.endsWith('%') ? (num(tx) / 100) * w : num(tx);
    const left = r.left + num(cs.left) + shift;
    const top = r.top + num(cs.top);
    const box = (selector) => { const e = document.querySelector(selector); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
    const z = (selector) => { const e = document.querySelector(selector); return e ? Number(getComputedStyle(e).zIndex) : NaN; };
    return { cap: { left, top, right: left + w, bottom: top + h }, slip: box('.coach'), dock: box('.dock'), iw: innerWidth, ih: innerHeight, sideZ: z('.side'), slipZ: z('.coach') };
  });
  if (!m) return fail(`${view.name}: ${label}: no tool in the tray`);
  const c = m.cap;
  if (c.left < -0.5 || c.top < -0.5 || c.right > m.iw + 0.5 || c.bottom > m.ih + 0.5) fail(`${view.name}: ${label}: the caption of a tool is outside the window (${c.left | 0},${c.top | 0} to ${c.right | 0},${c.bottom | 0})`);
  const hits = (o) => o && c.left < o.right && o.left < c.right && c.top < o.bottom && o.top < c.bottom;
  if (hits(m.slip)) fail(`${view.name}: ${label}: the caption of a tool lies over the tutorial slip`);
  if (hits(m.dock) && m.dock.bottom - m.dock.top > 0) fail(`${view.name}: ${label}: the caption of a tool lies under the dock`);
  if (!(m.sideZ > m.slipZ)) fail(`${view.name}: ${label}: the side column (z ${m.sideZ}) is not above the slip (z ${m.slipZ})`);
}

/** object-ui O2.5: the bell and its label lie wholly inside the window with at least 8 px to spare, at every size. */
async function bellInsideWindow(page, label, view) {
  const m = await page.evaluate(() => {
    const ring = document.querySelector('#ring');
    if (!ring || ring.getClientRects().length === 0) return null;
    const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
    return { art: box(ring.querySelector('.bell-art')), label: box(ring.querySelector('.bell-label')), iw: innerWidth, ih: innerHeight };
  });
  if (!m) return;
  for (const [what, r] of [['bell', m.art], ['label', m.label]]) {
    const gap = Math.min(r.left, r.top, m.iw - r.right, m.ih - r.bottom);
    if (gap < 8) fail(`${view.name}: ${label}: the ${what} of Ring midnight has ${gap.toFixed(1)} px of margin in the window, expected 8 (${r.left | 0},${r.top | 0} to ${r.right | 0},${r.bottom | 0} in ${m.iw}x${m.ih})`);
  }
}

/**
 * object-ui O5.1 and parchment PM5.5: the guide's pen circle never lies on the words of the control it points at, and the arrow's path crosses no text on the
 * screen at all (not only the target's words). The words are the line boxes of the visible text; the circle is its pen stroke and the arrow its shaft and its
 * head, sampled along their length. An arrow that is not drawn (no side was free) crosses nothing.
 */
async function guideStaysOffTheWords(page, label, view) {
  const m = await page.evaluate(() => {
    const lineBoxes = (root) => {
      const out = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const parent = n.parentElement;
        if (!n.textContent.trim() || !parent || parent.closest('.sr-only, [hidden], .guide')) continue;
        const style = getComputedStyle(parent);
        if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
      return out;
    };
    const sample = (selector) => {
      const points = [];
      for (const path of document.querySelectorAll(selector)) {
        const ctm = path.getScreenCTM();
        const length = path.getTotalLength();
        for (let i = 0; i <= 120; i++) { const p = path.getPointAtLength((length * i) / 120); points.push({ x: ctm.a * p.x + ctm.c * p.y + ctm.e, y: ctm.b * p.x + ctm.d * p.y + ctm.f }); }
      }
      return points;
    };
    const union = (boxes) => (boxes.length === 0 ? null : { left: Math.min(...boxes.map((b) => b.left)), top: Math.min(...boxes.map((b) => b.top)), right: Math.max(...boxes.map((b) => b.right)), bottom: Math.max(...boxes.map((b) => b.bottom)) });
    const step0 = document.querySelector('.guide')?.dataset.step ?? '';
    const pageOf = () => document.querySelector('.hk-spec[data-actor="wisp"]');
    const aimedBox = () => {
      if (step0 === 'spec') {
        const line = pageOf()?.querySelector('.hk-line');
        return line ? union([...lineBoxes(line.querySelector('.hk-ln')), ...lineBoxes(line.querySelector('.hk-txt'))]) : null;
      }
      if (step0 === 'ink') {
        const w = document.querySelector('[data-card] .word');
        const r = w?.getBoundingClientRect();
        return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
      }
      if (step0 === 'cards-slots' || step0.startsWith('slot-')) {
        const ar = document.querySelector('[data-guide-aim]')?.getBoundingClientRect();
        const mid = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
        // The slot nearest the pen circle (the circle is round the ink of its slot, so the slot's own middle is within a few lines of it).
        const slot = ar ? [...document.querySelectorAll('.hk-slot')].filter((e) => e.getBoundingClientRect().width > 0).sort((p, q) => Math.abs(mid(p).y - (ar.top + ar.height / 2)) - Math.abs(mid(q).y - (ar.top + ar.height / 2)))[0] : null;
        const caret = slot?.querySelector('svg')?.getBoundingClientRect();
        if (!slot || !caret) return null;
        const text = slot.querySelector('.hk-slot-text')?.getBoundingClientRect();
        const gap = parseFloat(getComputedStyle(slot).columnGap) || 0;
        const line = parseFloat(getComputedStyle(slot, '::after').width) || 110;
        return { left: caret.left, top: caret.top, right: (text && text.width > 0 ? text.right : caret.right) + gap + line, bottom: caret.bottom };
      }
      return null;
    };
    const aimedPaper = () => {
      if (step0 === 'spec') { const r = pageOf()?.getBoundingClientRect(); return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null; }
      if (step0 === 'cards-slots' || step0.startsWith('slot-')) {
        const b = aimedBox();
        const page = b && document.elementsFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2).find((e) => e.matches('.hk-spec'));
        const r = page?.getBoundingClientRect();
        return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
      }
      return null;
    };
    const aim = document.querySelector('[data-guide-aim]');
    if (!aim || aim.hidden) return null;
    const a = aim.getBoundingClientRect();
    const target = document.elementsFromPoint(a.left + a.width / 2, a.top + a.height / 2).find((e) => e.matches('button, a, [data-tool], [data-card], .hk-spec, .hk-slot'));
    const arrow = document.querySelector('.guide-arrow');
    return {
      name: target ? target.id || target.className.toString().split(' ')[0] || target.tagName : 'the aim',
      own: target ? lineBoxes(target) : [],
      all: lineBoxes(document.body),
      circle: sample('[data-guide-aim] path.pen'),
      step: document.querySelector('.guide')?.dataset.step ?? '',
      // The text box of what the step points at (parchment PM5.7): the line number and the sentence of a spec line, what is drawn on an open line, or the word to tap.
      aimed: aimedBox(),
      paper: aimedPaper(),
      arrow: arrow && !arrow.hidden ? sample('.guide-arrow .shaft, .guide-arrow .head-ink') : [],
      side: arrow && !arrow.hidden ? arrow.dataset.side : 'none',
    };
  });
  if (!m) return;
  const reach = 1.6; // half the pen's line
  const onBox = (p, w) => p.x > w.left - reach && p.x < w.right + reach && p.y > w.top - reach && p.y < w.bottom + reach;
  const onWords = m.circle.filter((p) => m.own.some((w) => onBox(p, w)));
  if (onWords.length > 0) fail(`${view.name}: ${label}: the pen circle lies on the words of ${m.name} (${onWords.length} of ${m.circle.length} points of its stroke)`);
  // parchment PM5.7: the circle goes round the text it points at. The centre of the target's text box lies inside the loop, and where the step aims at a spec line
  // or an open line the loop stays on the page it is written on, so that its stroke is on paper and the arrow comes in from free space.
  if (m.aimed) {
    const cx = (m.aimed.left + m.aimed.right) / 2;
    const cy = (m.aimed.top + m.aimed.bottom) / 2;
    let inside = false;
    for (let i = 0, j = m.circle.length - 1; i < m.circle.length; j = i++) {
      const p = m.circle[i];
      const q = m.circle[j];
      if (p.y > cy !== q.y > cy && cx < ((q.x - p.x) * (cy - p.y)) / (q.y - p.y) + p.x) inside = !inside;
    }
    if (!inside) fail(`${view.name}: ${label}: the pen circle does not contain the centre of the text it points at (${m.step}: ${Math.round(cx)},${Math.round(cy)})`);
    if (m.paper) {
      const off = m.circle.filter((p) => p.x < m.paper.left || p.x > m.paper.right || p.y < m.paper.top || p.y > m.paper.bottom);
      if (off.length > 0) fail(`${view.name}: ${label}: the pen circle leaves the paper of its page (${off.length} of ${m.circle.length} points of its stroke)`);
    }
  } else if (m.step === 'spec' || m.step === 'ink' || m.step === 'cards-slots' || m.step.startsWith('slot-')) {
    fail(`${view.name}: ${label}: the text box of what step ${m.step} points at was not found`);
  }
  const crossed = m.arrow.filter((p) => m.all.some((w) => onBox(p, w)));
  if (crossed.length > 0) fail(`${view.name}: ${label}: the arrow (from the ${m.side}) crosses text: ${crossed.length} of ${m.arrow.length} points of its path lie on a line of words`);
  guideArrowSides.push(`${view.name} ${label}: ${m.side}`);
}
/** The side each arrow came from at each step, kept for the report at the end of the run. */
const guideArrowSides = [];

/**
 * first-night F8.3: a stranger plays through the guide at this size, and at each step the screen is checked: the thing it points at is
 * in the window and not under the sticky dock, the sentence is in the window, the page does not scroll sideways (or down on desktop), and
 * the clock and the slip keep the edges of the board. The screenshots of the steps are kept at 1280x720 and 375x812.
 */
async function firstNight(base, view) {
  if (only && only !== 'midnight-ward') return;
  const keep = view.name !== '1920x1080';
  const inspect = async (page, level, step) => {
    const label = `first-night ${level} ${step}`;
    await noPageScroll(page, label, view);
    const m = await page.evaluate(() => {
      const box = (selector) => {
        const e = document.querySelector(selector);
        if (!e || e.hidden) return null;
        const r = e.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, height: r.height, width: r.width };
      };
      const aim = box('[data-guide-aim]');
      return { aim, dock: box('.dock'), slip: box('.coach'), ih: innerHeight, iw: innerWidth, arrow: box('.guide-arrow') };
    });
    const inside = (r) => r && r.left >= -0.5 && r.top >= -0.5 && r.right <= m.iw + 0.5 && r.bottom <= m.ih + 0.5;
    if (!inside(m.aim)) fail(`${view.name}: ${label}: the aim is outside the window`);
    // The guide's own steps keep their sentence in the window. A coach step that points far down the book (a slot of Night I) may not.
    const guided = level === 'prologue' || ['cards', 'cards-slots'].includes(step);
    if (guided && m.slip && !inside(m.slip)) fail(`${view.name}: ${label}: the sentence is outside the window (${Math.round(m.slip.top)}..${Math.round(m.slip.bottom)} in ${m.ih})`);
    if (m.aim && m.dock && m.dock.height > 0 && m.aim.bottom > m.dock.top + 2 && m.aim.top < m.dock.bottom - 2 && step !== 'ring' && step !== 'again') {
      fail(`${view.name}: ${label}: the dock covers the aim`);
    }
    await bellInsideWindow(page, label, view);
    await guideStaysOffTheWords(page, label, view);
    if (level === 'prologue' && step === 'salt') await captionStaysClear(page, label, view);
    if (level === 'prologue' && step === 'tile') await selectedToolHasNoCaption(page, label, view);
    if (view.desktop) {
      await frameHugsCanvas(page, label, view);
      // The dock holds Ask the ghost only while planning, and the clock and the slip share the board's edges in every phase.
      if (await page.evaluate(() => document.querySelector('.play')?.dataset.phase === 'plan')) await leftEdges(page, label, view);
    }
  };
  const report = await newPlayer({ url: base, viewport: { width: view.width, height: view.height }, shots: keep ? outDir : '', keep: KEPT_STEPS, inspect });
  console.log(`  first night at ${view.name}: the Prologue was won in ${report.prologue.clicks} clicks`);
  if (report.prologue.clicks > 8) fail(`${view.name}: the Prologue took ${report.prologue.clicks} clicks`);
}

/**
 * G13.1: the spec book may scroll inside its column, but then it must say so and the last line must be reachable. With
 * pages below the edge the book has data-more="true" (the fade and `more`); scrolled to the end, the last line lies inside
 * the book and the cue is gone.
 */
async function bookReachable(page, label, view) {
  const before = await page.$eval('.book', (b) => ({ scrolls: b.scrollHeight - b.clientHeight > 4, more: b.dataset.more }));
  if (before.scrolls && before.more !== 'true') fail(`${view.name}: ${label}: the spec book scrolls but shows no cue (data-more is ${before.more})`);
  if (!before.scrolls && before.more === 'true') fail(`${view.name}: ${label}: the spec book fits but shows the cue`);
  await page.$eval('.book', (b) => { b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  const end = await page.$eval('.book', (b) => {
    const box = b.getBoundingClientRect();
    const lines = [...b.querySelectorAll('.hk-line')];
    const last = lines.at(-1)?.getBoundingClientRect();
    return { more: b.dataset.more, lastBottom: last ? last.bottom : null, bookBottom: box.bottom, bookTop: box.top };
  });
  if (end.lastBottom === null) fail(`${view.name}: ${label}: the spec book has no line`);
  else if (end.lastBottom > end.bookBottom + 0.5) fail(`${view.name}: ${label}: the last spec line is cut off at the end of the book (${end.lastBottom | 0} > ${end.bookBottom | 0})`);
  if (end.more !== 'false') fail(`${view.name}: ${label}: the cue stays at the end of the book (data-more is ${end.more})`);
  await page.$eval('.book', (b) => { b.scrollTop = 0; });
}

/** G13.2: the Ring midnight button has the same box and the same font on every night, and its font is not smaller than the other buttons'. */
const ringSeen = [];
async function ringSameOnEveryNight(page, id, view) {
  await bellInsideWindow(page, `${id} plan`, view);
  const ring = await page.$eval('#ring', (b) => { const r = b.getBoundingClientRect(); const c = getComputedStyle(b); return { w: Math.round(r.width), h: Math.round(r.height), font: c.fontSize, family: c.fontFamily }; });
  const clear = await page.$eval('#clear', (b) => getComputedStyle(b).fontSize);
  if (parseFloat(ring.font) < parseFloat(clear)) fail(`${view.name}: ${id}: Ring midnight (${ring.font}) is set smaller than Clear board (${clear})`);
  const first = ringSeen.find((r) => r.view === view.name);
  if (!first) ringSeen.push({ view: view.name, id, ...ring });
  else if (first.w !== ring.w || first.h !== ring.h || first.font !== ring.font || first.family !== ring.family) {
    fail(`${view.name}: ${id}: Ring midnight is ${ring.w}x${ring.h} in ${ring.font} and ${first.id}'s is ${first.w}x${first.h} in ${first.font}`);
  }
}

/** G13.3 and U12.1: on the level select the three seals of a page are drawn apart: no wax touches the next, and none leaves its page. */
async function sealsClear(page, view) {
  const rows = await page.$$eval('.folio .seals', (lists) =>
    lists.map((list) => {
      const folio = list.closest('a.folio').getBoundingClientRect();
      return [...list.querySelectorAll('.seal')].map((li) => {
        const r = li.querySelector('.wax').getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height, name: li.querySelector('.sr-only').textContent, inside: r.left >= folio.left && r.right <= folio.right && r.top >= folio.top && r.bottom <= folio.bottom };
      });
    }),
  );
  const touch = (a, b) => a.x < b.x + b.w + 2 && b.x < a.x + a.w + 2 && a.y < b.y + b.h + 2 && b.y < a.y + a.h + 2;
  for (const row of rows) {
    row.forEach((seal, i) => {
      if (!seal.inside) fail(`${view.name}: level select: the seal "${seal.name}" is outside its page`);
      const next = row[i + 1];
      if (next && touch(seal, next)) fail(`${view.name}: level select: the seal "${seal.name}" touches the seal "${next.name}"`);
    });
  }
}

/**
 * Puts a setup that wins Night II on the board: the bell by the shade (the keyboard cursor starts at (4, 4)), a card in each spec.
 * Every setup that wins Night II has these three pieces (the solver lists 10 setups, all with both cards), so it earns all three seals.
 */
async function night2Setup(page) {
  await page.click('[data-tool="bell"]');
  await page.focus('canvas#room');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.click('[data-card="1"]');
  await page.click('.hk-spec[data-actor="shade"] .hk-slot[data-at="0"]');
  await page.click('[data-card="0"]');
  await page.click('.hk-spec[data-actor="girl"] .hk-slot[data-at="0"]');
}

/** A Night III setup that wins with a piece too many: the candle at the keyboard cursor's first tile, the card above the snuffer's first line, and the wrong card under it (the same condition, so it never fires). */
/** Night V: the bell on (5, 4), reached from the top left corner of the floor with the keyboard, then the bell card at line 1 of the wisp and the candle card at line 1 of the snuffer. */
async function night5Setup(page) {
  await page.click('[data-tool="bell"]');
  await page.focus('canvas#room');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.click('[data-card="0"]');
  await page.click('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]');
  await page.click('[data-card="1"]');
  await page.click('.hk-spec[data-actor="snuffer"] .hk-slot[data-at="0"]');
}

/** Night V in ink: the player writes the blank card with the quill (a lit candle is near, stay still), then puts both cards at line 1 and the bell at (5, 4). */
async function inkSetup(page) {
  await page.click('[data-tool="bell"]');
  await page.focus('canvas#room');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.click('[data-quill="1"]');
  await page.click('.ink-slip .nib[data-part="cond"][data-key="candle_near"]');
  await page.click('.ink-slip .nib[data-part="act"][data-key="stay"]');
  await page.keyboard.press('Escape');
  await page.click('[data-card="0"]');
  await page.click('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]');
  // The blank card is picked up by its frame (`IF`), not by a word: a word opens its slip.
  await page.click('[data-card="1"]', { position: { x: 16, y: 12 } });
  await page.click('.hk-spec[data-actor="snuffer"] .hk-slot[data-at="0"]');
}

async function night3WastefulSetup(page) {
  await page.click('[data-tool="candle"]');
  await page.focus('canvas#room');
  await page.keyboard.press('Enter');
  await page.click('[data-card="0"]');
  await page.click('.hk-spec[data-actor="snuffer"] .hk-slot[data-at="0"]');
  await page.click('[data-card="1"]');
  await page.click('.hk-spec[data-actor="snuffer"] .hk-slot[data-at="1"]');
}

/**
 * level-editor: the editor with a drawn night and its verdict (Night I's room, bell and two cards: the count is the solver's), and a shared
 * night in play. At every size the room, the tools, the count and the verdict are whole in the window; on a desktop the page does not scroll,
 * on a phone the tools are in the sticky dock, a tile is at least 44 px and the dock covers none of the pieces at the end of the page.
 */
async function editorScreens(browser, base, view) {
  if (only && only !== 'midnight-ward') return;
  const { page, context, errors } = await open(browser, view, `${base}/#/draw`);
  await page.waitForSelector('.tile');
  await drawRoom(page);
  await givePieces(page);
  const count = await settledCount(page);
  if (!/^\d[\d,]* of [\d,]+ setups survive$/.test(count)) fail(`${view.name}: the editor's count reads "${count}"`);
  // Choosing the bell and the cards scrolled the page on a phone: the shot and the checks are of the page from its top.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  if (view.name !== '1920x1080') await shot(page, 'midnight-ward-editor', view);
  for (const [label, selector, min] of [['room', '.room-grid', 1], ['tiles', '.tile', 42], ['tools in the dock', '.draw-dock .pen', 8], ['count', '.draw-count', 1], ['targets', '.target', 4], ['fewest pieces', '.draw-fewest .piece', 3], ['Play it', '#play-it', 1], ['Share', '#share', 1], ['room size', '#taller', 1]]) {
    await mustBeVisible(page, `editor: ${label}`, selector, view, min);
  }
  await noPageScroll(page, 'editor', view);
  const size = await page.$eval('.tile', (t) => { const r = t.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  if (size.w < (view.desktop ? 36 : 44) || size.h < (view.desktop ? 36 : 44)) fail(`${view.name}: editor: a tile is ${size.w | 0}x${size.h | 0}, under ${view.desktop ? 36 : 44} px`);
  for (const b of await rects(page, '.pen, #share, #taller, #shorter, #clear-room, .toggle')) {
    if (b.w < 36 || b.h < 36) fail(`${view.name}: editor: a control is ${b.w | 0}x${b.h | 0}, under 36 px`);
  }
  if (!view.desktop) {
    // The dock is at the foot of the window, and when the page is scrolled to its end it covers no piece.
    const dock = (await rects(page, '.draw-dock'))[0];
    if (!dock || Math.abs(dock.y + dock.h - view.height) > 2) fail(`${view.name}: editor: the dock is not at the foot of the window`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(150);
    const covered = await page.evaluate(() => {
      const d = document.querySelector('.draw-dock').getBoundingClientRect();
      return [...document.querySelectorAll('.draw-pieces .card, .draw-pieces .draw-item, .draw-pieces .page-select')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > d.top + 2 && r.top < d.bottom - 2; }).length;
    });
    if (covered > 0) fail(`${view.name}: editor: the dock covers ${covered} piece(s) at the end of the page`);
    await page.evaluate(() => window.scrollTo(0, 0));
  } else {
    // The side columns scroll inside their box, never the page.
    const room = (await rects(page, '.room-plan'))[0];
    if (!room || room.x + room.w > view.width) fail(`${view.name}: editor: the room is cut off`);
  }
  // Share, and open the link: the folio.
  await page.click('#share');
  const link = await page.inputValue('.draw-link-field');
  for (const e of errors) fail(`${view.name}: console error: ${e}`);
  await context.close();
  const shared = await open(browser, view, link);
  await shared.page.waitForSelector('canvas#room');
  await shared.page.waitForTimeout(800);
  if (view.name !== '1920x1080') await shot(shared.page, 'midnight-ward-shared-play', view);
  if ((await shared.page.textContent('.bar .numeral')).trim() !== 'Drawn by a player') fail(`${view.name}: a shared night does not open with its folio`);
  if (view.desktop) {
    for (const [label, selector] of PLAY_PARTS.filter(([l]) => l !== 'tutorial')) await mustBeVisible(shared.page, `shared night: ${label}`, selector, view);
    await mustBeVisible(shared.page, 'shared night: folio', '.bar .heading', view);
    await noPageScroll(shared.page, 'shared night', view);
    await frameHugsCanvas(shared.page, 'shared night', view);
  } else await noPageScroll(shared.page, 'shared night', view);
  for (const e of shared.errors) fail(`${view.name}: console error: ${e}`);
  await shared.context.close();
  // A broken link: a note, whole in the window.
  const broken = await open(browser, view, `${base}/#/drawn/v1.nonsense`);
  await broken.page.waitForSelector('[data-note="link"]');
  await mustBeVisible(broken.page, 'broken link: note', '[data-note="link"]', view);
  await noPageScroll(broken.page, 'broken link', view);
  for (const e of broken.errors) fail(`${view.name}: console error: ${e}`);
  await broken.context.close();
}

/** The screens of the full game: the dawn with its seals, the hint, the diary page, the ending and the level select with progress. */
async function fullGame(browser, base, view) {
  // The dawn of Night II with the coach's setup: all three seals earned (every win has three pieces, the fewest, and fires both cards).
  if (view.desktop) {
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night2`);
    await page.waitForSelector('canvas#room');
    await page.waitForTimeout(500);
    await night2Setup(page);
    await page.click('#ring');
    await page.waitForSelector('#next', { timeout: 40000 });
    await page.waitForTimeout(2300);
    await shot(page, 'midnight-ward-night2-dawn', view);
    for (const [label, selector, min] of [['board', 'canvas#room', 1], ['spec page', '.hk-spec', 1], ['win headline', '.verdict .head', 1], ['seals', '.verdict .seal', 3], ['fewest pieces', '.verdict .pieces', 1], ['next night', '#next', 1], ['replay bar', '.hk-replay', 1]]) {
      await mustBeVisible(page, `dawn with seals: ${label}`, selector, view, min);
    }
    const earned = await page.$$eval('.verdict .seal.earned', (n) => n.length);
    if (earned !== 3) fail(`${view.name}: the dawn of Night II shows ${earned} earned seals, expected 3`);
    const missed = await page.$$eval('.verdict .seal-missed', (n) => n.length);
    if (missed !== 0) fail(`${view.name}: the dawn of Night II gives ${missed} reasons for a missed seal, expected none`);
    await noPageScroll(page, 'dawn with seals', view);
    await frameHugsCanvas(page, 'dawn with seals', view);
    await bookReachable(page, 'dawn with seals', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // The dawn with seals missed, which Night II can no longer show: Night III with a candle, the card that wins and a card that never fires.
  // Survive is earned, Lean (three pieces, two are possible) and Clean spec (the second card) are not, so the reasons are on the page.
  if (view.desktop) {
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night3`);
    await page.waitForSelector('canvas#room');
    await page.waitForTimeout(500);
    await night3WastefulSetup(page);
    await page.click('#ring');
    await page.waitForSelector('#next', { timeout: 40000 });
    await page.waitForTimeout(2300);
    for (const [label, selector, min] of [['seals', '.verdict .seal', 3], ['the reasons a seal was missed', '.verdict .seal-missed', 2], ['fewest pieces', '.verdict .pieces', 1]]) {
      await mustBeVisible(page, `dawn with missed seals: ${label}`, selector, view, min);
    }
    const earned = await page.$$eval('.verdict .seal.earned', (n) => n.length);
    if (earned !== 1) fail(`${view.name}: the dawn of Night III with a wasteful setup shows ${earned} earned seals, expected 1`);
    await noPageScroll(page, 'dawn with missed seals', view);
    await frameHugsCanvas(page, 'dawn with missed seals', view);
    await bookReachable(page, 'dawn with missed seals', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // Night V at dawn, and a challenge. The bell goes on (5, 4), which is one of the tiles of the surviving setups, and one card goes into each of two specs.
  if (view.desktop) {
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night5`);
    await page.waitForSelector('canvas#room');
    await page.waitForTimeout(500);
    await night5Setup(page);
    await page.click('#ring');
    await page.waitForSelector('#next', { timeout: 40000 });
    await page.waitForTimeout(2300);
    await shot(page, 'midnight-ward-night5-dawn', view);
    // Four spec pages do not all fit beside the board: the book scrolls inside its column (bookReachable checks that it can be reached).
    for (const [label, selector, min] of [['board', 'canvas#room', 1], ['win headline', '.verdict .head', 1], ['seals', '.verdict .seal', 3], ['fewest pieces', '.verdict .pieces', 1], ['the last page', '#next', 1], ['replay bar', '.hk-replay', 1]]) {
      await mustBeVisible(page, `Night V dawn: ${label}`, selector, view, min);
    }
    if ((await page.textContent('#next')) !== 'Read the last page') fail(`${view.name}: the dawn of Night V offers "${await page.textContent('#next')}"`);
    const earned = await page.$$eval('.verdict .seal.earned', (n) => n.length);
    if (earned !== 3) fail(`${view.name}: the dawn of Night V shows ${earned} earned seals, expected 3`);
    await noPageScroll(page, 'Night V dawn', view);
    await frameHugsCanvas(page, 'Night V dawn', view);
    await bookReachable(page, 'Night V dawn', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // A challenge, with its night survived: the heading names the night and the challenge, the line under it says the constraint.
  {
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night3-challenge`, { storage: { 'mw.cleared': ['prologue', 'night1', 'night2', 'night3'] } });
    await page.waitForSelector('canvas#room');
    await page.waitForTimeout(700);
    if (view.name !== '375x812') await shot(page, 'midnight-ward-night3-challenge', view);
    await mustBeVisible(page, 'challenge: heading', '.bar .heading', view);
    await mustBeVisible(page, 'challenge: the rule', '.lesson', view);
    await mustBeVisible(page, 'challenge: Ring midnight', '#ring', view);
    if (!/^Night III/.test(await page.textContent('.bar .heading .numeral'))) fail(`${view.name}: the challenge heading does not name its night`);
    if ((await page.locator('.bar .challenge-mark').count()) !== 1) fail(`${view.name}: the challenge heading has no star`);
    if (view.desktop) {
      for (const [label, selector] of PLAY_PARTS.filter(([l]) => l !== 'tutorial')) await mustBeVisible(page, `challenge: ${label}`, selector, view);
      await noPageScroll(page, 'challenge', view);
      await frameHugsCanvas(page, 'challenge', view);
    } else await noPageScroll(page, 'challenge', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // A challenge that is still locked shows the level select.
  {
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night1-challenge`);
    await page.waitForSelector('a.folio');
    if (!/#\/nights$/.test(page.url())) fail(`${view.name}: a locked challenge did not lead to the level select (${page.url()})`);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // A blank card being written (rule-forge W7.1): Night V in ink, a word tapped, the slip of its words open under the card.
  {
    const storage = { 'mw.cleared': ['prologue', 'night1', 'night2', 'night3', 'night4', 'night5'] };
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night5-ink`, { storage });
    await page.waitForSelector('.card.blank');
    await page.waitForTimeout(600);
    if (!/Write the line yourself/.test((await page.textContent('.coach .text')) ?? '')) fail(`${view.name}: the first step of a blank card is not on the slip`);
    // The arrow is drawn only where a side is free of text (parchment PM5.4); the pen circle always points.
    await mustBeVisible(page, 'blank card: the first step points at it', '[data-guide-aim]', view);
    // Tapping a word opens the slip of its choices and ends the step.
    await page.click('.card.blank .word[data-part="act"]');
    await page.waitForSelector('.ink-slip');
    await page.locator('.ink-slip').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    if (view.name !== '1920x1080') await shot(page, 'midnight-ward-ink-writing', view);
    await mustBeVisible(page, 'blank card: the card', '.card.blank', view);
    await mustBeVisible(page, 'blank card: the quill', '.quill', view);
    await mustBeVisible(page, 'blank card: the slip', '.ink-slip', view);
    await mustBeVisible(page, 'blank card: its words', '.ink-slip .nib', view, 2);
    if ((await page.locator('select').count()) !== 0) fail(`${view.name}: a blank card uses a select`);
    const small = await page.$$eval('.ink-slip .nib, .quill', (n) => n.filter((e) => e.getBoundingClientRect().height < 36 || e.getBoundingClientRect().width < 36).length);
    if (small > 0) fail(`${view.name}: ${small} word(s) of the slip or the quill are under 36 px`);
    if ((await page.locator('.coach:not([hidden]) .text', { hasText: 'Write the line yourself' }).count()) !== 0) fail(`${view.name}: the step stays after a word was tapped`);
    if (view.desktop) {
      await mustBeVisible(page, 'blank card: the board', 'canvas#room', view);
      await mustBeVisible(page, 'blank card: Ring midnight', '#ring', view);
    }
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // The dawn after a written line fired: the blank card written (a lit candle is near, stay still), put at line 1 of the snuffer, the bell where it must be.
  {
    const storage = { 'mw.cleared': ['prologue', 'night1', 'night2', 'night3', 'night4', 'night5'] };
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night5-ink`, { storage });
    await page.waitForSelector('.card.blank');
    await page.waitForTimeout(500);
    await inkSetup(page);
    await page.click('#ring');
    await page.waitForSelector('#next', { timeout: 40000 });
    await page.waitForTimeout(2300);
    // The snuffer's page holds the written line: show it, gold, in the book.
    await page.evaluate(() => document.querySelector('.hk-spec[data-actor="snuffer"]')?.scrollIntoView({ block: 'nearest' }));
    await page.waitForTimeout(300);
    if (view.name !== '1920x1080') await shot(page, 'midnight-ward-ink-dawn', view);
    if ((await page.textContent('#next')) !== 'Back to the nights') fail(`${view.name}: the dawn of an ink level offers "${await page.textContent('#next')}"`);
    const gold = await page.$$eval('.hk-line.hk-written.hk-mark-gold', (n) => n.length);
    if (gold !== 1) fail(`${view.name}: ${gold} written lines are gold at dawn, expected 1`);
    const earned = await page.$$eval('.verdict .seal.earned', (n) => n.length);
    if (earned !== 3) fail(`${view.name}: the dawn of Night V in ink shows ${earned} earned seals, expected 3`);
    if (view.desktop) {
      for (const [label, selector, min] of [['board', 'canvas#room', 1], ['win headline', '.verdict .head', 1], ['seals', '.verdict .seal', 3], ['the way back', '#next', 1], ['replay bar', '.hk-replay', 1]]) {
        await mustBeVisible(page, `ink dawn: ${label}`, selector, view, min);
      }
      await noPageScroll(page, 'ink dawn', view);
      await frameHugsCanvas(page, 'ink dawn', view);
      await bookReachable(page, 'ink dawn', view);
    }
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // The third hint on an empty Night II board: a chalked tile, with the ghost's words above the tray.
  if (view.desktop) {
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night2`);
    await page.waitForSelector('canvas#room');
    await page.waitForTimeout(600);
    for (let i = 0; i < 3; i++) await page.click('#ask');
    await page.waitForTimeout(500);
    await shot(page, 'midnight-ward-night2-hint', view);
    for (const [label, selector] of [...PLAY_PARTS, ['hint', '.hint:not([hidden])'], ['Ask the ghost', '#ask']]) await mustBeVisible(page, `hint: ${label}`, selector, view);
    await noPageScroll(page, 'hint', view);
    await frameHugsCanvas(page, 'hint', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // The diary page, the first time Night III is opened.
  {
    const { page, context, errors } = await open(browser, view, `${base}/#/night/night3`, { unread: true });
    await page.waitForSelector('.journal-page');
    await page.waitForTimeout(700);
    await shot(page, 'midnight-ward-journal-night3', view);
    await mustBeVisible(page, 'journal: page', '.journal-page', view);
    await mustBeVisible(page, 'journal: turn the page', '.journal-turn', view);
    await mustBeVisible(page, 'journal: skip', '.journal-skip', view);
    await noPageScroll(page, 'journal', view);
    await page.click('.journal-turn');
    if ((await page.locator('.journal').count()) !== 0) fail(`${view.name}: the diary page stays after Turn the page`);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // The ending, after the six nights.
  {
    const storage = {
      'mw.cleared': ['prologue', 'night1', 'night2', 'night3', 'night4', 'night5'],
      'mw.seals': { prologue: ['survive', 'lean', 'clean'], night1: ['survive', 'lean', 'clean'], night2: ['survive', 'lean', 'clean'], night3: ['survive', 'lean'], night4: ['survive'], night5: ['survive', 'lean', 'clean'] },
    };
    const { page, context, errors } = await open(browser, view, `${base}/#/ending`, { storage });
    await page.waitForSelector('.idea');
    await page.waitForTimeout(700);
    await shot(page, 'midnight-ward-ending', view);
    // On a phone the page is one column and scrolls; on a desktop window it is one screen.
    if (view.desktop) {
      await mustBeVisible(page, 'ending: ideas', '.idea', view, 6);
      await mustBeVisible(page, 'ending: Scare Cue link', 'a[data-link="scare-cue"]', view);
      await mustBeVisible(page, 'ending: repository link', 'a[data-link="repository"]', view);
      await mustBeVisible(page, 'ending: seals', '.idea .seal', view, 18);
      await mustBeVisible(page, 'ending: Draw a night', 'a[data-link="draw"]', view);
    } else await shot(page, 'midnight-ward-ending-full', view, { fullPage: true });
    await noPageScroll(page, 'ending', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // The level select with the progress of a player: seals earned, one night hinted.
  if (view.desktop) {
    const storage = {
      'mw.cleared': ['prologue', 'night1', 'night2'],
      'mw.seals': { prologue: ['survive', 'lean', 'clean'], night1: ['survive', 'lean', 'clean'], night2: ['survive', 'lean', 'clean'] },
      'mw.hinted': ['night2'],
      'mw.challenges': ['prologue-challenge'],
    };
    const { page, context, errors } = await open(browser, view, `${base}/#/nights`, { storage });
    await page.waitForSelector('a.folio');
    await page.waitForTimeout(700);
    await shot(page, 'midnight-ward-nights-progress', view);
    await mustBeVisible(page, 'nights with progress: pages', 'a.folio', view, 6);
    await mustBeVisible(page, 'nights with progress: seals', '.folio .seal', view, 18);
    await mustBeVisible(page, 'nights with progress: challenge seals', '.challenge-seal', view, 6);
    await mustBeVisible(page, 'nights with progress: hinted', '.folio-hinted', view);
    await levelPagesClear(page, view);
    await sealsClear(page, view);
    await challengeSealsClear(page, view);
    // Three nights are survived: the challenge of the first is beaten, those of the other two are open, and the rest are locked.
    const states = await page.$$eval('.challenge-seal', (n) => n.map((s) => s.className.replace('challenge-seal ', '')));
    if (states.join() !== 'earned,open,open,locked,locked,locked') fail(`${view.name}: the challenge seals are ${states.join()}, expected earned,open,open,locked,locked,locked`);
    await noPageScroll(page, 'nights with progress', view);
    const earned = await page.$$eval('.folio .seal.earned', (n) => n.length);
    if (earned !== 9) fail(`${view.name}: the level select shows ${earned} earned seals, expected 9`);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
  // The title, and Continue after a night.
  if (view.desktop) {
    const { page, context, errors } = await open(browser, view, `${base}/#/`, { storage: { 'mw.cleared': ['prologue'] } });
    await page.waitForTimeout(1500);
    await shot(page, 'midnight-ward-title-continue', view);
    await mustBeVisible(page, 'title: Begin', 'button.primary', view);
    await mustBeVisible(page, 'title: Continue', '#continue', view);
    await noPageScroll(page, 'title with Continue', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
}

async function scareCue(browser, base) {
  console.log('Scare Cue');
  for (const view of VIEWPORTS) {
    const { page, context, errors } = await open(browser, view, `${base}/`);
    await page.waitForSelector('.sc-monitor canvas');
    await page.waitForTimeout(600);
    await shot(page, 'scare-cue-standby', view);
    const parts = [
      ['monitor', '.sc-monitor'],
      ['Check button', '.sc-check'],
      ['rule composer', '.sc-composer'],
    ];
    if (view.desktop) {
      for (const [label, selector] of parts) await mustBeVisible(page, `standby: ${label}`, selector, view);
      await noPageScroll(page, 'standby', view);
    } else {
      // The tutorial bar must not cover the Check button.
      await coverCheck(page, 'standby', view);
    }
    await page.click('.sc-check');
    await page.waitForSelector('.sc-verdict.bad', { timeout: 15000 });
    await page.waitForTimeout(500);
    // Let the footage reach its last bell.
    await page.waitForFunction(() => /STRUCK|struck|S\d/.test(document.querySelector('.sc-safety')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(6500);
    // On a phone the page has scrolled to the next step of the tutorial. Show the Check button and the verdict under it.
    if (!view.desktop) await page.evaluate(() => document.querySelector('.sc-check')?.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(200);
    await shot(page, 'scare-cue-failed-check', view);
    if (view.desktop) {
      for (const [label, selector] of [...parts, ['verdict', '.sc-verdict.bad']]) await mustBeVisible(page, `failed check: ${label}`, selector, view);
    } else {
      await coverCheck(page, 'failed check', view);
      await shot(page, 'scare-cue-failed-check-full', view, { fullPage: true });
    }
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
}

async function specLint(browser, base) {
  console.log('Spec Lint');
  for (const view of VIEWPORTS) {
    const { page, context, errors } = await open(browser, view, `${base}/`);
    await page.waitForSelector('.sl-book .hk-line');
    await page.waitForTimeout(500);
    await shot(page, 'spec-lint-sample', view);
    // Every part of the page is in the window on a laptop. On a phone the page is one column and scrolls.
    if (view.desktop) {
      for (const [label, selector] of [['text area', '.sl-source'], ['summary', '.sl-summary'], ['book', '.sl-book'], ['first line', '.sl-book .hk-spec:first-child .hk-lines > li:first-child']]) {
        await mustBeVisible(page, `sample: ${label}`, selector, view);
      }
      await noPageScroll(page, 'sample', view);
    } else {
      await noPageScroll(page, 'sample', view);
      await shot(page, 'spec-lint-sample-full', view, { fullPage: true });
    }
    // The sample's findings are beside their lines, and no note or line sticks out of its page.
    const found = await page.evaluate(() => {
      const book = document.querySelector('.sl-book').getBoundingClientRect();
      const notes = [...document.querySelectorAll('.sl-book .hk-find')];
      const sticks = [...document.querySelectorAll('.sl-book .hk-spec, .sl-book .hk-line, .sl-book .hk-find')].filter((n) => {
        const r = n.getBoundingClientRect();
        return r.right > book.right + 1 || r.left < book.left - 1;
      }).length;
      return { notes: notes.length, sticks, glyphs: [...document.querySelectorAll('.sl-book .hk-glyph')].map((g) => g.textContent).filter(Boolean).length };
    });
    if (found.notes < 8) fail(`${view.name}: spec lint: the sample shows ${found.notes} findings beside its lines, expected 8 or more`);
    if (found.sticks > 0) fail(`${view.name}: spec lint: ${found.sticks} part(s) of the book stick out of it`);
    if (found.glyphs < 8) fail(`${view.name}: spec lint: the lines carry ${found.glyphs} text marks`);
    // The book scrolls inside its column on a laptop; its last line is reachable.
    if (view.desktop) {
      await page.$eval('.sl-book', (b) => { b.scrollTop = b.scrollHeight; });
      const last = await page.evaluate(() => {
        const book = document.querySelector('.sl-book').getBoundingClientRect();
        const line = [...document.querySelectorAll('.sl-book .hk-line')].at(-1).getBoundingClientRect();
        return line.bottom <= book.bottom + 1 && line.top >= book.top - 1;
      });
      if (!last) fail(`${view.name}: spec lint: the last line is not reachable by scrolling the book`);
      await page.$eval('.sl-book', (b) => { b.scrollTop = 0; });
    }
    // Typing lints again: a clean file says so, with the mark.
    await page.fill('.sl-source', '### R\n- **R1** WHEN a user logs in, THE app SHALL show the menu.\n- **R2** THE app SHALL be fast.\n');
    await page.waitForTimeout(100);
    const clean = await page.$eval('.sl-summary', (n) => n.textContent);
    if (clean !== '\u2713No findings in 2 criteria.') fail(`${view.name}: spec lint: a clean file says "${clean}"`);
    await noPageScroll(page, 'clean file', view);
    for (const e of errors) fail(`${view.name}: console error: ${e}`);
    await context.close();
  }
}

/** On a phone the tutorial bar is fixed to the bottom. The Check button, scrolled to, must not lie under it. */
async function coverCheck(page, label, view) {
  await page.locator('.sc-check').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const r = await page.evaluate(() => {
    const check = document.querySelector('.sc-check').getBoundingClientRect();
    const coach = document.querySelector('.sc-coach:not([hidden])');
    const c = coach && getComputedStyle(coach).position === 'fixed' ? coach.getBoundingClientRect() : null;
    return { check: { top: check.top, bottom: check.bottom }, coach: c ? { top: c.top, bottom: c.bottom } : null, ih: innerHeight };
  });
  if (r.check.bottom > r.ih || r.check.top < 0) fail(`${view.name}: ${label}: Check button is not in the viewport`);
  if (r.coach && r.check.bottom > r.coach.top && r.check.top < r.coach.bottom) fail(`${view.name}: ${label}: the tutorial bar covers the Check button`);
}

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

const sites = [
  { id: 'midnight-ward', dir: 'apps/midnight-ward', port: 4181, run: midnightWard },
  { id: 'scare-cue', dir: 'apps/scare-cue', port: 4182, run: scareCue },
  { id: 'spec-lint', dir: 'apps/spec-lint', port: 4183, run: specLint },
];

const servers = [];
let browser;
try {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
  try {
    browser = await chromium.launch({ executablePath });
  } catch (error) {
    // The browser Playwright wants is not installed. Any Chromium already in Playwright's cache will do for screenshots.
    const cached = cachedChromium();
    if (!cached) throw error;
    console.log(`Using the Chromium in the Playwright cache: ${cached}`);
    browser = await chromium.launch({ executablePath: cached });
  }
  for (const site of sites) {
    if (only && only !== site.id) continue;
    if (!existsSync(join(root, site.dir, 'dist', 'index.html'))) throw new Error(`${site.dir}/dist is missing: run pnpm build first`);
    const server = await preview({
      root: join(root, site.dir),
      configFile: false,
      logLevel: 'silent',
      base: './',
      preview: { port: site.port, strictPort: true, host: '127.0.0.1' },
    });
    servers.push(server);
    await site.run(browser, `http://127.0.0.1:${site.port}`);
  }
} finally {
  await browser?.close();
  for (const server of servers) await server.close();
}

// A record of what was run, so that the screenshots can be traced to the code that made them (P6.2).
if (!only) {
  const git = (command) => {
    try {
      return execSync(command, { cwd: root, encoding: 'utf8' }).trim();
    } catch {
      return '';
    }
  };
  const files = readdirSync(outDir).filter((f) => f.endsWith('.png')).sort();
  const manifest = {
    commit: git('git rev-parse HEAD'),
    // Uncommitted changes outside the screenshots themselves.
    dirty: git("git status --porcelain -- . ':!docs/screenshots'") !== '',
    viewports: VIEWPORTS.map((v) => v.name),
    problems: problems.length,
    files,
  };
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

if (guideArrowSides.length > 0) {
  const count = {};
  for (const line of guideArrowSides) { const side = line.split(': ').pop(); count[side] = (count[side] ?? 0) + 1; }
  console.log(`\nguide arrows checked against every text box: ${guideArrowSides.length} steps; sides ${JSON.stringify(count)}`);
}
if (problems.length > 0) {
  console.error(`\nscreenshots: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nscreenshots: ok');
