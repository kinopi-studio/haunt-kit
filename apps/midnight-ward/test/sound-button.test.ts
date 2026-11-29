// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { Sfx } from '../src/audio';
import { createServices } from '../src/app';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { SOUND_ICON, muteButton, soundText } from '../src/screens/dom';
import { safeStorage } from '../src/storage';
import { MemoryStorage, stubFx, stubScene, testServices } from './fixtures/services';

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});

const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('button.mute')];

describe('the sound button', () => {
  it('P4.1: it shows an icon and the words Sound: on, with aria-pressed true, while the sound is on', () => {
    const { services } = testServices();
    const { button } = muteButton(document, services);
    expect(button.textContent).toBe('Sound: on');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('svg')).not.toBeNull();
    expect((button.querySelector('.icon') as HTMLElement).dataset.state).toBe('on');
  });

  it('P4.1: it shows Sound: off with aria-pressed false and a different icon when muted', () => {
    const { services } = testServices();
    services.setMuted(true);
    const { button } = muteButton(document, services);
    expect(button.textContent).toBe('Sound: off');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect((button.querySelector('.icon') as HTMLElement).dataset.state).toBe('off');
    expect(SOUND_ICON.off).not.toBe(SOUND_ICON.on);
    expect(soundText(true)).toBe('Sound: off');
    expect(soundText(false)).toBe('Sound: on');
  });

  it('P4.1: the accessible name is the visible text: the icon is hidden and there is no other label', () => {
    const { services } = testServices();
    const { button } = muteButton(document, services);
    expect(button.hasAttribute('aria-label')).toBe(false);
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
      expect(b.textContent).toBe('Sound: off');
      expect(b.getAttribute('aria-pressed')).toBe('false');
      expect((b.querySelector('.icon') as HTMLElement).dataset.state).toBe('off');
      expect(b.querySelectorAll('svg path')).toHaveLength(2);
    }
    other.button.click();
    for (const b of [title!, other.button]) {
      expect(b.textContent).toBe('Sound: on');
      expect(b.getAttribute('aria-pressed')).toBe('true');
    }
  });

  it('P4.1: the play screen has the same button', () => {
    const { services } = testServices();
    mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' });
    const [button] = buttons();
    expect(buttons()).toHaveLength(1);
    expect(button!.textContent).toBe('Sound: on');
    button!.click();
    expect(button!.textContent).toBe('Sound: off');
  });

  it('P4.2: the setting is written to localStorage and the next visit starts with it', () => {
    const storage = new MemoryStorage();
    const first = testServices({ storage });
    const { button } = muteButton(document, first.services);
    button.click();
    expect(storage.data.get('mw.muted')).toBe('1');
    const second = testServices({ storage });
    expect(second.sfx.muted).toBe(true);
    expect(muteButton(document, second.services).button.textContent).toBe('Sound: off');
    muteButton(document, second.services).button.click();
    expect(storage.data.get('mw.muted')).toBe('0');
  });

  it('P4.2: a first visit with nothing stored starts with the sound on', () => {
    const { services } = testServices();
    expect(muteButton(document, services).button.textContent).toBe('Sound: on');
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
      expect(button.textContent).toBe('Sound: off');
      expect(storage.getItem('mw.muted')).toBe('1');
      button.click();
      expect(button.textContent).toBe('Sound: on');
    }
  });
});
