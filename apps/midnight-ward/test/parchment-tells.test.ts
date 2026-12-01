import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const here = import.meta.dirname;
const css = readFileSync(join(here, '../src/styles.css'), 'utf8');
const sources = (dir: string): string[] => readdirSync(join(here, '../src', dir)).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(here, '../src', dir, f), 'utf8'));
const screens = sources('screens');
const stripComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const rules = (): { selector: string; body: string }[] => [...stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));

/** The selectors of every paper surface of Midnight Ward. */
const PAPER = /(^|[\s,])(\.slip|\.card|\.verdict|\.folio|\.idea|\.journal-page|\.draw-ledger|\.note|\.hint|\.coach|\.whisper|\.ink-slip|\.draw-link|\.play \.hk-spec|\.bell-label|\.room-grid|\[data-tip\]|\.toggle \.caption)(?![\w-])/;

describe('parchment: the tells cannot come back', () => {
  it('PM9.1: no notebook ruling: no repeating-linear-gradient in the stylesheet or in a screen, and no paper has horizontal lines of its own but the ledger', () => {
    expect(stripComments(css)).not.toContain('repeating-linear-gradient');
    for (const source of screens) expect(stripComments(source)).not.toContain('repeating-linear-gradient');
    for (const { selector, body } of rules()) {
      if (!PAPER.test(selector)) continue;
      if (/^\.(verdict|draw-ledger)::before/.test(selector.split(',')[0]!.trim())) continue;
      expect(body, selector).not.toMatch(/linear-gradient\([^)]*(to bottom|180deg)[^)]*\d+px/);
    }
  });

  it('PM9.1: no zig-zag torn edge: no paper is clipped by a polygon, and the hand makes no edge', () => {
    for (const { selector, body } of rules()) if (PAPER.test(selector)) expect(body, selector).not.toMatch(/clip-path:\s*(polygon|var\(--edge)/);
    expect(css).not.toMatch(/--edge-\d|--edge:/);
    expect(screens.join('\n')).not.toMatch(/clip-path:\s*polygon|export function edge\(/);
  });

  it('PM9.1: no glossy round seal: no radial-gradient, inset highlight or uniform circle on a seal, a stamp or the wax', () => {
    for (const { selector, body } of rules()) {
      if (!/seal|stamp|wax/.test(selector)) continue;
      expect(body, selector).not.toMatch(/radial-gradient|box-shadow:[^;]*inset|border-radius:\s*50%|border-radius:\s*[\d.]+(px|%)\s*;/);
    }
    for (const file of ['wax.ts', 'dom.ts', 'levels.ts', 'ending.ts']) {
      expect(stripComments(readFileSync(join(here, '../src/screens', file), 'utf8')), file).not.toMatch(/radial-gradient|<circle|<ellipse/);
    }
  });

  it('PM9.1: no white or doubled outline on the guide: no box-shadow, no white stroke, no under-stroke and one loop', () => {
    for (const { selector, body } of rules()) {
      if (!/guide|pulse/.test(selector)) continue;
      expect(body, selector).not.toMatch(/box-shadow|outline: [^;]*#fff|stroke: (#fff|white|#f3e6c4)|drop-shadow/);
    }
    const spot = stripComments(readFileSync(join(here, '../src/screens/spotlight.ts'), 'utf8'));
    expect(spot).not.toMatch(/under|penCircle|loops/);
    expect((spot.match(/class="pen"/g) ?? []).length).toBe(1);
  });

  it('PM9.1: no marker-blob underline: an underline is at most 5 px high, in the stylesheet and in the brush that draws it', () => {
    const stroke = rules().find((r) => r.selector === '.page-action .stroke')!;
    expect(Number(/height: (\d+)px/.exec(stroke.body)![1])).toBeLessThanOrEqual(5);
    const dom = stripComments(readFileSync(join(here, '../src/screens/dom.ts'), 'utf8'));
    const brushes = [...dom.matchAll(/brush\(seedOf\([^)]*\), (\d+), (\d+), ([\d.]+)\)/g)];
    expect(brushes.length).toBeGreaterThan(0);
    for (const m of brushes) expect(Number(m[2]), m[0]).toBeLessThanOrEqual(5);
    for (const { selector, body } of rules()) if (/\.ink::before|hk-replay button::before/.test(selector)) expect(Number(/height: (\d+)px/.exec(body)?.[1] ?? 0), selector).toBeLessThanOrEqual(6);
  });

  it('PM9.1: no flat grey overlay: no rule lays a grey rgba over the spec pages, the book or the ledger, and the veil is warm', () => {
    for (const { selector, body } of rules()) {
      if (!/hk-spec|\.book|\.verdict|\.guide-veil/.test(selector)) continue;
      for (const m of body.matchAll(/(?:background(?:-color)?|fill): [^;]*rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/g)) {
        const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
        expect(Math.max(r, g, b) - Math.min(r, g, b) < 12 && r > 40 && r < 215, `${selector}: ${m[0]}`).toBe(false);
      }
    }
    expect(css).toMatch(/\.guide-veil \{ fill: rgba\(18, 11, 6, \.52\); \}/);
  });

  it('PM8.2: the engine, the solver, the levels and the sound are not touched: they do not mention the parchment, and git shows no change since the spec began', () => {
    const root = join(here, '../../..');
    for (const dir of ['grammar', 'world', 'engine', 'solver', 'trace']) {
      for (const file of readdirSync(join(root, 'packages/haunt-kit/src', dir)).filter((f) => f.endsWith('.ts'))) {
        expect(readFileSync(join(root, 'packages/haunt-kit/src', dir, file), 'utf8'), `${dir}/${file}`).not.toMatch(/parchment|wax|quill/i);
      }
    }
    let changed: string[] | null = null;
    try {
      changed = execFileSync('git', ['diff', '--name-only', 'ec221a0', '--', 'packages/haunt-kit/src/grammar', 'packages/haunt-kit/src/world', 'packages/haunt-kit/src/engine', 'packages/haunt-kit/src/solver', 'packages/haunt-kit/src/trace', 'apps/midnight-ward/src/levels.ts', 'apps/midnight-ward/src/levels-ink.ts', 'apps/midnight-ward/src/levels-challenges.ts', 'apps/midnight-ward/src/sound', 'apps/midnight-ward/src/audio.ts', 'apps/midnight-ward/specs', 'packages/haunt-kit/src/ui'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
    } catch {
      changed = null; // no git here, or the commit is not in this clone: the static check above stands
    }
    if (changed) expect(changed).toEqual([]);
  });

  it('PM8.1: Scare Cue and Spec Lint keep their looks: their sources do not use the parchment variables or its installer', () => {
    const root = join(here, '../../..');
    for (const dir of ['apps/scare-cue/src', 'apps/spec-lint/src']) {
      const files = readdirSync(join(root, dir), { recursive: true }).map(String).filter((f) => /\.(ts|css)$/.test(f));
      for (const file of files) expect(readFileSync(join(root, dir, file), 'utf8'), `${dir}/${file}`).not.toMatch(/--parch-|data-parchment|installParchment|--tex\b/);
    }
  });
});
