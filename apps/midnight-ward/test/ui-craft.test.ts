// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appendNumbered, numbered } from '../src/screens/dom';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const css = read('apps/midnight-ward/src/styles.css');

describe('ui-craft: shared pieces', () => {
  it('U1.7: the page loads IM Fell English SC, and the label font falls back to the reading font', () => {
    expect(read('apps/midnight-ward/index.html')).toContain('family=IM+Fell+English+SC');
    expect(css).toContain('--font-label: "IM Fell English SC", var(--font-rule);');
  });

  it('U1.1: numbered() puts each figure in a .num span and keeps the sentence as textContent', () => {
    const p = numbered(document, 'p', 'line', '10 of 1,599 possible setups survive');
    expect(p.textContent).toBe('10 of 1,599 possible setups survive');
    expect([...p.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(['10', '1,599']);
    const q = document.createElement('p');
    appendNumbered(q, 'no figures here');
    expect(q.querySelector('.num')).toBeNull();
    expect(q.textContent).toBe('no figures here');
  });

  it('U6.2: the spacing scale is 4, 8, 16 and 32 px', () => {
    expect(css).toMatch(/--s1: 4px; --s2: 8px; --s3: 16px; --s4: 32px;/);
  });

  it('U5.2: an ink button has no border and no plate at rest, grows an underline on hover and focus, and keeps the amber ring', () => {
    const block = css.slice(css.indexOf('\n.ink {'), css.indexOf('}', css.indexOf('\n.ink {')));
    expect(block).toMatch(/border: 0/);
    expect(block).toMatch(/background-size: 0 1px/);
    expect(css).toMatch(/\.ink:hover:not\(:disabled\), \.ink:focus-visible \{ background-size: calc\(100% - 12px\) 1px/);
    expect(css).toMatch(/button:focus-visible, a:focus-visible[^{]*\{ outline: 2px solid var\(--amber\); outline-offset: 2px/);
  });

  it('U5.3: pressing an ink button darkens the ink and moves it 1 px down', () => {
    expect(css).toMatch(/\.ink:active:not\(:disabled\) \{ color: var\(--ink-quiet\); transform: translateY\(1px\)/);
  });
});

describe('ui-craft: settings are glyph toggles', () => {
  const block = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };

  it('U3.1: a toggle has no border and no background at rest, a glyph of 22 px in a target of 40 px (44 px for a coarse pointer)', () => {
    const toggle = block('.toggle');
    expect(toggle).toMatch(/background: none; border: 0/);
    expect(toggle).toMatch(/width: 40px; height: 40px/);
    expect(css).toMatch(/\.toggle \.icon, \.toggle \.icon svg \{[^}]*width: 22px; height: 22px/);
    expect(css).toMatch(/@media \(pointer: coarse\) \{[^@]*\.toggle \{ width: 44px; height: 44px; \}/);
  });

  it('U3.4: the caption shows on hover and on keyboard focus, is out of the layout and does not take clicks', () => {
    const caption = block('.toggle .caption');
    expect(caption).toMatch(/position: absolute/);
    expect(caption).toMatch(/pointer-events: none/);
    expect(caption).toMatch(/font-style: italic/);
    expect(caption).not.toMatch(/font-family: var\(--font-mono\)/);
    expect(css).toContain('.toggle:hover .caption, .toggle:focus-visible .caption { opacity: 1;');
  });

  it('U3.1: on the title the two toggles are in the top right corner and not among the menu words', () => {
    expect(block('.corner')).toMatch(/position: absolute; top: var\(--s3\); right:/);
  });
});
