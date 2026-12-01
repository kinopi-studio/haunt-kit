// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { challengeSeal, inkSeal, sealRow, sealName } from '../src/screens/dom';
import { GLYPH } from '../src/screens/glyphs';
import { SEAL_ICONS } from '../src/screens/icons';
import { seedOf } from '../src/screens/hand';
import { blob, blobPoints, waxSeal } from '../src/screens/wax';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const source = readFileSync(join(import.meta.dirname, '../../../packages/haunt-kit/src/ui/paper/wax.ts'), 'utf8');

describe('parchment: wax seals', () => {
  it('PM4.1: an earned seal is an irregular blob of dark amber wax with a raised rim, and has no gradient and no round disc', () => {
    const svg = waxSeal(7, SEAL_ICONS.survive, 'earned');
    expect(svg).toContain('fill="#6c3f10"');
    expect(svg).toMatch(/fill="#774813" stroke="#4e2c0a"/);
    expect(svg).not.toMatch(/gradient|<circle|<ellipse|filter/);
    // Irregular: the points of the blob are not on one circle.
    const radii = blobPoints(7, 16.5).map((p) => Math.hypot(p.x - 20, p.y - 20));
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(2);
    const [r, g, b] = [0x7a, 0x4a, 0x14];
    expect(r).toBeGreaterThan(g * 1.4);
    expect(g).toBeGreaterThan(b * 2);
  });

  it('PM4.2: the emblem is in relief: a shade down and to the right, a highlight up and to the left, and the face between, with a half rim lit on the upper left only', () => {
    const svg = waxSeal(7, SEAL_ICONS.lean, 'earned');
    const offsets = [...svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\) scale\(\.86\)" color="(#[0-9a-f]{6})"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), colour: m[3]! }));
    expect(offsets).toHaveLength(3);
    const [shade, light, face] = offsets as [typeof offsets[0], typeof offsets[0], typeof offsets[0]];
    expect(shade.x).toBeGreaterThan(face.x);
    expect(shade.y).toBeGreaterThan(face.y);
    expect(light.x).toBeLessThan(face.x);
    expect(light.y).toBeLessThan(face.y);
    expect(shade.colour).toBe('#3a1f08');
    expect(light.colour).toBe('#d9a65c');
    // The lit arc of the rim is on the upper left (angles 190 to 290 in a y-down plane), the dark arc on the lower right.
    expect(source).toMatch(/arc\(outer, 190, 290\)/);
    expect(source).toMatch(/arc\(inner, 10, 110\)/);
  });

  it('PM4.3: each seal has a slightly different blob: the seeds of a night, a kind and a place give different paths, and the same seed the same path', () => {
    const paths = new Set(['night1 survive', 'night1 lean', 'night1 clean', 'night2 survive', 'prologue lean', 'night5 clean'].map((k) => blob(seedOf(`wax ${k}`), 16.5)));
    expect(paths.size).toBe(6);
    expect(blob(5, 16.5)).toBe(blob(5, 16.5));
    const row = sealRow(document, ['survive', 'lean', 'clean'], '', false, 'night1');
    const blobs = [...row.querySelectorAll('.wax-art')].map((s) => s.querySelector('path[fill="#6c3f10"]')!.getAttribute('d'));
    expect(new Set(blobs).size).toBe(3);
    const other = sealRow(document, ['survive', 'lean', 'clean'], '', false, 'night2');
    expect(other.querySelector('.wax-art path[fill="#6c3f10"]')!.getAttribute('d')).not.toBe(blobs[0]);
  });

  it('PM4.4: a seal not earned is a blind impression: a light edge and a dark edge, offset, with no fill, no dash and no ring', () => {
    const svg = waxSeal(9, SEAL_ICONS.clean, 'blind');
    expect(svg).not.toMatch(/stroke-dasharray|fill="#[0-9a-f]{6}"|<circle/);
    expect(svg).toContain('stroke="#fff3d2"');
    expect(svg).toContain('stroke="#3a2814"');
    const shifts = [...svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\)" fill="none"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(shifts).toEqual([[-0.7, -0.7], [0.7, 0.8]]);
    // The deeper impression (a challenge that can be played now) is a stronger one.
    expect(waxSeal(9, GLYPH.challenge, 'open')).toContain('stroke-opacity="0.75"');
    expect(waxSeal(9, GLYPH.challenge, 'blind')).toContain('stroke-opacity="0.5"');
  });

  it('PM4.5: the names and the captions of the seals are kept, and the state is a shape (wax or an outline), not colour alone', () => {
    const row = sealRow(document, ['lean'], '', true, 'night1');
    const items = [...row.querySelectorAll<HTMLElement>('.seal')];
    expect(items.map((i) => i.querySelector('.sr-only')!.textContent)).toEqual(['Survive seal, not earned', 'Lean seal, earned', 'Clean spec seal, not earned']);
    expect(items.map((i) => i.dataset.tip)).toEqual([sealName('survive', false), sealName('lean', true), sealName('clean', false)]);
    expect(row.dataset.tip).toBe('1 of 3 seals');
    expect(row.getAttribute('aria-label')).toBe('Seals');
    expect(items.map((i) => Boolean(i.querySelector('path[fill="#6c3f10"]')))).toEqual([false, true, false]);
    expect(items.every((i) => i.querySelector('.wax')!.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('PM4.6: the challenge seal, the ink seal and the stamp are made the same way, and keep their names', () => {
    const states = ['locked', 'open', 'earned'] as const;
    for (const state of states) {
      const challenge = challengeSeal(document, state, 'Night I', '#/night/night1-challenge');
      const ink = inkSeal(document, state, 'Night V is survived', '#/night/night5-ink');
      for (const seal of [challenge, ink]) {
        expect(seal.querySelector('svg.wax-art'), state).not.toBeNull();
        expect(Boolean(seal.querySelector('path[fill="#6c3f10"]')), state).toBe(state === 'earned');
        expect(seal.getAttribute('aria-label')).toBe(seal.dataset.tip);
      }
    }
    expect(challengeSeal(document, 'earned', 'Night I', '#/a').innerHTML).not.toBe(challengeSeal(document, 'earned', 'Night I', '#/b').innerHTML);
  });

  it('PM4.1: no seal of the stylesheet is a radial-gradient disc, an inset highlight or a uniform circle', () => {
    for (const selector of ['.folio-stamp', '.seal .wax', '.folios .challenge-seal', '.folios .ink-seal', '.seals.small .seal .wax', '.verdict .seal-line .seal-word']) {
      const at = css.indexOf(`\n${selector} {`);
      expect(at, selector).toBeGreaterThan(-1);
      const body = css.slice(at, css.indexOf('}', at));
      expect(body, selector).not.toMatch(/gradient|inset|border-radius: 50%|border:/);
    }
    expect(css).not.toMatch(/\.(seal|folio-stamp|challenge-seal|ink-seal)[^{]*\{[^}]*radial-gradient/);
  });
});
