import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { guideStep } from '../src/guide';
import { PROLOGUE } from '../src/levels';
import { freshPlan } from '../src/plan';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
const prologue = PROLOGUE;
const input = (phase: 'plan' | 'night' | 'won' | 'lost', losses = 0) => ({ phase, plan: freshPlan(prologue), selection: null, read: false, losses });

describe('parchment: pages that recede', () => {
  it('PM6.1: with the ledger open the spec pages lie lower in the stack, are desaturated a little and have a softer shadow, and the ledger shades them', () => {
    const page = rules().find((r) => r.selector.endsWith('.play[data-phase="won"] .hk-spec, .play[data-phase="lost"] .hk-spec') && /transform/.test(r.body))!;
    expect(page.body).toMatch(/transform: translateY\(([\d.]+)px\) scale\(\.9\d+\)/);
    expect(Number(/translateY\(([\d.]+)px\)/.exec(page.body)![1])).toBeGreaterThanOrEqual(2);
    const saturation = Number(/saturate\(([\d.]+)\)/.exec(page.body)![1]);
    expect(saturation).toBeLessThan(1);
    expect(saturation, 'a little, not grey').toBeGreaterThan(0.6);
    const ledger = rules().find((r) => r.selector.endsWith('.play[data-phase="won"] .verdict, .play[data-phase="lost"] .verdict'))!;
    expect(ledger.body).toMatch(/drop-shadow\(0 7px 5px rgba\(0, 0, 0, \.42\)\)/);
    expect(ledger.body).toMatch(/z-index: 2/);
    // The ink of the lines is a little paler, by the same saturation, and it is not faded with opacity.
    expect(css).toMatch(/\.play\[data-phase="won"\] \.hk-spec \.hk-line, \.play\[data-phase="lost"\] \.hk-spec \.hk-line \{ filter: saturate\(\.7\); \}/);
    expect(page.body).not.toMatch(/opacity/);
  });

  it('PM6.1: nothing grey lies over the spec pages: no pseudo-element, veil or rgba(grey) background is set on the book or its pages', () => {
    for (const { selector, body } of rules()) {
      if (!/\.hk-spec|\.book|\.side/.test(selector)) continue;
      for (const m of body.matchAll(/background(?:-color)?: [^;]*rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/g)) {
        const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
        const grey = Math.max(r, g, b) - Math.min(r, g, b) < 12 && r > 40 && r < 215;
        expect(grey, `${selector}: ${m[0]}`).toBe(false);
      }
      if (!/\.pulse/.test(selector)) expect(selector, selector).not.toMatch(/\.hk-spec::before/);
    }
    // The only layer that may sit over the book is the scroll cue, which fades to the ink of the desk and only while the book scrolls.
    expect(css).toMatch(/\.side \.book\[data-more="true"\]::after/);
    expect(css).not.toMatch(/\.hk-spec[^{]*\{[^}]*(mix-blend-mode|backdrop-filter)/);
  });

  it('PM6.2: the steps that point at the ledger (lost, lost again, dawn) draw no veil; the others keep theirs', () => {
    expect(guideStep(prologue, input('lost', 1))).toMatchObject({ id: 'lost', spot: 'verdict', dim: false });
    expect(guideStep(prologue, input('lost', 2))).toMatchObject({ id: 'lost-again', spot: 'verdict', dim: false });
    expect(guideStep(prologue, input('won', 1))).toMatchObject({ id: 'dawn', spot: 'verdict', dim: false });
    expect(guideStep(prologue, input('plan'))).toMatchObject({ id: 'spec', dim: true });
    expect(guideStep(prologue, input('night'))).toMatchObject({ id: 'watch', dim: false });
  });

  it('PM6.2: the veil of a step that keeps one is a warm brown-black, at most 0.6 opaque, and not a neutral grey', () => {
    const m = /\.guide-veil \{ fill: rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(css)!;
    const [r, g, b, a] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    expect(r).toBeGreaterThan(b + 6);
    expect(Math.max(r, g, b)).toBeLessThan(40);
    expect(a).toBeLessThanOrEqual(0.6);
  });

  it('PM6.1: under reduced motion the pages are at their lower place at once, with no transition', () => {
    const calm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(calm).toContain('.play[data-phase="won"] .hk-spec, .play[data-phase="lost"] .hk-spec { transition: none; }');
  });
});
