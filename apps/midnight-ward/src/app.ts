import { Scene, mapInfo, pageEnvironment } from './render/scene';
import type { SceneApi } from './render/scene';
import { Sfx } from './audio';
import { FxLayer } from './render/fx';
import { TitleScene } from './render/title';
import { LEVELS } from './levels';
import type { LevelDef } from './levels';
import { CHALLENGES } from './levels-challenges';
import { INK_LEVELS } from './levels-ink';
import { reducedMotion } from './motion';
import { TITLE, hashFor, parseRoute } from './route';
import type { Route } from './route';
import { Progress, safeStorage } from './storage';
import type { StorageLike } from './storage';
import type { World } from 'haunt-kit';

/** Everything a screen needs from the outside: sound, memory, the levels and a way to make a scene. */
export interface Services {
  sfx: Sfx;
  progress: Progress;
  levels: readonly LevelDef[];
  /** The challenges of the nights, each a level of its own. They are not in `levels`: the nights are the story, the challenges come after. */
  challenges: readonly LevelDef[];
  /** The levels with a blank card (`levels-ink.ts`): a night or a challenge written in ink. Optional, so that a host without them still works. */
  inks?: readonly LevelDef[];
  reduced: () => boolean;
  makeScene: (canvas: HTMLCanvasElement, world: World) => SceneApi;
  /** The picture on the title screen: its own composition, not the board. */
  makeTitle: (canvas: HTMLCanvasElement) => TitleApi;
  /** The page-wide layer for ink threads and ash. */
  makeFx: (canvas: HTMLCanvasElement) => FxApi;
  /** Mutes or unmutes: the sound, the memory and every mute button. */
  setMuted: (muted: boolean) => void;
  /** Calls `listener` when the mute setting changes. Returns a function that stops it. */
  onMute: (listener: (muted: boolean) => void) => () => void;
  /** Turns the music off or on: the sound system, the memory and every music button. The sound setting is not touched. */
  setMusicMuted: (muted: boolean) => void;
  /** Calls `listener` when the music setting changes. Returns a function that stops it. */
  onMusic: (listener: (muted: boolean) => void) => () => void;
}

/** What the title screen uses of its picture. */
export type TitleApi = Pick<TitleScene, 'resize' | 'start' | 'stop' | 'onGlow' | 'size'>;

/** What the screens use of the effects layer. */
export type FxApi = Pick<FxLayer, 'thread' | 'ash' | 'resize' | 'stop'>;

/** A mounted screen. `destroy` stops its loops and listeners. */
export interface Screen {
  destroy(): void;
  /**
   * Called when the hash changes to `route` while this screen is shown. A screen that wrote the hash itself (the editor, which keeps the
   * drawing in the address) returns true to stay as it is; the router then neither destroys nor mounts anything.
   */
  adopt?(route: Route): boolean;
}

export interface ServiceOptions {
  storage?: StorageLike | null;
  sfx?: Sfx;
  reduced?: () => boolean;
  makeScene?: Services['makeScene'];
  makeFx?: Services['makeFx'];
  makeTitle?: Services['makeTitle'];
}

export function createServices(options: ServiceOptions = {}): Services {
  const progress = new Progress(options.storage ?? safeStorage());
  const reduced = options.reduced ?? reducedMotion;
  const sfx = options.sfx ?? new Sfx(undefined, progress.muted(), { musicMuted: progress.musicMuted(), reduced });
  const listeners = new Set<(muted: boolean) => void>();
  const musicListeners = new Set<(muted: boolean) => void>();
  return {
    sfx,
    progress,
    levels: LEVELS,
    challenges: CHALLENGES,
    inks: INK_LEVELS,
    reduced,
    makeScene:
      options.makeScene ??
      ((canvas, world) => new Scene(canvas, mapInfo(world), () => canvas.ownerDocument.createElement('canvas'), pageEnvironment(canvas, reduced))),
    makeTitle:
      options.makeTitle ??
      ((canvas) => new TitleScene(canvas, () => canvas.ownerDocument.createElement('canvas'), { reduced, dpr: () => globalThis.devicePixelRatio || 1 })),
    makeFx:
      options.makeFx ??
      ((canvas) =>
        new FxLayer(canvas, {
          reduced,
          dpr: () => globalThis.devicePixelRatio || 1,
          viewport: () => ({ width: globalThis.innerWidth, height: globalThis.innerHeight }),
        })),
    setMuted(muted) {
      sfx.setMuted(muted);
      progress.setMuted(muted);
      for (const listener of listeners) listener(muted);
    },
    onMute(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setMusicMuted(muted) {
      sfx.setMusicMuted(muted);
      progress.setMusicMuted(muted);
      for (const listener of musicListeners) listener(muted);
    },
    onMusic(listener) {
      musicListeners.add(listener);
      return () => void musicListeners.delete(listener);
    },
  };
}

/** Where the current route comes from. In a page it is the URL hash. */
export interface RouterHost {
  getHash(): string;
  setHash(hash: string): void;
  /** Calls `listener` whenever the hash changes. Returns a function that stops it. */
  onChange(listener: () => void): () => void;
}

export type Mount = (root: HTMLElement, services: Services, go: (route: Route) => void, route: Route) => Screen;

export interface Screens {
  title: Mount;
  nights: Mount;
  night: Mount;
  ending: Mount;
  /** The editor (`#/draw`) and a drawn night in play (`#/drawn/<code>`). A host without them shows the title for those routes. */
  draw?: Mount;
  drawn?: Mount;
}

/**
 * Shows the screen of the URL hash and swaps it when the hash changes (the back and forward buttons included).
 * An unknown hash shows the title.
 */
export class Router {
  private current: Screen | null = null;
  private shown = false;
  private stop: (() => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly services: Services,
    private readonly screens: Screens,
    private readonly host: RouterHost,
  ) {}

  get route(): Route {
    return parseRoute(this.host.getHash(), [...this.services.levels, ...this.services.challenges, ...(this.services.inks ?? [])].map((l) => l.id));
  }

  start(): void {
    this.stop = this.host.onChange(() => this.show());
    this.show();
  }

  go = (route: Route): void => {
    const hash = hashFor(route);
    if (this.host.getHash() === hash) this.show();
    else this.host.setHash(hash);
  };

  show(): void {
    const route = this.route;
    if (this.current?.adopt?.(route)) return;
    this.current?.destroy();
    this.current = null;
    this.root.replaceChildren();
    const { screens } = this;
    const mount =
      route.screen === 'title'
        ? screens.title
        : route.screen === 'nights'
          ? screens.nights
          : route.screen === 'ending'
            ? screens.ending
            : route.screen === 'draw'
              ? (screens.draw ?? screens.title)
              : route.screen === 'drawn'
                ? (screens.drawn ?? screens.title)
                : screens.night;
    this.current = mount(this.root, this.services, this.go, route);
    // Moving from one screen to another turns a page.
    if (this.shown) this.services.sfx.page();
    this.shown = true;
  }

  destroy(): void {
    this.stop?.();
    this.current?.destroy();
    this.current = null;
    this.root.replaceChildren();
  }
}

export { TITLE };
