// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as kit from '../src/index';

const root = join(import.meta.dirname, '../../..');
const paperDir = join(import.meta.dirname, '../src/ui/paper');
const files = readdirSync(paperDir).filter((f) => f.endsWith('.ts'));
const code = (file: string): string => readFileSync(join(paperDir, file), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

describe('parchment-everywhere: the paper layer of the kit', () => {
  it('PE1.1: the painter, the installer, the wax, the quill marks, the icon engine and the generic marks are exported from the kit', () => {
    for (const name of ['paintParchment', 'installParchment', 'waxSeal', 'brush', 'penLoop', 'penArrow', 'wobble', 'drypoint', 'marginLine', 'paperMarks', 'engrave', 'UI_GLYPH', 'InkChoice', 'installPaperTheme', 'routeArrow', 'replayRule']) {
      expect((kit as Record<string, unknown>)[name], name).toBeDefined();
    }
    for (const name of ['back', 'close', 'tick', 'plus', 'minus', 'play', 'pause', 'replay', 'caret', 'quill']) expect(kit.UI_GLYPH[name as kit.UiGlyphName], name).toContain('class="contour"');
  });

  it('PE1.1: Midnight Ward re-exports the kit and keeps only its own pictures', () => {
    for (const [file, expected] of [
      ['render/rng.ts', /export \{[^}]*mulberry32[^}]*\} from 'haunt-kit'/],
      ['render/parchment.ts', /export \{[^}]*paintParchment[^}]*\} from 'haunt-kit'/],
      ['screens/parchment.ts', /export \{[^}]*installParchment[^}]*\} from 'haunt-kit'/],
      ['screens/wax.ts', /export \{[^}]*waxSeal[^}]*\} from 'haunt-kit'/],
    ] as const) {
      const text = readFileSync(join(root, 'apps/midnight-ward/src', file), 'utf8');
      expect(text, file).toMatch(expected);
      expect(text.split('\n').length, `${file} is a shim`).toBeLessThan(12);
    }
    const hand = readFileSync(join(root, 'apps/midnight-ward/src/screens/hand.ts'), 'utf8');
    expect(hand).not.toMatch(/export function (brush|penLoop|penArrow|wobble)/);
  });

  it('PE1.2: the paper layer has no game word, no Math.random, no clock and no DOM global', () => {
    const words = /\b(?:ghosts?|girls?|wisps?|shades?|snuffers?|candles?|salt|bells?|visitors?|fog|jump|dawn|nights?)\b/i;
    for (const file of files) {
      const text = readFileSync(join(paperDir, file), 'utf8');
      if (file !== 'desk.ts') expect(words.exec(text.replace(/\n.*data:image.*/g, ''))?.[0] ?? null, file).toBeNull();
      expect(code(file), file).not.toMatch(/Math\.random|\bDate\b|(?<!win\.)performance\.now|\bwindow\b|\bnavigator\b|localStorage/);
      expect(code(file), file).not.toMatch(/(?<![.\w])document\./);
    }
    for (const file of ['parchment.ts', 'wax.ts', 'quill.ts', 'rng.ts', 'glyphs.ts', 'route.ts']) expect(code(file), file).not.toMatch(/\bdocument\b|\bsetTimeout\b|\bcanvas\b/i);
  });

  it('PE1.3: the same seed gives the same picture (the apps\' own tests check that they install it)', () => {
    const a = kit.paintParchment(kit.parchmentSeed('page', 3), 'page');
    const b = kit.paintParchment(kit.parchmentSeed('page', 3), 'page');
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
  });

  it('PE1.4: the theme is scoped to hk-paper: every rule starts with .hk-paper or sits on :root or on the page that holds it', () => {
    const css = kit.paperThemeCss().replace(/\/\*[\s\S]*?\*\//g, '');
    const top: string[] = [];
    let depth = 0;
    let head = '';
    let at = '';
    for (const ch of css) {
      if (ch === '{') {
        if (depth === 0) at = head.trim();
        else if (depth === 1 && at.startsWith('@media')) top.push(head.trim());
        if (depth === 0 && !at.startsWith('@')) top.push(at);
        depth++;
        head = '';
      } else if (ch === '}') {
        depth--;
        head = '';
      } else if (depth <= 1 || (depth === 2 && at.startsWith('@media'))) head += ch;
    }
    const unscoped = top.filter((s) => s !== '' && !s.startsWith('@') && !/\.hk-paper\b|^:root|^html:has\(\.hk-paper\)|^body:has\(\.hk-paper\)|^\[data-tip\]|^\d+%|^from|^to/.test(s));
    expect(unscoped).toEqual([]);
  });

  it('PE1.4: the theme has the vellum, the marks, the desk and the ink; it installs once and Midnight Ward\'s desk and marks are the same drawings', () => {
    const css = kit.paperThemeCss();
    for (const part of ['--parch-wide-0', '--parch-page-5', '--ink-line:', '--ink-ring-wide:', '--drypoint:', '--margin-line:', '--desk-planks:', '--ink-paper: #2a1d12', '.hk-stamp', '.hk-word', '.hk-ledger', '.hk-ink']) expect(css, part).toContain(part);
    const mw = readFileSync(join(root, 'apps/midnight-ward/src/styles.css'), 'utf8');
    expect(mw).toContain(`--desk-planks: ${kit.DESK_PLANKS};`);
    for (const mark of kit.paperMarks()) expect(mw, mark.slice(0, 24)).toContain(mark);
    const before = document.head.querySelectorAll('style').length;
    void kit.installPaperTheme(document);
    void kit.installPaperTheme(document);
    expect(document.head.querySelectorAll('style').length).toBe(before + 1);
    expect(document.getElementById('hk-paper-theme')).not.toBeNull();
  });

  it('PE1.5: painting a texture still takes under 5 ms (median of the twelve, best of three; 25 ms on a shared runner)', () => {
    const median = (): number => {
      const times = ['wide', 'page'].flatMap((kind) =>
        Array.from({ length: kit.PARCHMENT_VARIANTS }, (_, i) => {
          const t = performance.now();
          kit.paintParchment(kit.parchmentSeed(kind as kit.ParchmentKind, i), kind as kit.ParchmentKind);
          return performance.now() - t;
        }),
      ).sort((a, b) => a - b);
      return times[Math.floor(times.length / 2)]!;
    };
    expect(Math.min(median(), median(), median())).toBeLessThan(process.env.CI ? 25 : 5);
  });
});
