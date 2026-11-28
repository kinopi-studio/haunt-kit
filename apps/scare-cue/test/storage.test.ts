import { describe, expect, it } from 'vitest';
import { Progress, safeStorage } from '../src/storage';
import type { StorageLike } from '../src/storage';

class Fake implements StorageLike {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const throwing: StorageLike = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('QuotaExceededError');
  },
};

describe('storage', () => {
  it('C1.4: the coach flag is read and written through the storage it is given', () => {
    const fake = new Fake();
    const progress = new Progress(safeStorage(() => fake));
    expect(progress.coachDone()).toBe(false);
    progress.markCoachDone();
    expect(progress.coachDone()).toBe(true);
    expect(fake.data.get('sc.coach')).toBe('done');
    expect(new Progress(safeStorage(() => fake)).coachDone()).toBe(true);
  });

  it('C7.3: the coach stays done in memory when every write fails', () => {
    const progress = new Progress(safeStorage(() => throwing));
    expect(progress.coachDone()).toBe(false);
    expect(() => progress.markCoachDone()).not.toThrow();
    expect(progress.coachDone()).toBe(true);
  });

  it('C1.4: a missing localStorage does not break the app', () => {
    for (const find of [() => null, () => undefined, () => { throw new Error('denied'); }]) {
      const progress = new Progress(safeStorage(find as () => StorageLike | null));
      expect(progress.coachDone()).toBe(false);
      progress.markCoachDone();
      expect(progress.coachDone()).toBe(true);
    }
  });

  it('C1.4: a flag of another value is not "done"', () => {
    const fake = new Fake();
    fake.setItem('sc.coach', 'maybe');
    expect(new Progress(fake).coachDone()).toBe(false);
  });
});
