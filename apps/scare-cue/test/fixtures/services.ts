import { vi } from 'vitest';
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
  /** Moves the fake clock forward: runs the scheduled checks and the replay timer that are due. Needs `vi.useFakeTimers()`. */
  advance(ms: number): void;
  /** Runs the pending animation frames with the given time. */
  paint(now?: number): void;
  setReduced(value: boolean): void;
}

export function testServices(options: { storage?: StorageLike; reduced?: boolean; clipboard?: 'ok' | 'fail' | 'none' } = {}): TestServices {
  const storage = new MemoryStorage();
  let reduced = options.reduced ?? false;
  const frames = new Map<number, (now: number) => void>();
  let next = 1;
  let clock = 0;
  const copied: string[] = [];
  const mode = options.clipboard ?? 'ok';
  const services: Services = {
    storage: options.storage ?? storage,
    reducedMotion: () => reduced,
    schedule: (fn, ms) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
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
      vi.advanceTimersByTime(ms);
    },
    paint(now = clock) {
      const run = [...frames.values()];
      frames.clear();
      for (const fn of run) fn(now);
    },
    setReduced(value) {
      reduced = value;
    },
  };
}
