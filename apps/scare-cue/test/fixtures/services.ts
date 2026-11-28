import type { Services } from '../../src/app';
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

export interface TestServices {
  services: Services;
  storage: MemoryStorage;
  /** Texts given to the clipboard. */
  copied: string[];
  /** Runs every scheduled function that is due after `ms` more milliseconds. */
  advance(ms: number): void;
  /** Runs the pending animation frames with the given time. */
  paint(now?: number): void;
  readonly scheduled: number;
  setReduced(value: boolean): void;
}

export function testServices(options: { storage?: StorageLike; reduced?: boolean; clipboard?: 'ok' | 'fail' | 'none' } = {}): TestServices {
  const storage = new MemoryStorage();
  let reduced = options.reduced ?? false;
  let clock = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const frames = new Map<number, (now: number) => void>();
  let next = 1;
  const copied: string[] = [];
  const mode = options.clipboard ?? 'ok';
  const services: Services = {
    storage: options.storage ?? storage,
    reducedMotion: () => reduced,
    schedule: (fn, ms) => {
      const id = next++;
      timers.set(id, { at: clock + ms, fn });
      return () => void timers.delete(id);
    },
    clipboard:
      mode === 'none'
        ? null
        : {
            writeText: async (text) => {
              if (mode === 'fail') throw new Error('denied');
              copied.push(text);
            },
          },
    frame: (fn) => {
      const id = next++;
      frames.set(id, fn);
      return () => void frames.delete(id);
    },
    devicePixelRatio: () => 1,
  };
  return {
    services,
    storage,
    copied,
    advance(ms) {
      clock += ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= clock).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!due) break;
        timers.delete(due[0]);
        due[1].fn();
      }
    },
    paint(now = clock) {
      const run = [...frames.values()];
      frames.clear();
      for (const fn of run) fn(now);
    },
    get scheduled() {
      return timers.size;
    },
    setReduced(value) {
      reduced = value;
    },
  };
}
