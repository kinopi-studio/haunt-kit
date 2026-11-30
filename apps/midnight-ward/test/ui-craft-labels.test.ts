// @vitest-environment happy-dom
// ui-craft requirements 17 and 18 (found in the first-night screenshots): a caption goes away once a tool is in hand and never sits under
// the slip or outside the window, and the labels drawn on the board are paper tags with ink, in the serif where they are words.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEVELS, buildWorld } from '../src/levels';
import { Scene, mapInfo } from '../src/render/scene';
import { TAG_INK, chipSize, drawChip, tagFonts } from '../src/render/sprites';
import { mountPlay } from '../src/screens/play';
import { TIP_GAP, installTips, placeTip, preferredPlace, tipRect, tipSize } from '../src/screens/tips';
import type { Screen } from '../src/app';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';
import { hex, ratio } from './fixtures/colour';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('ui-craft: a caption goes away and stays in the window', () => {
  let root: HTMLElement;
  let screen: Screen | undefined;
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = undefined;
  });

  it('U17.1: a caption shows on keyboard focus, and on hover only where the pointer can hover (a tap leaves :hover on a touch screen)', () => {
    expect(css).toContain('[data-tip]:focus-visible::after, .toggle:focus-visible .caption { opacity: 1; transform: none; }');
    expect(css).toContain('@media (hover: hover) { [data-tip]:hover::after, .toggle:hover .caption { opacity: 1; transform: none; } }');
    // No hover rule of a caption lies outside that media query (the seal rows only hide theirs).
    const outside = css.replace('@media (hover: hover) { [data-tip]:hover::after, .toggle:hover .caption { opacity: 1; transform: none; } }', '');
    expect(outside).not.toMatch(/\[data-tip\]:hover::after,? [^{]*\{ opacity: 1/);
    expect(outside).not.toMatch(/\.toggle:hover \.caption[^{]*\{ opacity: 1/);
  });

  it('U17.2: the caption of a tool is hidden once the tool is selected, and its name does not change', () => {
    const rig = testServices();
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'prologue' });
    const salt = root.querySelector<HTMLButtonElement>('.tool[data-tool="salt"]')!;
    expect(salt.getAttribute('aria-pressed')).toBe('false');
    expect(salt.dataset.tip).toBe('Salt, 1 left');
    salt.click();
    const selected = root.querySelector<HTMLButtonElement>('.tool[data-tool="salt"]')!;
    expect(selected.getAttribute('aria-pressed')).toBe('true');
    expect(selected.getAttribute('aria-label')).toBe('Salt, 1 left');
    // A pseudo-element cannot be read here: the rule that hides it for aria-pressed="true" must beat the hover and focus rules (more specific, and later).
    const hide = '.tool[data-tip][aria-pressed="true"]::after';
    expect(rule(hide)).toMatch(/opacity: 0/);
    expect(css.indexOf(hide)).toBeGreaterThan(css.indexOf('[data-tip]:focus-visible::after, .toggle:focus-visible .caption'));
    expect(css.indexOf(hide)).toBeGreaterThan(css.indexOf('@media (hover: hover) { [data-tip]:hover::after'));
    // Tapping it again puts it back in the tray: the caption is allowed again.
    selected.click();
    expect(root.querySelector('.tool[data-tool="salt"]')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('U17.3: the side column is a layer above the tutorial slip, and a tool puts its caption under itself, lined up with its left edge', () => {
    const z = (selector: string): number => Number(/z-index: (\d+)/.exec(rule(selector))![1]);
    const coach = Number(/\n\.coach \{[^}]*z-index: (\d+)/.exec(css)![1]);
    const side = /\n\.side \{ position: relative; z-index: (\d+);/.exec(css);
    expect(side, 'the side column is positioned with a z-index').not.toBeNull();
    expect(Number(side![1])).toBeGreaterThan(coach);
    expect(z('.toggle .caption, [data-tip]::after')).toBeGreaterThan(Number(side![1]));
    const rig = testServices();
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'night1' });
    for (const tool of root.querySelectorAll<HTMLElement>('.tool')) expect(tool.dataset.tipPos, tool.dataset.tool).toBe('down start');
    expect(preferredPlace('down start')).toEqual({ vertical: 'down', align: 'start' });
  });

  it('U17.4: a caption that would leave the window flips above or below, or lines up with the other edge, and the stylesheet draws data-tip-fit over data-tip-pos', () => {
    const view = { left: 0, top: 0, right: 375, bottom: 700 };
    const tip = tipSize('Salt, 1 left');
    // Room on every side: the author's place stays.
    const middle = { left: 150, top: 300, right: 214, bottom: 348 };
    expect(placeTip(middle, tip, view, { vertical: 'down', align: 'start' })).toEqual({ vertical: 'down', align: 'start' });
    // No room under the control: it goes above.
    const low = { left: 12, top: 660, right: 76, bottom: 700 };
    expect(placeTip(low, tip, view, { vertical: 'down', align: 'start' }).vertical).toBe('up');
    // No room above: it goes below.
    const high = { left: 12, top: 4, right: 76, bottom: 40 };
    expect(placeTip(high, tip, view, { vertical: 'up', align: 'center' }).vertical).toBe('down');
    // Centred on a control at the left edge it would leave the window: it lines up with the edge.
    const corner = { left: 0, top: 300, right: 40, bottom: 340 };
    expect(placeTip(corner, tip, view, { vertical: 'up', align: 'center' }).align).toBe('start');
    const right = { left: 335, top: 300, right: 375, bottom: 340 };
    expect(placeTip(right, tip, view, { vertical: 'down', align: 'start' }).align).toBe('end');
    // Whatever it picks, the caption is inside the window when any place is.
    for (const target of [middle, low, high, corner, right]) {
      const place = placeTip(target, tip, view, { vertical: 'up', align: 'center' });
      const r = tipRect(target, tip, place);
      expect([r.left >= 0, r.right <= 375, r.top >= 0, r.bottom <= 700], JSON.stringify(target)).toEqual([true, true, true, true]);
    }
    expect(tipRect(middle, tip, { vertical: 'down', align: 'start' }).top).toBe(middle.bottom + TIP_GAP);
    // The stylesheet: the fit wins over the author's position.
    for (const word of ['up', 'down', 'center', 'start', 'end']) expect(css, word).toContain(`[data-tip][data-tip-fit~="${word}"]::after`);
    expect(css.indexOf('[data-tip][data-tip-fit~="down"]::after')).toBeGreaterThan(css.indexOf('[data-tip][data-tip-pos~="end"]::after'));
  });

  it('U17.4: the page sets data-tip-fit when a control is where its caption does not fit, and takes it away when it does', () => {
    document.body.innerHTML = '<div id="app"><button id="b" data-tip="Salt, 1 left" data-tip-pos="down start">x</button><div class="seals"><i id="s" data-tip="2 of 3 seals"></i></div></div>';
    Object.assign(window, { innerWidth: 375, innerHeight: 700 });
    const button = document.getElementById('b')!;
    const seal = document.getElementById('s')!;
    let rect = { left: 12, top: 670, right: 76, bottom: 710, width: 64, height: 40 };
    button.getBoundingClientRect = () => rect as DOMRect;
    seal.getBoundingClientRect = () => rect as DOMRect;
    const stop = installTips(document);
    try {
      button.dispatchEvent(new Event('pointerover', { bubbles: true }));
      expect(button.dataset.tipFit).toBe('up start');
      rect = { left: 12, top: 100, right: 76, bottom: 140, width: 64, height: 40 };
      button.dispatchEvent(new Event('focusin', { bubbles: true }));
      expect(button.dataset.tipFit).toBeUndefined();
      // The seal rows place their captions by their own rules and are left alone.
      rect = { left: 12, top: 670, right: 76, bottom: 710, width: 64, height: 40 };
      seal.dispatchEvent(new Event('pointerover', { bubbles: true }));
      expect(seal.dataset.tipFit).toBeUndefined();
    } finally {
      stop();
    }
  });
});

// ---- the labels on the board ----

function sceneAt(width: number, move?: (world: ReturnType<typeof buildWorld>) => void) {
  const level = LEVELS[1]!;
  const world = buildWorld(level);
  move?.(world);
  const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
  const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width, height: width * 0.8 }) });
  scene.resize(width);
  scene.setWorld(world, { animate: false });
  scene.setNumerals({ wisp: 'I', 'wisp-2': 'II' });
  scene.setChips(new Map(world.actors.map((a) => [a.id, 1])));
  scene.setGirlLabel('girl');
  const record = (phase: 'plan' | 'night' | 'dawn' | 'caught'): Call[] => {
    scene.setPhase(phase, 0);
    canvas.calls.length = 0;
    scene.draw(5000);
    return [...canvas.calls];
  };
  return { record };
}

/** The face and size a text was drawn in: the last `font` that was set before its fillText. */
function fontOf(calls: Call[], text: string): string {
  const at = calls.findIndex((c) => c[0] === 'fillText' && c[1] === text);
  expect(at, text).toBeGreaterThan(-1);
  for (let i = at; i >= 0; i--) if (calls[i]![0] === 'set:font') return String(calls[i]![1]);
  throw new Error(`no font before ${text}`);
}
const px = (font: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(font)![1]);
const MONO = /mono|monospace/i;
const PAPERS = ['#f0c987', '#e8d9b5', '#bfe0d8'];

describe('ui-craft: the labels on the board are paper tags', () => {
  const tag = (tone: 'line' | 'girl' | 'numeral' | 'name', text: string, size = 11, lead?: string): Call[] => {
    const { ctx, calls } = fakeContext();
    drawChip(ctx, { text, lead, X: 60, Y: 60, size, tone });
    return calls;
  };

  it('U18.1: every tag is paper with a soft shadow and ink, and has no stroke or outline', () => {
    for (const [tone, text] of [['line', 'L1'], ['girl', 'L1'], ['numeral', 'II'], ['name', 'girl']] as const) {
      const calls = tag(tone, text);
      expect(calls.some((c) => c[0] === 'stroke' || c[0] === 'set:strokeStyle'), tone).toBe(false);
      expect(calls.some((c) => c[0] === 'set:shadowBlur' && (c[1] as number) > 0), tone).toBe(true);
      const ink = calls.findIndex((c) => c[0] === 'set:fillStyle' && c[1] === TAG_INK);
      expect(ink, tone).toBeGreaterThan(calls.findIndex((c) => c[0] === 'fill'));
      expect(calls.findIndex((c) => c[0] === 'fillText'), tone).toBeGreaterThan(ink);
    }
    for (const paper of PAPERS) expect(ratio(hex(TAG_INK), hex(paper)), paper).toBeGreaterThanOrEqual(4.5);
    // The foot of a tag is a little darker than its top, and the ink still reads on it.
    const darkest = PAPERS.map((p) => hex(p).slice(0, 3).map((v) => Math.round((v as number) * 0.86)));
    for (const [r, g, b] of darkest) expect(ratio(hex(TAG_INK), [r!, g!, b!, 1]), `${r},${g},${b}`).toBeGreaterThanOrEqual(4.5);
  });

  it('U18.2: a word on the canvas (girl, the numerals) is IM Fell English SC and not monospace, at least 12 px even where the base size is small', () => {
    for (const size of [8, 11, 14]) {
      for (const [tone, text] of [['name', 'girl'], ['numeral', 'I'], ['numeral', 'II']] as const) {
        const font = fontOf(tag(tone, text, size), text);
        expect(font, `${tone} ${text} at ${size}`).toContain('IM Fell English SC');
        expect(font).not.toMatch(MONO);
        expect(px(font), `${tone} ${text} at ${size}`).toBeGreaterThanOrEqual(12);
      }
    }
    expect(tagFonts(8).word).toMatch(/^12px "IM Fell English SC"/);
    // In the whole scene at the width of a phone's board: girl, I and II are drawn in the serif.
    const calls = sceneAt(350).record('plan');
    for (const word of ['girl', 'I', 'II']) {
      const font = fontOf(calls, word);
      expect(font, word).toContain('IM Fell English SC');
      expect(font, word).not.toMatch(MONO);
      expect(px(font), word).toBeGreaterThanOrEqual(12);
    }
    // A tag is wide enough for its word.
    const { ctx } = fakeContext();
    expect(chipSize(ctx, 'girl', 8, 'name').w).toBeGreaterThan(24);
  });

  it('U18.3: a figure (L1) stays monospace, at least 10 px, on the same paper tag; a numeral and a figure on one tag are two runs, serif then monospace, with no dot', () => {
    for (const size of [8, 11]) {
      const font = fontOf(tag('line', 'L1', size), 'L1');
      expect(font).toMatch(MONO);
      expect(px(font)).toBeGreaterThanOrEqual(10);
    }
    const merged = tag('line', 'L1', 11, 'II');
    expect(merged.filter((c) => c[0] === 'roundRect')).toHaveLength(1);
    expect(merged.filter((c) => c[0] === 'fillText').map((c) => c[1])).toEqual(['II', 'L1']);
    expect(fontOf(merged, 'II')).toContain('IM Fell English SC');
    expect(fontOf(merged, 'II')).not.toMatch(MONO);
    expect(fontOf(merged, 'L1')).toMatch(MONO);
    const [lead, figure] = merged.filter((c) => c[0] === 'fillText');
    expect(figure![2] as number).toBeGreaterThan(lead![2] as number);
    for (const phase of ['plan', 'night', 'caught'] as const) {
      const text = sceneAt(350, (w) => {
        const bed = w.markers.bed![0]!;
        for (const actor of w.actors) if (actor.kind !== 'girl') actor.pos = { x: bed.x, y: bed.y };
      }).record(phase).filter((c) => c[0] === 'fillText').map((c) => String(c[1]));
      expect(text.join(' '), phase).not.toContain('·');
    }
  });

  it('U18.4: on a phone-sized board the tags still never overlap each other or a face, at the bigger size of a word', () => {
    for (const width of [350, 600]) {
      const { record } = sceneAt(width, (w) => {
        const bed = w.markers.bed![0]!;
        for (const actor of w.actors) if (actor.kind !== 'girl') actor.pos = { x: bed.x, y: bed.y };
      });
      const calls = record('caught');
      const texts = calls.filter((c) => c[0] === 'fillText');
      const leads = texts.filter((c, i) => /^I+$/.test(String(c[1])) && String(texts[i + 1]?.[1]).startsWith('L') && texts[i + 1]![3] === c[3]).length;
      const tags = calls.filter((c) => c[0] === 'roundRect').slice(-(texts.length - leads)).map((c) => ({ x: c[1] as number, y: c[2] as number, w: c[3] as number, h: c[4] as number }));
      expect(tags.length, String(width)).toBeGreaterThanOrEqual(2);
      tags.forEach((a, i) => {
        for (const b of tags.slice(i + 1)) {
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart, `${width}: tags ${i} overlap`).toBe(true);
        }
      });
    }
  });

  it('U18.5: the screenshots of the tile step and Night I are in the manifest, retaken after the tags were drawn as paper', () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '../../../docs/screenshots/manifest.json'), 'utf8')) as { files?: unknown[]; shots?: unknown[] } & Record<string, unknown>;
    const names = JSON.stringify(manifest);
    for (const name of ['first-night-prologue-tile-1280x720.png', 'first-night-prologue-tile-375x812.png', 'midnight-ward-night1-plan-1280x720.png', 'midnight-ward-night1-plan-375x812.png']) expect(names, name).toContain(name);
    const review = readFileSync(join(import.meta.dirname, '../../../.kiro/specs/ui-craft/design.md'), 'utf8');
    expect(review).toContain('### Screenshot review: captions and board tags');
    expect(review).toContain('Is `girl` readable at 375 px');
  });
});
