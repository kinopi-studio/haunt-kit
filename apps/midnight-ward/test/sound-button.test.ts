// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { Sfx } from '../src/audio';
import { createServices } from '../src/app';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { SOUND_ICON, muteButton, soundText } from '../src/screens/dom';
import { safeStorage } from '../src/storage';
import { MemoryStorage, stateOf, stubFx, stubScene, testServices } from './fixtures/services';

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});

const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('button.mute')];

describe('the sound button', () => {
  it('P4.1: it is a glyph named Sound, with aria-pressed true and a caption that says sound on, while the sound is on', () => {
    const { services } = testServices();
    const { button } = muteButton(document, services);
    expect(stateOf(button)).toBe('Sound on');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('svg')).not.toBeNull();
    expect((button.querySelector('.icon') as HTMLElement).dataset.state).toBe('on');
    expect(button.querySelector('.caption')!.textContent).toBe('sound on');
  });

  it('P4.1: it is named Sound with aria-pressed false, a different glyph and the caption sound off when muted', () => {
    const { services } = testServices();
    services.setMuted(true);
    const { button } = muteButton(document, services);
    expect(stateOf(button)).toBe('Sound off');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect((button.querySelector('.icon') as HTMLElement).dataset.state).toBe('off');
    expect(SOUND_ICON.off).not.toBe(SOUND_ICON.on);
    expect(button.querySelector('.caption')!.textContent).toBe('sound off');
    expect(soundText(true)).toBe('sound off');
    expect(soundText(false)).toBe('sound on');
  });

  it('P4.1: the accessible name is Sound in every state: the glyph and the caption are hidden from assistive technology', () => {
    const { services } = testServices();
    const { button } = muteButton(document, services);
    expect(button.getAttribute('aria-label')).toBe('Sound');
    services.setMuted(true);
    expect(button.getAttribute('aria-label')).toBe('Sound');
    expect(button.querySelector('.caption')!.getAttribute('aria-hidden')).toBe('true');
    expect(button.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(button.querySelector('.icon')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('P4.1: a click changes the text, the icon and aria-pressed at once, and so does a change made by another button', () => {
    const { services } = testServices();
    mountTitle(root, services, () => {}, { screen: 'title' });
    const [title] = buttons();
    const other = muteButton(document, services);
    root.append(other.button);
    title!.click();
    for (const b of [title!, other.button]) {
      expect(stateOf(b)).toBe('Sound off');
      expect(b.getAttribute('aria-pressed')).toBe('false');
      expect((b.querySelector('.icon') as HTMLElement).dataset.state).toBe('off');
      expect(b.querySelectorAll('svg path.cross'), 'crossed through in ink').toHaveLength(1);
    }
    other.button.click();
    for (const b of [title!, other.button]) {
      expect(stateOf(b)).toBe('Sound on');
      expect(b.getAttribute('aria-pressed')).toBe('true');
    }
  });

  it('P4.1: the play screen has the same button', () => {
    const { services } = testServices();
    mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' });
    const [button] = buttons();
    expect(buttons()).toHaveLength(1);
    expect(stateOf(button!)).toBe('Sound on');
    button!.click();
    expect(stateOf(button!)).toBe('Sound off');
  });

  it('P4.2: the setting is written to localStorage and the next visit starts with it', () => {
    const storage = new MemoryStorage();
    const first = testServices({ storage });
    const { button } = muteButton(document, first.services);
    button.click();
    expect(storage.data.get('mw.muted')).toBe('1');
    const second = testServices({ storage });
    expect(second.sfx.muted).toBe(true);
    expect(stateOf(muteButton(document, second.services).button)).toBe('Sound off');
    muteButton(document, second.services).button.click();
    expect(storage.data.get('mw.muted')).toBe('0');
  });

  it('P4.2: a first visit with nothing stored starts with the sound on', () => {
    const { services } = testServices();
    expect(stateOf(muteButton(document, services).button)).toBe('Sound on');
  });

  it('P4.2: a localStorage that throws, or none at all, does not break the button', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    for (const find of [() => throwing, () => null, () => undefined]) {
      const storage = safeStorage(find);
      const sfx = new Sfx(() => null, false);
      const services = createServices({ storage, sfx, makeFx: () => stubFx(() => false), makeScene: () => stubScene() });
      const { button } = muteButton(document, services);
      expect(() => button.click()).not.toThrow();
      expect(stateOf(button)).toBe('Sound off');
      expect(storage.getItem('mw.muted')).toBe('1');
      button.click();
      expect(stateOf(button)).toBe('Sound on');
    }
  });
});
