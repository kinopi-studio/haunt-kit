/** The part of `localStorage` the app uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * The only place in the app that touches `localStorage`. When the browser has none, or refuses (private mode,
 * a sandboxed frame, a full disk), reads and writes fall back to memory, so the app works on and forgets at reload.
 */
export function safeStorage(find: () => StorageLike | null | undefined = () => globalThis.localStorage): StorageLike {
  const memory = new Map<string, string>();
  let backing: StorageLike | null = null;
  try {
    backing = find() ?? null;
  } catch {
    backing = null;
  }
  return {
    getItem(key) {
      try {
        const value = backing?.getItem(key);
        if (value !== undefined && value !== null) return value;
      } catch {
        /* fall through to memory */
      }
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      memory.set(key, value);
      try {
        backing?.setItem(key, value);
      } catch {
        /* kept in memory only */
      }
    },
  };
}

const COACH = 'sc.coach';

/** What the app remembers between visits: whether the coach has been shown and finished. */
export class Progress {
  constructor(private readonly storage: StorageLike) {}

  /** True once the coach was finished or hidden. */
  coachDone(): boolean {
    return this.storage.getItem(COACH) === 'done';
  }

  markCoachDone(): void {
    this.storage.setItem(COACH, 'done');
  }
}
