import { describe, expect, it } from 'vitest';
import { SPEC_BOOK_CSS } from '../src/index';

/** The declarations of the first rule whose selector is exactly `selector`. */
const rule = (selector: string): string => {
  const at = SPEC_BOOK_CSS.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return SPEC_BOOK_CSS.slice(at, SPEC_BOOK_CSS.indexOf('}', at));
};

describe('object-ui: the theming hooks of the open line of a spec page', () => {
  it('O4.3: the slot reads its border, its fill and its fill as a drag target from --hk-slot-border, --hk-slot-bg and --hk-slot-bg-hot', () => {
    expect(rule('.hk-slot')).toContain('border: var(--hk-slot-border,');
    expect(rule('.hk-slot')).toContain('background: var(--hk-slot-bg,');
    expect(rule('.hk-slot:hover, .hk-slot.hk-hot')).toContain('background: var(--hk-slot-bg-hot,');
  });

  it('O4.3: each hook has the value the slot had before as its default (the dashed amber box that Scare Cue shows)', () => {
    expect(SPEC_BOOK_CSS).toContain('var(--hk-slot-border, 1px dashed #a0703a)');
    expect(SPEC_BOOK_CSS).toContain('var(--hk-slot-bg, rgba(242, 165, 65, .12))');
    expect(SPEC_BOOK_CSS).toContain('var(--hk-slot-bg-hot, rgba(242, 165, 65, .42))');
    const resolve = (css: string): string => {
      let out = css;
      for (let i = 0; i < 6; i++) out = out.replace(/var\(--hk-[a-z-]+, ((?:[^()]|\([^()]*\))*)\)/g, '$1');
      return out;
    };
    expect(resolve(rule('.hk-slot'))).toContain('border: 1px dashed #a0703a; background: rgba(242, 165, 65, .12); color: #7a4a10;');
    expect(resolve(rule('.hk-slot:hover, .hk-slot.hk-hot'))).toContain('background: rgba(242, 165, 65, .42); border-style: solid;');
  });
});
