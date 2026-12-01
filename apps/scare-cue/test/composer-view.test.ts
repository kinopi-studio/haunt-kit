// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { registry } from '../src/level';
import { composerOptions } from '../src/composer';
import { LIMIT_TEXT } from '../src/view/composer';
import { testServices } from './fixtures/services';
import { words } from './fixtures/words';

let root: HTMLElement;
let app: ScareCueApp;

beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  app = mountApp(root, testServices().services);
});
afterEach(() => app.destroy());

const q = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const field = (name: string) => words(root).field(name);
const choose = (name: string, value: string) => words(root).choose(name, value);
const options = (name: string) => words(root).options(name);
const insert = () => q<HTMLButtonElement>('.sc-insert').click();
const preset = (id: string) => q<HTMLButtonElement>(`[data-preset="${id}"]`).click();
const lines = (actor: string) => qa(`.hk-spec[data-actor="${actor}"] .hk-txt`).map((n) => n.textContent);

describe('composer view', () => {
  it('C2.1: the keyword, the condition, the prop and the action are ink words of the sentence, and the line is a caret in the margin of the prop\'s page', () => {
    expect(qa('.sc-composer select')).toHaveLength(0);
    expect(qa('.sc-composer .hk-word').map((s) => s.dataset.field)).toEqual(['kw', 'cond', 'actor', 'act']);
    for (const word of qa('.sc-composer .hk-word')) {
      expect(word.tagName).toBe('BUTTON');
      expect(word.getAttribute('aria-label')).toBeTruthy();
      expect(word.getAttribute('aria-haspopup')).toBe('listbox');
    }
    expect(qa('.hk-spec[data-actor="jump-scare"] .hk-slot').map((b) => b.getAttribute('aria-label'))).toEqual(['Insert at line 1', 'Insert at line 2']);
    expect(qa('.hk-spec[data-actor="fog machine"] .hk-slot')).toHaveLength(0);
    expect(q('.sc-composer').getAttribute('aria-label')).toBe('Rule composer');
  });

  it('C2.1: the options are WHEN and IF, always and the registered conditions, the three props and the registered actions', () => {
    const o = composerOptions(registry);
    expect(options('kw')).toEqual([['WHEN', 'WHEN'], ['IF', 'IF']]);
    expect(options('cond')).toEqual(o.conditions.map((c) => [c.value, c.label]));
    expect(options('cond').map((c) => c[1])).toEqual(['always', 'a visitor is near', 'a visitor is adjacent', 'the fog is on', 'the exit light is off']);
    expect(options('actor').map((c) => c[1])).toEqual(['the jump-scare', 'the fog machine', 'the exit light']);
    expect(options('act').map((c) => c[1])).toEqual(['trigger', 'stay still', 'spray fog', 'stop the fog', 'turn off', 'stay on']);
  });

  it('C2.2: always disables the keyword and makes the ubiquitous sentence', () => {
    choose('cond', 'always');
    expect(field('kw').disabled).toBe(true);
    expect(q('.sc-preview').textContent).toBe('THE jump-scare SHALL trigger.');
    choose('cond', 'fog_on');
    expect(field('kw').disabled).toBe(false);
    expect(q('.sc-preview').textContent).toBe('WHEN the fog is on, THE jump-scare SHALL trigger.');
  });

  it('C2.3: the preview is the sentence the kit prints and it follows every dropdown', () => {
    expect(q('.sc-preview').textContent).toBe('WHEN a visitor is near, THE jump-scare SHALL trigger.');
    choose('kw', 'IF');
    expect(q('.sc-preview').textContent).toBe('IF a visitor is near, THEN THE jump-scare SHALL trigger.');
    choose('actor', 'exit light');
    choose('cond', 'fog_on');
    choose('act', 'stay_on');
    expect(q('.sc-preview').textContent).toBe('IF the fog is on, THEN THE exit light SHALL stay on.');
  });

  it('C2.4: the line dropdown offers 1 to n + 1 for the chosen prop and follows the prop and every insert', () => {
    expect(options('at').map((o) => o[1])).toEqual(['1', '2']);
    choose('actor', 'fog machine');
    expect(options('at').map((o) => o[1])).toEqual(['1', '2', '3']);
    insert();
    expect(options('at').map((o) => o[1])).toEqual(['1', '2', '3', '4']);
    choose('actor', 'jump-scare');
    expect(options('at').map((o) => o[1])).toEqual(['1', '2']);
  });

  it('C2.4: when the prop changes to a shorter spec the chosen line stays valid', () => {
    choose('actor', 'fog machine');
    choose('at', '2');
    choose('actor', 'jump-scare');
    expect(field('at').value).toBe('1');
    expect(options('at')).toHaveLength(2);
  });

  it('C2.5: Insert puts the rule at the chosen line, the lines below move down by one, and the book shows it as an added rule with a remove control', () => {
    choose('kw', 'IF');
    choose('cond', 'fog_on');
    choose('actor', 'exit light');
    choose('act', 'stay_on');
    choose('at', '0');
    insert();
    expect(lines('exit light')).toEqual([
      'IF the fog is on, THEN THE exit light SHALL stay on.',
      'WHEN the fog is on, THE exit light SHALL turn off.',
      'THE exit light SHALL stay on.',
    ]);
    const rows = qa('.hk-spec[data-actor="exit light"] .hk-line');
    expect(rows.map((r) => r.classList.contains('hk-origin-card'))).toEqual([true, false, false]);
    expect(rows.map((r) => r.querySelector('.hk-rm') !== null)).toEqual([true, false, false]);
    expect(rows.map((r) => r.querySelector('.hk-ln')!.textContent)).toEqual(['1', '2', '3']);
  });

  it('C2.5: the composer keeps its choices after Insert, so a second rule can be added from the same form', () => {
    choose('actor', 'exit light');
    choose('cond', 'fog_on');
    choose('act', 'stay_on');
    insert();
    expect([field('actor').value, field('cond').value, field('act').value]).toEqual(['exit light', 'fog_on', 'stay_on']);
    choose('at', '2');
    insert();
    expect(lines('exit light')).toHaveLength(4);
  });

  it('C2.5: inserting at the last line appends, and each insert is at the line shown at that moment', () => {
    choose('actor', 'fog machine');
    choose('act', 'stop');
    choose('at', '2');
    insert();
    expect(lines('fog machine').at(-1)).toBe('WHEN a visitor is near, THE fog machine SHALL stop the fog.');
    choose('at', '0');
    choose('act', 'spray');
    insert();
    expect(lines('fog machine')[0]).toBe('WHEN a visitor is near, THE fog machine SHALL spray fog.');
    expect(lines('fog machine')).toHaveLength(4);
  });

  it('C2.6: a rule is removed with the control of its line, and the other added rules keep their rules and order', () => {
    choose('actor', 'exit light');
    choose('act', 'stay_on');
    choose('cond', 'fog_on');
    insert();
    choose('cond', 'visitor_near');
    choose('at', '1');
    insert();
    expect(lines('exit light')).toHaveLength(4);
    q('.hk-spec[data-actor="exit light"] .hk-rm').click();
    expect(lines('exit light')).toEqual([
      'WHEN a visitor is near, THE exit light SHALL stay on.',
      'WHEN the fog is on, THE exit light SHALL turn off.',
      'THE exit light SHALL stay on.',
    ]);
    expect(qa('.hk-rm')).toHaveLength(1);
  });

  it('C2.6: Remove all rules takes every added rule out, and is disabled when there is none', () => {
    const clear = q<HTMLButtonElement>('.sc-clear');
    expect(clear.disabled).toBe(true);
    insert();
    choose('actor', 'exit light');
    insert();
    expect(clear.disabled).toBe(false);
    expect(qa('.hk-rm')).toHaveLength(2);
    clear.click();
    expect(qa('.hk-rm')).toHaveLength(0);
    expect(qa('.hk-spec').map((p) => p.querySelectorAll('.hk-line').length)).toEqual([1, 2, 2]);
    expect(clear.disabled).toBe(true);
  });

  it('C2.6: after a removal the line dropdown stays valid', () => {
    choose('actor', 'jump-scare');
    insert();
    insert();
    choose('at', '2');
    expect(options('at')).toHaveLength(4);
    q('.hk-spec[data-actor="jump-scare"] .hk-rm').click();
    q('.hk-spec[data-actor="jump-scare"] .hk-rm').click();
    expect(options('at')).toHaveLength(2);
    expect(field('at').value).toBe('1');
  });

  it('C2.7: there are three presets, with the sentences and tags of the fixes and the decoy', () => {
    const presets = qa('.sc-preset');
    expect(presets.map((p) => p.dataset.preset)).toEqual(['exit-light-fix', 'jump-scare-fix', 'fog-machine-decoy']);
    expect(presets.map((p) => p.querySelector('.sc-preset-tag')!.textContent)).toEqual(['Fix for the exit light', 'Fix for the jump-scare', 'Fix for the fog machine']);
    expect(presets.map((p) => p.textContent!.replace(p.querySelector('.sc-preset-tag')!.textContent!, ''))).toEqual([
      'IF the fog is on, THEN THE exit light SHALL stay on.',
      'IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.',
      'IF the exit light is off, THEN THE fog machine SHALL stop the fog.',
    ]);
  });

  it('C2.7: a preset fills the dropdowns and sets line 1, and inserts nothing', () => {
    choose('actor', 'fog machine');
    choose('at', '2');
    preset('jump-scare-fix');
    expect([field('actor').value, field('kw').value, field('cond').value, field('act').value, field('at').value]).toEqual(['jump-scare', 'IF', 'visitor_adjacent', 'stay', '0']);
    expect(q('.sc-preview').textContent).toBe('IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.');
    expect(qa('.hk-rm')).toHaveLength(0);
    expect(lines('jump-scare')).toHaveLength(1);
    expect(q('[data-preset="jump-scare-fix"]').getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-preset="exit-light-fix"]').getAttribute('aria-pressed')).toBe('false');
  });

  it('C2.7: the preset then Insert puts the fix at line 1 of its prop', () => {
    preset('exit-light-fix');
    insert();
    expect(lines('exit light')[0]).toBe('IF the fog is on, THEN THE exit light SHALL stay on.');
    expect(lines('exit light')).toHaveLength(3);
  });

  it('C2.7: nothing on the page calls a preset a decoy', () => {
    expect(root.textContent!.toLowerCase()).not.toMatch(/decoy/);
  });

  it('C2.8: with 8 rules Insert is disabled and a message says why, and removing one enables it again', () => {
    for (let i = 0; i < 8; i++) insert();
    expect(qa('.hk-rm')).toHaveLength(8);
    expect(q<HTMLButtonElement>('.sc-insert').disabled).toBe(true);
    expect(q('.sc-limit').hidden).toBe(false);
    expect(q('.sc-limit').textContent).toBe(LIMIT_TEXT);
    insert();
    expect(qa('.hk-rm')).toHaveLength(8);
    q('.hk-rm').click();
    expect(q<HTMLButtonElement>('.sc-insert').disabled).toBe(false);
    expect(q('.sc-limit').hidden).toBe(true);
  });

  it('C2.8: the message is hidden until the limit is reached', () => {
    expect(q('.sc-limit').hidden).toBe(true);
  });
});
