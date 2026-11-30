// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { Sfx } from '../src/audio';
import { createServices } from '../src/app';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { MUSIC_ICON, musicButton, musicText, muteButton } from '../src/screens/dom';
import { Progress, safeStorage } from '../src/storage';
import { MemoryStorage, stateOf, stubFx, stubScene, testServices } from './fixtures/services';
import { fakeAudio, param } from './fixtures/fake-audio';

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});

const music = () => [...root.querySelectorAll<HTMLButtonElement>('button.music')];
const sound = () => [...root.querySelectorAll<HTMLButtonElement>('button.mute')];

describe('the Sound toggle', () => {
  it('S5.1 - it keeps its text, its aria-pressed and its key in localStorage, and Music is a separate key', () => {
    const { services, storage } = testServices();
    const { button } = muteButton(document, services);
    expect([stateOf(button), button.getAttribute('aria-pressed')]).toEqual(['Sound on', 'true']);
    button.click();
    expect([stateOf(button), button.getAttribute('aria-pressed')]).toEqual(['Sound off', 'false']);
    expect(storage.data.get('mw.muted')).toBe('1');
    expect(storage.data.has('mw.music')).toBe(false);
    expect(testServices({ storage }).sfx.muted).toBe(true);
  });
});

describe('the Music toggle', () => {
  it('S5.2 - it is a glyph named Music, with aria-pressed true and the caption music on, and with aria-pressed false, another glyph and the caption music off', () => {
    const { services } = testServices();
    const { button } = musicButton(document, services);
    expect(stateOf(button)).toBe('Music on');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('svg')).not.toBeNull();
    services.setMusicMuted(true);
    expect(stateOf(button)).toBe('Music off');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect((button.querySelector('.icon') as HTMLElement).dataset.state).toBe('off');
    expect(MUSIC_ICON.on).not.toBe(MUSIC_ICON.off);
    expect(musicText(true)).toBe('music off');
    expect(button.querySelector('.caption')!.textContent).toBe('music off');
    expect(button.querySelector('svg path.cross')).not.toBeNull();
    services.setMusicMuted(false);
    expect(button.querySelector('svg path.cross')).toBeNull();
    expect(button.getAttribute('aria-label')).toBe('Music');
    expect(button.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('S5.2 - it is next to the Sound toggle on the title, the level select and the play screen', () => {
    for (const mount of [
      (services: ReturnType<typeof testServices>['services']) => mountTitle(root, services, () => {}, { screen: 'title' }),
      (services: ReturnType<typeof testServices>['services']) => mountLevels(root, services, () => {}, { screen: 'nights' }),
      (services: ReturnType<typeof testServices>['services']) => mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' }),
    ]) {
      root.replaceChildren();
      const { services } = testServices();
      mount(services);
      expect(sound()).toHaveLength(1);
      expect(music()).toHaveLength(1);
      expect(sound()[0]!.nextElementSibling).toBe(music()[0]);
      expect(sound()[0]!.parentElement).toBe(music()[0]!.parentElement);
      expect(sound()[0]!.getAttribute('aria-pressed')).toBe('true');
      expect(music()[0]!.getAttribute('aria-pressed')).toBe('true');
    }
  });

  it('S5.2 - a click flips the setting on every music button at once, and the sound setting stays as it was', () => {
    const { services, sfx } = testServices();
    mountTitle(root, services, () => {}, { screen: 'title' });
    const [title] = music();
    const other = musicButton(document, services);
    root.append(other.button);
    title!.click();
    for (const b of [title!, other.button]) {
      expect(stateOf(b)).toBe('Music off');
      expect(b.getAttribute('aria-pressed')).toBe('false');
    }
    expect(sfx.musicMuted).toBe(true);
    expect(sfx.muted).toBe(false);
    expect(sound()[0]!.getAttribute('aria-pressed')).toBe('true');
    other.button.click();
    expect(stateOf(title!)).toBe('Music on');
    expect(sfx.musicMuted).toBe(false);
  });

  it('S5.2 - the Sound toggle does not change the music setting', () => {
    const { services, sfx } = testServices();
    const m = musicButton(document, services);
    const s = muteButton(document, services);
    s.button.click();
    expect(sfx.muted).toBe(true);
    expect(stateOf(m.button)).toBe('Music on');
    expect(sfx.musicMuted).toBe(false);
  });

  it('S5.2 - while the sound is off the music button still changes and remembers its setting', () => {
    const { services, sfx, storage } = testServices();
    services.setMuted(true);
    const { button } = musicButton(document, services);
    button.click();
    expect(stateOf(button)).toBe('Music off');
    expect(sfx.musicMuted).toBe(true);
    expect(storage.data.get('mw.music')).toBe('0');
    expect(storage.data.get('mw.muted')).toBe('1');
  });

  it('S5.2 - it is kept in localStorage under its own key, and the next visit starts with it; a first visit has music', () => {
    const storage = new MemoryStorage();
    expect(testServices({ storage }).sfx.musicMuted).toBe(false);
    const first = testServices({ storage });
    first.services.setMusicMuted(true);
    expect(storage.data.get('mw.music')).toBe('0');
    const second = createServices({ storage, makeFx: () => stubFx(() => false), makeScene: () => stubScene() });
    expect(second.sfx.musicMuted).toBe(true);
    expect(stateOf(musicButton(document, second).button)).toBe('Music off');
    second.setMusicMuted(false);
    expect(storage.data.get('mw.music')).toBe('1');
    expect(new Progress(storage).musicMuted()).toBe(false);
  });

  it('S5.2 - a storage that throws, or none at all, does not break the button, and a stored word that is not 0 means on', () => {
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
      const services = createServices({ storage, sfx: new Sfx(() => null, false), makeFx: () => stubFx(() => false), makeScene: () => stubScene() });
      const { button } = musicButton(document, services);
      expect(() => button.click()).not.toThrow();
      expect(stateOf(button)).toBe('Music off');
      expect(storage.getItem('mw.music')).toBe('0');
      button.click();
      expect(stateOf(button)).toBe('Music on');
    }
    const backing = new MemoryStorage();
    backing.setItem('mw.music', 'maybe');
    expect(new Progress(backing).musicMuted()).toBe(false);
  });

  it('S5.3 - a click on the music button creates the audio context', () => {
    const made = fakeAudio();
    const storage = new MemoryStorage();
    const sfx = new Sfx(made.factory, false, { timers: null });
    const services = createServices({ storage, sfx, makeFx: () => stubFx(() => false), makeScene: () => stubScene() });
    const { button } = musicButton(document, services);
    expect(made.state.created).toBe(0);
    button.click();
    expect(made.state.created).toBe(1);
  });

  it('S1.5 - a click takes the music bus to 0 and back, and the ambience bus is untouched', () => {
    const made = fakeAudio();
    const sfx = new Sfx(made.factory, false, { timers: null });
    const services = createServices({ storage: new MemoryStorage(), sfx, makeFx: () => stubFx(() => false), makeScene: () => stubScene() });
    const { button } = musicButton(document, services);
    button.click();
    expect(param(sfx.mixer!.music, 'gain').valueAt(made.ctx.currentTime + 0.5)).toBeLessThan(0.001);
    expect(param(sfx.mixer!.ambience, 'gain').events).toHaveLength(0);
    button.click();
    expect(param(sfx.mixer!.music, 'gain').valueAt(made.ctx.currentTime + 0.5)).toBeGreaterThan(0.5);
  });
});
