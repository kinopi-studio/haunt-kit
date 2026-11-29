import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAJOR, MINOR, MOTIF, PHRASE_SECONDS, PITCHED, REWRITE_LEAD, compose, degreeToMidi, inScale, phraseLength } from '../src/sound/music';
import type { Note, Scene } from '../src/sound/music';

const seeds = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const bells = fc.integer({ min: 1, max: 12 });
const voices = (notes: Note[]) => new Set(notes.map((n) => n.voice));
const of = (notes: Note[], voice: Note['voice']) => notes.filter((n) => n.voice === voice);

/** The seconds of a phrase that are covered by notes of one voice (the union of their spans). */
function coverage(notes: Note[]): number {
  const spans = notes.map((n) => [n.t, n.t + n.dur] as const).sort((a, b) => a[0] - b[0]);
  let total = 0;
  let end = -Infinity;
  for (const [a, b] of spans) {
    total += Math.max(0, b - Math.max(a, end));
    end = Math.max(end, b);
  }
  return total;
}

describe('the sequencer is a pure function', () => {
  const scenes: Scene[] = ['title', 'planning', 'night', 'rewrite', 'dawn', 'loss'];

  it('S3.1 - the same scene, bell and seed always give the same notes, and they are plain data', () => {
    fc.assert(
      fc.property(fc.constantFrom(...scenes), bells, seeds, fc.boolean(), (scene, bell, seed, safe) => {
        const a = compose(scene, bell, seed, { safe });
        const b = compose(scene, bell, seed, { safe });
        expect(a).toEqual(b);
        expect(JSON.parse(JSON.stringify(a))).toEqual(a);
        return a.length > 0;
      }),
    );
  });

  it('S3.1 - another seed gives another phrase, and nothing outside the arguments matters', () => {
    const phrases = new Set(Array.from({ length: 40 }, (_, seed) => JSON.stringify(compose('title', 0, seed))));
    expect(phrases.size).toBeGreaterThan(30);
    // Asking in another order does not change the answer: there is no hidden state.
    const first = compose('dawn', 12, 5);
    compose('loss', 12, 99);
    compose('night', 7, 3);
    expect(compose('dawn', 12, 5)).toEqual(first);
  });

  it('S3.1 - every note is sane: finite, inside its range, and starts at or after the beginning of the phrase', () => {
    fc.assert(
      fc.property(fc.constantFrom(...scenes), bells, seeds, (scene, bell, seed) => {
        for (const n of compose(scene, bell, seed)) {
          expect(Number.isFinite(n.t + n.dur + n.midi + n.vel + n.detune + n.pan)).toBe(true);
          expect(n.t).toBeGreaterThanOrEqual(0);
          expect(n.dur).toBeGreaterThan(0);
          expect(n.vel).toBeGreaterThan(0);
          expect(n.vel).toBeLessThanOrEqual(1);
          expect(Math.abs(n.pan)).toBeLessThanOrEqual(1);
          expect(Math.abs(n.detune)).toBeLessThanOrEqual(40);
        }
        return true;
      }),
    );
  });

  it('S3.1 - the title and the planning scene repeat every 16 s, and the others play once or per bell', () => {
    expect(phraseLength('title')).toBe(PHRASE_SECONDS);
    expect(phraseLength('planning')).toBe(PHRASE_SECONDS);
    for (const scene of ['night', 'rewrite', 'dawn', 'loss'] as const) expect(phraseLength(scene)).toBe(0);
    for (const scene of ['title', 'planning'] as const) {
      for (let seed = 0; seed < 50; seed++) for (const n of compose(scene, 0, seed)) expect(n.t + n.dur).toBeLessThanOrEqual(PHRASE_SECONDS + 1);
    }
  });
});

describe('the scale and the motif', () => {
  it('S3.2 - the pitched notes of the title, planning and night belong to D natural minor', () => {
    fc.assert(
      fc.property(fc.constantFrom('title', 'planning', 'night') as fc.Arbitrary<Scene>, bells, seeds, fc.boolean(), (scene, bell, seed, safe) => {
        for (const n of compose(scene, bell, seed, { safe })) if (PITCHED.includes(n.voice)) expect(inScale(n.midi, MINOR), `${n.voice} ${n.midi}`).toBe(true);
        return true;
      }),
    );
  });

  it('S3.2 - the pitched notes of dawn belong to D major, and the dawn motif has the raised third that the minor motif lacks', () => {
    fc.assert(
      fc.property(seeds, (seed) => {
        const notes = compose('dawn', 12, seed);
        for (const n of notes) if (PITCHED.includes(n.voice)) expect(inScale(n.midi, MAJOR), `${n.voice} ${n.midi}`).toBe(true);
        // F#5 is in the motif at dawn (the second degree), and F5 never is.
        const box = of(notes, 'box').map((n) => n.midi);
        expect(box).toContain(78);
        expect(box).not.toContain(77);
        return true;
      }),
    );
    const minor = [...MOTIF.degrees].map((d) => degreeToMidi(d, MINOR, 74));
    expect(minor).toContain(77);
    expect(minor).not.toContain(78);
  });

  it('S3.2 - the motif is written as degrees with times and lengths, and it is the same size and in order', () => {
    expect(MOTIF.degrees).toHaveLength(MOTIF.times.length);
    expect(MOTIF.degrees).toHaveLength(MOTIF.durations.length);
    expect([...MOTIF.times]).toEqual([...MOTIF.times].sort((a, b) => a - b));
    // It is a small figure in a narrow range: nothing wider than a fifth.
    const span = Math.max(...MOTIF.degrees) - Math.min(...MOTIF.degrees);
    expect(span).toBeLessThanOrEqual(4);
  });

  it('S3.2 - the motif is played by the music box, and the pad is the only other voice that carries it (the dawn chord is box too)', () => {
    for (const scene of ['title', 'planning'] as const) {
      for (let seed = 0; seed < 40; seed++) expect([...voices(compose(scene, 0, seed))].every((v) => v === 'box' || v === 'pad')).toBe(true);
    }
  });
});

describe('the title and planning', () => {
  it('S3.3 - the title is a motif on the music box over a pad, with long silences: motif notes cover at most 40 percent of a phrase', () => {
    fc.assert(
      fc.property(seeds, (seed) => {
        const notes = compose('title', 0, seed);
        const box = of(notes, 'box');
        expect(box.length).toBeGreaterThanOrEqual(3);
        expect(coverage(box) / PHRASE_SECONDS).toBeLessThanOrEqual(0.4);
        expect(of(notes, 'pad').length).toBeGreaterThanOrEqual(6);
        // The longest silence of the box, counting the wrap into the next phrase, is at least 4 s.
        const ends = box.map((n) => n.t + n.dur);
        const gaps = [Math.min(...box.map((n) => n.t)) + PHRASE_SECONDS - Math.max(...ends)];
        const sorted = [...box].sort((a, b) => a.t - b.t);
        sorted.slice(1).forEach((n, i) => gaps.push(n.t - (sorted[i]!.t + sorted[i]!.dur)));
        expect(Math.max(...gaps)).toBeGreaterThanOrEqual(4);
        return true;
      }),
    );
  });

  it('S3.3 - every music-box note is a few cents out of tune (never zero, never more than 9)', () => {
    for (let seed = 0; seed < 60; seed++) {
      for (const n of of(compose('title', 0, seed), 'box')) {
        expect(Math.abs(n.detune)).toBeGreaterThanOrEqual(2);
        expect(Math.abs(n.detune)).toBeLessThanOrEqual(9);
      }
    }
    // Not all of them in the same direction.
    const all = Array.from({ length: 20 }, (_, s) => of(compose('title', 0, s), 'box').map((n) => Math.sign(n.detune))).flat();
    expect(new Set(all)).toEqual(new Set([-1, 1]));
  });

  it('S3.4 - planning is the pad and an occasional fragment of at most three notes, and at least 3 dB quieter than the title', () => {
    let withFragment = 0;
    let without = 0;
    let titleLoudest = Infinity;
    let planningLoudest = 0;
    for (let seed = 0; seed < 200; seed++) {
      const planning = compose('planning', 0, seed);
      const box = of(planning, 'box');
      expect(box.length).toBeLessThanOrEqual(3);
      expect(of(planning, 'pad').length).toBeGreaterThanOrEqual(6);
      if (box.length > 0) withFragment++;
      else without++;
      planningLoudest = Math.max(planningLoudest, ...planning.map((n) => n.vel));
      titleLoudest = Math.min(titleLoudest, Math.max(...compose('title', 0, seed).map((n) => n.vel)));
    }
    expect(withFragment).toBeGreaterThan(50);
    expect(without).toBeGreaterThan(50);
    expect(20 * Math.log10(planningLoudest / titleLoudest)).toBeLessThanOrEqual(-3);
  });
});

describe('the night', () => {
  it('S3.5 - a low pulse from bell 1, strings from bell 4, a heartbeat from bell 8, a shiver from bell 10', () => {
    for (let bell = 1; bell <= 12; bell++) {
      const v = voices(compose('night', bell, 7));
      expect(v.has('pulse'), `pulse ${bell}`).toBe(true);
      expect(v.has('string'), `string ${bell}`).toBe(bell >= 4);
      expect(v.has('heart'), `heart ${bell}`).toBe(bell >= 8);
      expect(v.has('shiver'), `shiver ${bell}`).toBe(bell >= 10);
    }
    expect(of(compose('night', 1, 7), 'pulse')[0]!.midi).toBeLessThan(45);
    expect(of(compose('night', 9, 7), 'heart')).toHaveLength(2);
  });

  it('S3.5 - the pulse is low, the strings are dark, and the heartbeat is a double beat under 0.3 s apart', () => {
    const notes = compose('night', 9, 11);
    for (const n of of(notes, 'pulse')) expect(n.midi).toBeLessThan(45);
    for (const n of of(notes, 'string')) expect(n.midi).toBeLessThan(66);
    const [lub, dub] = of(notes, 'heart');
    expect(dub!.t - lub!.t).toBeGreaterThan(0.1);
    expect(dub!.t - lub!.t).toBeLessThan(0.3);
    expect(dub!.vel).toBeLessThan(lub!.vel);
  });

  it('S3.5 - the number of notes never falls as the bell rises, and neither does the loudness of the pulse', () => {
    fc.assert(
      fc.property(seeds, (seed) => {
        let last = 0;
        let lastPulse = 0;
        for (let bell = 1; bell <= 12; bell++) {
          const notes = compose('night', bell, seed);
          expect(notes.length).toBeGreaterThanOrEqual(last);
          last = notes.length;
          const pulse = of(notes, 'pulse')[0]!.vel;
          expect(pulse).toBeGreaterThanOrEqual(lastPulse);
          lastPulse = pulse;
        }
        return true;
      }),
    );
    // The density rises from one note to many.
    expect(compose('night', 1, 1).length).toBeLessThan(compose('night', 12, 1).length);
  });

  it('S3.5 - with the girl safe at bell 8 or later the music thins out: no heartbeat and no strings, and a softer pulse', () => {
    for (let bell = 8; bell <= 12; bell++) {
      const calm = compose('night', bell, 3, { safe: true });
      const voice = voices(calm);
      expect(voice.has('heart')).toBe(false);
      expect(voice.has('string')).toBe(false);
      expect(calm.length).toBeLessThan(compose('night', bell, 3).length);
      expect(of(calm, 'pulse')[0]!.vel).toBeLessThan(of(compose('night', bell, 3), 'pulse')[0]!.vel);
    }
    // Before bell 8 being safe changes nothing: the tension is still building.
    for (let bell = 1; bell < 8; bell++) expect(compose('night', bell, 3, { safe: true })).toEqual(compose('night', bell, 3));
  });

  it('S3.5 - the strings follow a dark progression that changes every two bells', () => {
    const chord = (bell: number) => of(compose('night', bell, 1), 'string').map((n) => n.midi);
    expect(chord(4)).toEqual(chord(5));
    expect(chord(6)).not.toEqual(chord(5));
    expect(chord(8)).not.toEqual(chord(7));
    expect(new Set([4, 6, 8, 10, 12].map((b) => chord(b).join())).size).toBeGreaterThanOrEqual(4);
  });
});

describe('the rewrite, dawn and loss', () => {
  it('S3.6 - the rewrite is a reversed swell that peaks at the moment the ink appears, and a bend of 40 cents flat at that moment', () => {
    const notes = compose('rewrite', 6, 1);
    const swell = of(notes, 'rswell');
    expect(swell.length).toBeGreaterThanOrEqual(2);
    for (const n of swell) expect(n.t + n.dur).toBeCloseTo(REWRITE_LEAD, 9);
    const [bend] = of(notes, 'bend');
    expect(bend!.t).toBeCloseTo(REWRITE_LEAD, 9);
    expect(bend!.detune).toBe(-40);
    expect(bend!.dur).toBe(2);
  });

  it('S3.7 - dawn has the motif in major, a pad, soft high chimes, and four to six birds', () => {
    for (let seed = 0; seed < 40; seed++) {
      const notes = compose('dawn', 12, seed);
      expect(of(notes, 'box').length).toBeGreaterThanOrEqual(10);
      expect(of(notes, 'pad').length).toBeGreaterThanOrEqual(3);
      const chimes = of(notes, 'chime');
      expect(chimes.length).toBeGreaterThanOrEqual(5);
      expect(Math.min(...chimes.map((c) => c.midi))).toBeGreaterThanOrEqual(74);
      expect(Math.max(...chimes.map((c) => c.vel))).toBeLessThanOrEqual(0.5);
      const birds = of(notes, 'bird');
      expect(birds.length).toBeGreaterThanOrEqual(4);
      expect(birds.length).toBeLessThanOrEqual(6);
      expect(birds.every((b) => b.midi >= 100 && b.midi <= 108)).toBe(true);
      expect(notes.map((n) => n.t)).toEqual(notes.map((n) => n.t).sort((a, b) => a - b));
      // Every note rings out within about 15 s.
      expect(Math.max(...notes.map((n) => n.t + n.dur))).toBeLessThan(15);
    }
  });

  it('S3.8 - the loss is a dissonant cluster with a minor second, a low boom, a reversed swell and a long ring, after a moment of nothing', () => {
    const notes = compose('loss', 4, 2);
    expect(Math.min(...notes.map((n) => n.t))).toBeGreaterThanOrEqual(0.1);
    const cluster = of(notes, 'cluster').map((n) => n.midi);
    const seconds = cluster.filter((a) => cluster.some((b) => b - a === 1));
    expect(seconds.length).toBeGreaterThanOrEqual(2);
    const [boom] = of(notes, 'boom');
    expect(boom!.midi).toBeLessThan(36);
    expect(of(notes, 'rswell').length).toBeGreaterThanOrEqual(1);
    const ring = of(notes, 'ring');
    expect(ring.length).toBeGreaterThanOrEqual(1);
    expect(Math.max(...ring.map((n) => n.dur))).toBeGreaterThanOrEqual(3);
    // The swell starts after the hit and is cut before the ring, which is the last thing heard.
    const swell = of(notes, 'rswell')[0]!;
    expect(swell.t).toBeGreaterThan(boom!.t);
    expect(swell.t + swell.dur).toBeLessThanOrEqual(Math.min(...ring.map((n) => n.t)));
  });
});
