// Where the sound code reads the time. Voices never read it: they take an absolute start time. Only the pumps
// (the conductor and the ambience) and the mixer's own immediate switches read a clock.

export interface Clock {
  now(): number;
}

/** The clock of an audio context: the time that its destination has reached. */
export const contextClock = (ctx: Pick<BaseAudioContext, 'currentTime'>): Clock => ({ now: () => ctx.currentTime });

/** A clock that is moved by hand, for an offline render or a test. */
export class StepClock implements Clock {
  private time = 0;
  now(): number {
    return this.time;
  }
  set(time: number): void {
    this.time = time;
  }
  advance(seconds: number): void {
    this.time += seconds;
  }
}
