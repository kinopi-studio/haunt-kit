import { describe, expect, it } from 'vitest';
import { SPEC_BOOK_CSS } from '../src/index';

const MONO = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, monospace';

/** The declarations of the first rule whose selector is exactly `selector`. */
const rule = (selector: string): string => {
  const at = SPEC_BOOK_CSS.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return SPEC_BOOK_CSS.slice(at, SPEC_BOOK_CSS.indexOf('}', at));
};

describe('ui-craft: the theming hooks of the spec book and the replay bar', () => {
  it('U9.1: the labels read their font, case, tracking, size and style from --hk-* variables', () => {
    const head = rule('.hk-head');
    for (const name of ['label-font', 'label-case', 'label-track', 'label-size', 'label-style']) expect(head, name).toContain(`var(--hk-${name},`);
    expect(rule('.hk-slot')).toContain('var(--hk-label-font,');
    expect(rule('.hk-note-hint')).toContain('var(--hk-note-font,');
    expect(rule('.hk-replay')).toContain('var(--hk-ui-font,');
  });

  it('U9.1: each hook has the value the book used before as its default (uppercase monospace labels, as Scare Cue shows them)', () => {
    expect(SPEC_BOOK_CSS).toContain(`var(--hk-label-font, var(--hk-font-mono, ${MONO}))`);
    expect(SPEC_BOOK_CSS).toContain('var(--hk-label-case, uppercase)');
    expect(SPEC_BOOK_CSS).toContain('var(--hk-label-track, .14em)');
    expect(rule('.hk-slot')).toContain('var(--hk-label-track, .08em)');
    expect(SPEC_BOOK_CSS).toContain('var(--hk-label-size, 11px)');
    expect(SPEC_BOOK_CSS).toContain('var(--hk-label-style, normal)');
    expect(SPEC_BOOK_CSS).toContain(`var(--hk-note-font, var(--hk-font-mono, ${MONO}))`);
    expect(SPEC_BOOK_CSS).toContain(`var(--hk-ui-font, var(--hk-font-mono, ${MONO}))`);
  });

  it('U9.2: with every variable replaced by its default the head, slot, note and replay rules are the ones of the commit before the hooks', () => {
    // Resolve each var(--hk-x, fallback) to its fallback, the way a browser does when the variable is not set.
    const resolve = (css: string): string => {
      let out = css;
      for (let i = 0; i < 6; i++) out = out.replace(/var\(--hk-[a-z-]+, ((?:[^()]|\([^()]*\))*)\)/g, '$1');
      return out;
    };
    expect(resolve(rule('.hk-head'))).toContain(`font-family: ${MONO}; font-weight: 500; font-size: 11px; font-style: normal; letter-spacing: .14em; text-transform: uppercase;`);
    expect(resolve(rule('.hk-slot'))).toContain(`font-family: ${MONO}; font-size: 11px; font-style: normal; letter-spacing: .08em; text-transform: uppercase;`);
    expect(resolve(rule('.hk-note-hint'))).toContain(`font-family: ${MONO}; font-style: normal; font-size: 11px;`);
    expect(resolve(rule('.hk-replay'))).toContain(`font-family: ${MONO};`);
  });
});
