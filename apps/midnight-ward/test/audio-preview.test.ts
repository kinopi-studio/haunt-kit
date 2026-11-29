import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClipName } from '../src/preview/clips';
import { CLIP_NAMES, SAMPLE_RATE, SEED, STEP, buildClip, pickRun, runTimeline } from '../src/preview/clips';
import { NIGHT_1 } from '../src/levels';
import { Sfx } from '../src/audio';
import { StepClock } from '../src/sound/clock';
import { LEVEL_TARGETS, PEAK_LIMIT_DB, STING_SOFTER_DB, encodeWav, judgeClip, judgeSting, peakDb, rmsDb, toDb, toPcm16 } from '../src/sound/measure';
import { fakeAudio } from './fixtures/fake-audio';

describe('the clips of the audio preview', () => {
  it('S6.1 - there are five clips of the spec, and (G4.5) a Night II clip and a Night III clip', () => {
    expect([...CLIP_NAMES]).toEqual(['title', 'planning', 'night1-loss', 'night1-win', 'night4-rewrite', 'night2-clock', 'night3-snuff']);
    expect(CLIP_NAMES.map((n) => buildClip(n).seconds)).toEqual([20, 20, 25, 25, 10, 15, 15]);
    expect(SAMPLE_RATE).toBe(44100);
  });

  it('S6.1 - the loss clip is a Night I replay that is lost, and the win clip is a Night I replay that is won, through twelve bells', () => {
    const loss = buildClip('night1-loss');
    const win = buildClip('night1-win');
    expect(loss.run!.level).toBe(NIGHT_1);
    expect(loss.run!.outcome).toBe('lost');
    expect(loss.run!.bells).toBeLessThan(12);
    expect(win.run!.level).toBe(NIGHT_1);
    expect(win.run!.outcome).toBe('won');
    expect(win.run!.bells).toBe(12);
    const rewrite = buildClip('night4-rewrite');
    expect(rewrite.run!.level.id).toBe('night4');
    expect(rewrite.run!.outcome).toBe('won');
    // The lost run is the one that lasts longest of all the plans that lose.
    expect(pickRun(NIGHT_1, 'lost').bells).toBe(loss.run!.bells);
    expect(buildClip('title').run).toBeNull();
    expect(buildClip('planning').run).toBeNull();
  });

  it('S6.1 - the bells of a night come at the pace of the replay, the first at Ring midnight, and every event is inside the clip', () => {
    for (const name of CLIP_NAMES) {
      const clip = buildClip(name);
      for (const e of clip.events) {
        expect(e.t).toBeGreaterThanOrEqual(0);
        expect(e.t).toBeLessThan(clip.seconds);
      }
      expect(clip.window[0]).toBeGreaterThanOrEqual(0);
      expect(clip.window[1]).toBeLessThanOrEqual(clip.seconds);
      const bells = clip.events.filter((e) => 'cue' in e && e.cue.kind === 'bell').map((e) => e.t);
      if (!clip.run) {
        expect(bells).toHaveLength(0);
        continue;
      }
      expect(bells).toHaveLength(clip.run.bells);
      bells.slice(1).forEach((t, i) => expect(t - bells[i]!).toBeCloseTo(0.62, 9));
      const ring = clip.events.find((e) => 'scene' in e && e.scene === 'night')!;
      expect(ring.t).toBe(bells[0]);
      if (name.startsWith('night1') || name === 'night2-clock' || name === 'night3-snuff') expect(clip.window[0]).toBe(ring.t);
      else expect(clip.window).toEqual([0, clip.seconds]);
    }
  });

  it('S6.1 - a won clip has its dawn and burns the lines that never ran after it, and the loss clip has a capture and no dawn', () => {
    const win = buildClip('night1-win');
    const kinds = (name: ClipName) => buildClip(name).events.flatMap((e) => ('cue' in e ? [e.cue.kind] : []));
    expect(kinds('night1-win')).toContain('dawn');
    expect(kinds('night1-win')).not.toContain('sting');
    // Every line of Night I runs at some bell of a won night, so nothing burns there; in Night IV some lines never run.
    expect(kinds('night1-win').filter((k) => k === 'burn')).toHaveLength(win.run!.burned);
    const night4 = buildClip('night4-rewrite');
    expect(night4.run!.burned).toBeGreaterThan(0);
    expect(kinds('night4-rewrite').filter((k) => k === 'burn')).toHaveLength(night4.run!.burned);
    const dawn4 = night4.events.find((e) => 'cue' in e && e.cue.kind === 'dawn')!;
    for (const e of night4.events) if ('cue' in e && e.cue.kind === 'burn') expect(e.t).toBeGreaterThan(dawn4.t - 0.8);
    expect(kinds('night1-loss')).toContain('sting');
    expect(kinds('night1-loss')).not.toContain('dawn');
    expect(kinds('night1-loss')).not.toContain('burn');
    const dawn = win.events.find((e) => 'cue' in e && e.cue.kind === 'dawn')!;
    expect(dawn.t + 0).toBeGreaterThan(win.window[0]);
    expect(buildClip('night4-rewrite').events.some((e) => 'cue' in e && e.cue.kind === 'rewrite')).toBe(true);
  });

  it('S6.1 - building a clip twice gives the same clip', () => {
    for (const name of CLIP_NAMES) expect(JSON.stringify(buildClip(name).events)).toBe(JSON.stringify(buildClip(name).events));
  });

  it('S1.6 - a clip runs on a sound system made on an injected context and a clock that is stepped by hand, with no timer', () => {
    const made = fakeAudio();
    const clock = new StepClock();
    const sfx = new Sfx(made.factory, false, { timers: null, seed: SEED, clock });
    const clip = buildClip('night1-win');
    runTimeline(sfx, clock, clip);
    expect(clock.now()).toBe(clip.seconds);
    expect(made.state.created).toBe(1);
    // Nothing is scheduled in the past, and the music and the ambience were pumped to the end of the clip.
    const starts = made.ctx.nodes.map((n) => n.started).filter((t): t is number => t !== null);
    expect(starts.length).toBeGreaterThan(300);
    expect(Math.min(...starts)).toBeGreaterThanOrEqual(0);
    const music = sfx.conductor!.log;
    const bells = music.filter((l) => l.scene === 'night' && l.note.voice === 'pulse');
    expect(bells).toHaveLength(12);
    expect(bells[0]!.at).toBe(2);
    expect(music.some((l) => l.scene === 'dawn')).toBe(true);
    expect(sfx.ambience!.played.length).toBeGreaterThanOrEqual(1);
    // The planning scene played before the night, and its phrase was scheduled from the first step.
    expect(music.some((l) => l.scene === 'planning' && l.at < 2)).toBe(true);
    expect(STEP).toBeLessThan(0.1);
  });

  it('S1.6 - a title clip plays the title scene for its whole length: a phrase every 16 s', () => {
    const made = fakeAudio();
    const clock = new StepClock();
    const sfx = new Sfx(made.factory, false, { timers: null, seed: SEED, clock });
    runTimeline(sfx, clock, buildClip('title'));
    const phrases = new Set(sfx.conductor!.log.filter((l) => l.scene === 'title' && l.note.voice === 'pad').map((l) => Math.floor(l.at / 16)));
    expect([...phrases]).toEqual([0, 1]);
  });
});

describe('measuring and writing audio', () => {
  const sine = (amplitude: number, seconds = 1, rate = 8000, hz = 440) => Float32Array.from({ length: seconds * rate }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / rate));

  it('S6.1 - the peak of a full-scale sine is 0 dBFS, and of half scale is -6 dBFS', () => {
    expect(peakDb(toPcm16([sine(1)]))).toBeCloseTo(0, 2);
    expect(peakDb(toPcm16([sine(0.5)]))).toBeCloseTo(-6.02, 1);
    expect(toDb(0.1)).toBeCloseTo(-20, 9);
    expect(peakDb(new Int16Array(100))).toBe(-Infinity);
  });

  it('S6.1 - the RMS of a sine is 3 dB under its peak, and a window measures only its part of the clip', () => {
    const pcm = toPcm16([sine(0.5), sine(0.5)]);
    expect(rmsDb(pcm, 8000, 2)).toBeCloseTo(-6.02 - 3.01, 1);
    const half = new Int16Array(pcm.length);
    half.set(pcm.subarray(0, pcm.length / 2));
    expect(rmsDb(half, 8000, 2, 0, 0.5)).toBeCloseTo(-9.03, 1);
    expect(rmsDb(half, 8000, 2, 0.5, 1)).toBe(-Infinity);
    expect(rmsDb(half, 8000, 2)).toBeCloseTo(-9.03 - 3.01, 1);
    expect(rmsDb(half, 8000, 2, 2, 3)).toBe(-Infinity);
  });

  it('S6.1 - samples beyond full scale are clipped when written, and the channels are interleaved', () => {
    const pcm = toPcm16([Float32Array.from([2, -2, 0.5]), Float32Array.from([0, 0, -0.5])]);
    expect([...pcm]).toEqual([32767, 0, -32768, 0, 16384, -16384]);
  });

  it('S6.1 - the WAV file has a RIFF header for 16-bit PCM at the rate and channels given, and the samples after it', () => {
    const pcm = Int16Array.from([1, -2, 3, -4, 32767, -32768]);
    const wav = encodeWav(pcm, 44100, 2);
    const view = new DataView(wav.buffer);
    const text = (o: number, n: number) => String.fromCharCode(...wav.subarray(o, o + n));
    expect(wav.length).toBe(44 + 12);
    expect([text(0, 4), text(8, 4), text(12, 4), text(36, 4)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(view.getUint32(4, true)).toBe(36 + 12);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(44100 * 4);
    expect(view.getUint16(32, true)).toBe(4);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(12);
    expect([...Array(6).keys()].map((i) => view.getInt16(44 + i * 2, true))).toEqual([...pcm]);
  });
});

describe('what the preview requires', () => {
  const levels = (peak: number, rms: number, windowRms = rms) => ({ peak, rms, windowRms });

  it('S6.2 - a clip fails when its peak is above -1 dBFS, and passes at -1 dBFS and below', () => {
    expect(PEAK_LIMIT_DB).toBe(-1);
    expect(judgeClip('title', levels(-0.9, -30))).toHaveLength(1);
    expect(judgeClip('title', levels(0, -30))).toHaveLength(1);
    expect(judgeClip('title', levels(Number.NaN, -30))).toHaveLength(1);
    expect(judgeClip('title', levels(-1, -30))).toEqual([]);
    expect(judgeClip('title', levels(-6, -30))).toEqual([]);
    expect(judgeClip('title', levels(-0.5, -30))[0]).toContain('above -1 dBFS');
  });

  it('S6.3 - the planning ambience has to be -40 to -32 dBFS RMS over the whole clip', () => {
    expect(LEVEL_TARGETS.planning).toMatchObject({ min: -40, max: -32, window: false });
    for (const rms of [-40, -36, -32]) expect(judgeClip('planning', levels(-20, rms, -10)), String(rms)).toEqual([]);
    for (const rms of [-40.1, -31.9, -25, -60]) expect(judgeClip('planning', levels(-20, rms, -36)), String(rms)).toHaveLength(1);
  });

  it('S6.4 - the night of each Night I clip has to be -22 to -16 dBFS RMS over its window, and the rest of the clip does not count', () => {
    for (const name of ['night1-loss', 'night1-win']) {
      expect(LEVEL_TARGETS[name]).toMatchObject({ min: -22, max: -16, window: true });
      for (const w of [-22, -19, -16]) expect(judgeClip(name, levels(-4, -40, w)), `${name} ${w}`).toEqual([]);
      for (const w of [-22.1, -15.9, -30, -5]) expect(judgeClip(name, levels(-4, -19, w)), `${name} ${w}`).toHaveLength(1);
    }
    // The title, the rewrite clip and the extra clips have a peak limit only.
    for (const name of ['title', 'night4-rewrite', 'stress', 'sting']) expect(judgeClip(name, levels(-4, -10))).toEqual([]);
  });

  it('S6.2 - a silent clip fails, whatever its peak', () => {
    expect(judgeClip('title', levels(-96, -120))[0]).toContain('silent');
    expect(judgeClip('title', levels(-Infinity, -Infinity))[0]).toContain('silent');
  });

  it('S4.10 - the reduced-motion sting has to be at least 3 dB softer by peak and by RMS', () => {
    expect(STING_SOFTER_DB).toBe(3);
    expect(judgeSting({ peak: -5, rms: -20 }, { peak: -8, rms: -23 })).toEqual([]);
    expect(judgeSting({ peak: -5, rms: -20 }, { peak: -7.9, rms: -23 })).toHaveLength(1);
    expect(judgeSting({ peak: -5, rms: -20 }, { peak: -8, rms: -22.9 })).toHaveLength(1);
    expect(judgeSting({ peak: -5, rms: -20 }, { peak: -5, rms: -20 })[0]).toContain('not 3 dB');
  });

  it('S6.1 - the script uses these rules, exits with an error when one fails, writes WAV files to out/audio-preview and out/ is ignored', () => {
    const root = join(import.meta.dirname, '../../..');
    const script = readFileSync(join(root, 'scripts/audio-preview.mjs'), 'utf8');
    for (const word of ['judgeClip', 'judgeSting', 'process.exit(1)', 'out/audio-preview', 'writeFileSync', 'OfflineAudioContext'.length > 0 ? 'chromium' : '']) expect(script, word).toContain(word);
    expect(readFileSync(join(root, '.gitignore'), 'utf8').split('\n')).toContain('out/');
    const page = readFileSync(join(root, 'scripts/audio-preview/page.ts'), 'utf8');
    expect(page).toContain('new OfflineAudioContext');
    expect(page).toContain('StepClock');
  });
});
