/** The part of `localStorage` the game uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * The only place in the app that touches `localStorage`. When the browser has none, or refuses (private mode,
 * a sandboxed frame, a full disk), reads and writes fall back to memory, so the game plays on and forgets at reload.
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

const CLEARED = 'mw.cleared';
const COACH = 'mw.coach';
const MUTED = 'mw.muted';
const MUSIC = 'mw.music';
const SEALS = 'mw.seals';
const HINTED = 'mw.hinted';
const JOURNAL = 'mw.journal';
const GUIDE = 'mw.guide';
const CHALLENGES = 'mw.challenges';
const SPEED = 'mw.speed';
const SEAL_NAMES = ['survive', 'lean', 'clean'] as const;

/** What the game remembers between visits: cleared levels, finished coaches, and the Sound and Music settings. */
export class Progress {
  constructor(private readonly storage: StorageLike) {}

  private readList(key: string): string[] {
    try {
      const value: unknown = JSON.parse(this.storage.getItem(key) ?? '[]');
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }

  private add(key: string, id: string): void {
    const list = this.readList(key);
    if (!list.includes(id)) this.storage.setItem(key, JSON.stringify([...list, id]));
  }

  cleared(): string[] {
    return this.readList(CLEARED);
  }

  isCleared(id: string): boolean {
    return this.cleared().includes(id);
  }

  markCleared(id: string): void {
    this.add(CLEARED, id);
  }

  /** True once the coach of a level has been finished or hidden. */
  coachDone(id: string): boolean {
    return this.readList(COACH).includes(id);
  }

  markCoachDone(id: string): void {
    this.add(COACH, id);
  }

  /** Brings a level's coach back. */
  resetCoach(id: string): void {
    this.storage.setItem(COACH, JSON.stringify(this.readList(COACH).filter((x) => x !== id)));
  }

  /** The seals earned on each night, as a map from the level id to the seal names. Anything that is not a known seal is dropped. */
  private readSeals(): Record<string, string[]> {
    try {
      const value: unknown = JSON.parse(this.storage.getItem(SEALS) ?? '{}');
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
      const result: Record<string, string[]> = {};
      for (const [id, list] of Object.entries(value)) {
        if (Array.isArray(list)) result[id] = SEAL_NAMES.filter((name) => list.includes(name));
      }
      return result;
    } catch {
      return {};
    }
  }

  /** The seals a night has earned, in the order survive, lean, clean. A seal once earned stays earned. */
  sealsFor(id: string): string[] {
    return this.readSeals()[id] ?? [];
  }

  /** Adds seals to a night. It never takes one away. */
  earnSeals(id: string, seals: readonly string[]): void {
    const all = this.readSeals();
    const merged = SEAL_NAMES.filter((name) => (all[id] ?? []).includes(name) || seals.includes(name));
    if (merged.length === (all[id] ?? []).length) return;
    this.storage.setItem(SEALS, JSON.stringify({ ...all, [id]: merged }));
  }

  /** True once the player has used the hint on this night. It does not take away a seal. */
  hinted(id: string): boolean {
    return this.readList(HINTED).includes(id);
  }

  markHinted(id: string): void {
    this.add(HINTED, id);
  }

  /** True once the diary page before this night has been shown. */
  journalSeen(id: string): boolean {
    return this.readList(JOURNAL).includes(id);
  }

  markJournalSeen(id: string): void {
    this.add(JOURNAL, id);
  }

  /** True once a challenge has been survived. It stays true, and it does not count as its night cleared. */
  challengeBeaten(id: string): boolean {
    return this.readList(CHALLENGES).includes(id);
  }

  markChallengeBeaten(id: string): void {
    this.add(CHALLENGES, id);
  }

  /** A challenge opens once its night has been survived. A level written in ink opens once its night, or its challenge, has been. */
  challengeOpen(nightId: string): boolean {
    return this.isCleared(nightId) || this.challengeBeaten(nightId);
  }

  /** True once the guided first night of a level has been finished or skipped. */
  guideDone(id: string): boolean {
    return this.readList(GUIDE).includes(id);
  }

  markGuideDone(id: string): void {
    this.add(GUIDE, id);
  }

  /** Brings a level's guide back (`Show tutorial`). */
  resetGuide(id: string): void {
    this.storage.setItem(GUIDE, JSON.stringify(this.readList(GUIDE).filter((x) => x !== id)));
  }

  muted(): boolean {
    return this.storage.getItem(MUTED) === '1';
  }

  setMuted(muted: boolean): void {
    this.storage.setItem(MUTED, muted ? '1' : '0');
  }

  /** True when the player turned the music off. A first visit has music (nothing stored means on). */
  musicMuted(): boolean {
    return this.storage.getItem(MUSIC) === '0';
  }

  setMusicMuted(muted: boolean): void {
    this.storage.setItem(MUSIC, muted ? '0' : '1');
  }

  speed(): 1 | 2 {
    return this.storage.getItem(SPEED) === '2' ? 2 : 1;
  }

  setSpeed(speed: 1 | 2): void {
    this.storage.setItem(SPEED, String(speed));
  }
}
