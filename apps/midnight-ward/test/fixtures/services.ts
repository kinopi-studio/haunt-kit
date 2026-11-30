import { Sfx } from '../../src/audio';
import { createServices } from '../../src/app';
import type { FxApi, Services, TitleApi } from '../../src/app';
import type { SceneApi } from '../../src/render/scene';
import type { StorageLike } from '../../src/storage';

export class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

export interface StubScene extends SceneApi {
  calls: [string, ...unknown[]][];
  started: boolean;
  hitResult: ReturnType<SceneApi['hit']>;
}

/** A scene that records what the screens tell it and draws nothing. */
export function stubScene(): StubScene {
  const calls: StubScene['calls'] = [];
  const log = (name: string) => (...args: unknown[]) => void calls.push([name, ...args]);
  const scene = {
    calls,
    started: false,
    hitResult: { tile: null, item: null, actor: null },
    size: { width: 600, height: 480 },
    camera: {} as SceneApi['camera'],
    currentPhase: 'plan' as SceneApi['currentPhase'],
    resize: log('resize'),
    setWorld: log('setWorld'),
    setChips: log('setChips'),
    setNumerals: log('setNumerals'),
    setGirlLabel: log('setGirlLabel'),
    setMarks: log('setMarks'),
    setPhase(phase: SceneApi['currentPhase']) {
      scene.currentPhase = phase;
      calls.push(['setPhase', phase]);
    },
    start() {
      scene.started = true;
      calls.push(['start']);
    },
    stop() {
      scene.started = false;
      calls.push(['stop']);
    },
    hit: () => scene.hitResult,
    actorPoint: () => ({ x: 100, y: 100 }),
    tilePoint: (x: number, y: number) => ({ x: 100 + x * 40, y: 100 + y * 30 }),
  };
  return scene as unknown as StubScene;
}

export interface StubTitle extends TitleApi {
  calls: [string, ...unknown[]][];
  started: boolean;
  glow: ((glow: number) => void) | null;
}

/** A title picture that records what the title screen tells it and draws nothing. */
export function stubTitle(): StubTitle {
  const calls: StubTitle['calls'] = [];
  const title = {
    calls,
    started: false,
    glow: null as ((glow: number) => void) | null,
    size: { width: 0, height: 0 },
    resize(width: number, height: number) {
      title.size = { width, height };
      calls.push(['resize', width, height]);
    },
    start() {
      title.started = true;
      calls.push(['start']);
    },
    stop() {
      title.started = false;
      calls.push(['stop']);
    },
    onGlow(listener: (glow: number) => void) {
      title.glow = listener;
    },
  };
  return title as unknown as StubTitle;
}

export interface StubFx extends FxApi {
  threads: { from: { x: number; y: number }; to: { x: number; y: number }; ms: number; color: string }[];
  ashed: { left: number; top: number; width: number; height: number }[];
}

export function stubFx(reduced: () => boolean): StubFx {
  const fx: StubFx = {
    threads: [],
    ashed: [],
    thread(from, to, options) {
      if (reduced()) return false;
      fx.threads.push({ from, to, ms: options.ms, color: options.color });
      return true;
    },
    ash(rect) {
      if (reduced()) return false;
      fx.ashed.push(rect);
      return true;
    },
    resize: () => {},
    stop: () => {},
  };
  return fx;
}

export interface TestServices {
  services: Services;
  storage: MemoryStorage;
  scenes: StubScene[];
  titles: StubTitle[];
  fx: StubFx;
  sfx: Sfx;
  reduced: { value: boolean };
}

/**
 * Services for a test. The diary pages are marked as seen (as for a player who has read them), so that a page over the board does
 * not take the clicks and the Enter key of a test about something else. A test of the diary passes `journal: true`.
 */
export function testServices(options: { reduced?: boolean; storage?: MemoryStorage; journal?: boolean; guide?: boolean } = {}): TestServices {
  const storage = options.storage ?? new MemoryStorage();
  if (!options.journal && storage.getItem('mw.journal') === null) storage.setItem('mw.journal', JSON.stringify(['night1', 'night2', 'night3', 'night4', 'night5']));
  // The guided first night is likewise finished, so that the coach tests keep testing the coach. A test of the guide passes `guide: true`.
  if (!options.guide && storage.getItem('mw.guide') === null) storage.setItem('mw.guide', JSON.stringify(['prologue', 'night1']));
  const scenes: StubScene[] = [];
  const titles: StubTitle[] = [];
  const reduced = { value: options.reduced ?? false };
  const fx = stubFx(() => reduced.value);
  const sfx = new Sfx(() => null, storage.getItem('mw.muted') === '1');
  const services = createServices({
    storage,
    sfx,
    reduced: () => reduced.value,
    makeFx: () => fx,
    makeTitle: () => {
      const title = stubTitle();
      titles.push(title);
      return title;
    },
    makeScene: () => {
      const scene = stubScene();
      scenes.push(scene);
      return scene;
    },
  });
  return { services, storage, scenes, titles, fx, sfx, reduced };
}

/** What a settings toggle says to assistive technology: its name, then `on` or `off` from `aria-pressed` (U3.3). */
export const stateOf = (button: Element): string => `${button.getAttribute('aria-label')} ${button.getAttribute('aria-pressed') === 'true' ? 'on' : 'off'}`;
