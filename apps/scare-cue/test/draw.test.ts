import { describe, expect, it } from 'vitest';
import { runCheck } from '../src/check';
import { CARDS } from '../src/level';
import { BLOOD, FLASH_MS, PHOSPHOR, drawMonitor, glideOf, layoutFor, recLit } from '../src/monitor/draw';
import type { Fx } from '../src/monitor/draw';
import { monitorFrame } from '../src/monitor/frame';
import type { MonitorMode } from '../src/monitor/frame';
import { fillNoise, mulberry32 } from '../src/monitor/noise';
import { freshRules, insertRule } from '../src/rules';
import type { Rules } from '../src/rules';
import { fakeCtx } from './fixtures/fake-ctx';

const rule = (id: string) => CARDS.find((c) => c.id === id)!.rule;
const withRules = (...entries: [string, number, string][]): Rules => {
  let rules = freshRules();
  for (const [actor, at, id] of entries) rules = insertRule(rules, actor, at, rule(id))!;
  return rules;
};
const unsafe = runCheck(freshRules()).footage.recording;
const safe = runCheck(withRules(['exit light', 0, 'exit-light-fix'], ['jump-scare', 0, 'jump-scare-fix'])).footage.recording;
const s1 = runCheck(withRules(['jump-scare', 0, 'jump-scare-fix'])).footage.recording;
const noise = {} as CanvasImageSource;
const layout = layoutFor(600, { w: 9, h: 7 }, 1);
const fx = (over: Partial<Fx> = {}): Fx => ({ now: 1000, since: 1000, reduced: false, noise, ...over });

function draw(recording = unsafe, cursor = 0, mode: MonitorMode = 'footage', over: Partial<Fx> = {}, narrow = false) {
  const rec = fakeCtx();
  drawMonitor(rec.ctx, narrow ? layoutFor(335, { w: 9, h: 7 }, 2) : layout, monitorFrame(recording, cursor, mode), fx(over));
  return rec;
}
const texts = (r: ReturnType<typeof fakeCtx>) => r.of('fillText').map((c) => String(c[1]));

describe('monitor layout', () => {
  it('C5.6: the picture fits the container from 375 px wide down, and the canvas is never wider than its container', () => {
    for (const container of [335, 343, 480, 600, 900, 1100]) {
      const l = layoutFor(container, { w: 9, h: 7 });
      expect(l.width).toBeLessThanOrEqual(container);
      expect(l.width).toBeGreaterThan(container - 9);
      expect(l.height).toBe(l.head + l.tile * 7);
    }
    expect(layoutFor(335, { w: 9, h: 7 }).narrow).toBe(true);
    expect(layoutFor(900, { w: 9, h: 7 }).narrow).toBe(false);
  });

  it('C5.6: the pixel ratio is the device\'s, from 1 to 2', () => {
    expect([0, 1, 1.5, 2, 3].map((d) => layoutFor(600, { w: 9, h: 7 }, d).dpr)).toEqual([1, 1, 1.5, 2, 2]);
  });
});

describe('drawing the monitor', () => {
  it('C5.1: the picture is phosphor green on near black, with a camera label, the timecode and the bell counter', () => {
    const r = draw(unsafe, 1);
    expect(r.sets('fillStyle')).toContain(PHOSPHOR);
    expect(r.sets('fillStyle')[0]).toBe('#030503');
    const t = texts(r);
    expect(t).toContain('CAM 02 \u00B7 GARAGE HAUNT');
    expect(t).toContain('20:00:05  BELL 01/12');
  });

  it('C5.1: the timecode and bell counter follow the bell', () => {
    expect(texts(draw(unsafe, 2))).toContain('20:00:10  BELL 02/12');
    expect(texts(draw(safe, 11, 'clear'))).toContain('20:00:55  BELL 11/12');
  });

  it('C5.1: scanlines are drawn every third row, then the noise, then the vignette, in that order, last of all', () => {
    const r = draw();
    const rows = r.of('fillRect').filter((c) => c[4] === 1 && c[1] === 0 && c[3] === layout.width);
    expect(rows.length).toBe(Math.ceil(layout.height / 3));
    expect(rows[1]![2]).toBe(3);
    const lastCalls = r.calls.map((c) => c[0]).filter((n) => ['drawImage', 'createRadialGradient'].includes(n));
    expect(lastCalls.at(-2)).toBe('drawImage');
    expect(lastCalls.at(-1)).toBe('createRadialGradient');
    expect(r.count('drawImage')).toBe(1);
  });

  it('C5.1: without a noise tile no noise is drawn', () => {
    expect(draw(unsafe, 0, 'footage', { noise: null }).count('drawImage')).toBe(0);
  });

  it('C5.1: a narrow monitor shortens the label and drops the timecode', () => {
    const t = texts(draw(unsafe, 1, 'footage', {}, true));
    expect(t).toContain('CAM 02');
    expect(t).toContain('BELL 01/12');
    expect(t.some((s) => s.includes('20:00'))).toBe(false);
  });

  it('C5.1: the REC dot is blood red and blinks on the half-seconds', () => {
    const dotCalls = (now: number) => {
      const r = draw(unsafe, 0, 'footage', { now });
      const arcs = r.calls.filter((c) => c[0] === 'arc' && c[4] === 0 && c[5] === Math.PI * 2);
      return { r, arcs };
    };
    const lit = dotCalls(0);
    const dark = dotCalls(700);
    expect(lit.arcs.length).toBe(dark.arcs.length + 1);
    expect(lit.r.sets('fillStyle')).toContain(BLOOD);
  });

  it('C5.1: there is no REC dot while on standby', () => {
    const standby = draw(unsafe, 0, 'standby', { now: 0 });
    expect(texts(standby)).toContain('STANDBY');
    expect(standby.sets('fillStyle')).not.toContain(BLOOD);
  });

  it('C5.1: while searching the label says so, and the dot is on', () => {
    const r = draw(unsafe, 0, 'searching', { now: 700 });
    expect(texts(r)).toContain('SEARCHING EVERY PATH\u2026');
    expect(r.sets('fillStyle')).toContain(BLOOD);
  });

  it('C5.2: the house is drawn tile by tile from the map, with floor and walls', () => {
    const r = draw(unsafe, 0, 'standby');
    const frame = monitorFrame(unsafe, 0, 'standby');
    const tiles = r.of('fillRect').filter((c) => c[3] === layout.tile && c[4] === layout.tile && c[2] !== undefined);
    expect(tiles.length).toBeGreaterThanOrEqual(frame.map.w * frame.map.h);
    expect(r.sets('fillStyle')).toEqual(expect.arrayContaining(['#0d1a11', '#0f1d13', '#040605']));
  });

  it('C5.2: the exit light says EXIT, glows when on, and goes dark when off', () => {
    const on = draw(unsafe, 0);
    expect(texts(on)).toContain('EXIT');
    expect(on.sets('fillStyle')).toContain('#b9ffcb');
    expect(on.sets('fillStyle')).not.toContain('rgba(0, 0, 0, 0.4)');
    const last = s1.frames.length - 1;
    const off = draw(s1, last);
    expect(off.sets('fillStyle')).toContain('#1b2a1f');
    expect(off.sets('fillStyle')).not.toContain('#b9ffcb');
    expect(off.sets('fillStyle')).toContain('rgba(0, 0, 0, 0.4)');
  });

  it('C5.2: fog puffs are drawn when the fog is on, and none when it is off', () => {
    const puffs = (r: ReturnType<typeof fakeCtx>) => r.of('createRadialGradient').length;
    const off = puffs(draw(s1, 0));
    const on = puffs(draw(s1, s1.frames.length - 1));
    expect(on - off).toBeGreaterThanOrEqual(26 - 1); // 26 puffs, minus the glow of the light that goes out
    expect(texts(draw(s1, 0))).toContain('FOG');
  });

  it('C5.2: the jump-scare pops out of its box on the bell it triggers, and not on a bell it does not', () => {
    const headY = (r: ReturnType<typeof fakeCtx>) => r.of('translate')[0]![2] as number;
    const resting = headY(draw(unsafe, 0));
    const start = headY(draw(unsafe, 2, 'footage', { since: 0 }));
    const half = headY(draw(unsafe, 2, 'footage', { since: 80 }));
    const popped = headY(draw(unsafe, 2, 'footage', { since: 1000 }));
    expect(start).toBe(resting);
    expect(half).toBeGreaterThan(start);
    expect(popped).toBeGreaterThan(half);
    // Bell 0 never triggers, so the head stays in its box whatever the time.
    expect(headY(draw(unsafe, 0, 'footage', { since: 1000 }))).toBe(resting);
  });

  it('C5.2: the trail of the walk is a dashed line through the tiles the visitor stood on', () => {
    const r = draw(unsafe, 2);
    expect(r.of('setLineDash')[0]![1]).toEqual([3, 4]);
    expect(r.count('lineTo')).toBeGreaterThanOrEqual(2);
    expect(draw(unsafe, 0).of('setLineDash')).toHaveLength(0);
  });

  it('C5.3: a violation tints the picture in blood red, draws a frame, and writes the property and its short name', () => {
    const r = draw(unsafe, 2);
    expect(r.sets('fillStyle')).toContain('rgba(140, 28, 19, 0.38)');
    expect(r.sets('strokeStyle')).toContain(BLOOD);
    expect(texts(r)).toContain('S2 VIOLATED \u00B7 NO SCARE WITHIN REACH');
  });

  it('C5.3: the failure layer is drawn only on a bell with a violation', () => {
    for (const cursor of [0, 1]) {
      const r = draw(unsafe, cursor);
      expect(r.sets('fillStyle')).not.toContain('rgba(140, 28, 19, 0.38)');
      expect(texts(r).some((s) => s.includes('VIOLATED'))).toBe(false);
    }
    const clear = draw(safe, 12, 'clear');
    expect(clear.sets('fillStyle')).not.toContain('rgba(140, 28, 19, 0.38)');
    expect(texts(clear)).toContain('ALL PATHS CLEAR');
    expect(texts(clear)).toContain('SAMPLE WALK \u00B7 ONE OF THE PATHS CHECKED');
  });

  it('C5.3: the S1 walk writes S1 and its short name', () => {
    expect(texts(draw(s1, s1.frames.length - 1))).toContain('S1 VIOLATED \u00B7 NO FOG IN THE DARK');
  });

  it('C5.3: blood red is used only for the REC dot and the failure layer', () => {
    for (const [rec, cursor, mode] of [[safe, 12, 'clear'], [safe, 5, 'clear'], [unsafe, 0, 'standby']] as const) {
      const r = draw(rec, cursor, mode);
      const bloody = [...r.sets('fillStyle'), ...r.sets('strokeStyle')].filter((c) => String(c).includes('140, 28, 19') || c === BLOOD);
      // Only the REC dot, and never a stroke or a tint.
      expect(bloody.every((c) => c === BLOOD)).toBe(true);
      expect(r.sets('strokeStyle')).not.toContain(BLOOD);
    }
  });
});

describe('motion', () => {
  it('C5.4: the glide of the visitor is eased from 0 to 1 over the step', () => {
    const g = (since: number) => glideOf({ since, reduced: false });
    expect(g(0)).toBe(0);
    expect(g(10_000)).toBe(1);
    expect(g(260)).toBeCloseTo(0.5, 2);
    expect(g(100)).toBeLessThan(g(300));
  });

  it('C5.5: with reduced motion the visitor is already on its tile, the dot is steady and nothing flashes', () => {
    expect(glideOf({ since: 0, reduced: true })).toBe(1);
    expect([0, 300, 700, 1300].every((now) => recLit({ now, reduced: true }))).toBe(true);
    expect([0, 700].map((now) => recLit({ now, reduced: false }))).toEqual([true, false]);
    const flash = (reduced: boolean) => draw(unsafe, 2, 'footage', { since: 10, reduced }).sets('fillStyle').filter((c) => String(c).startsWith('rgba(230, 255, 235'));
    expect(flash(false)).toHaveLength(1);
    expect(flash(true)).toHaveLength(0);
    expect(FLASH_MS).toBeGreaterThan(10);
  });

  it('C5.5: with reduced motion two frames drawn at different times are drawn with the same calls', () => {
    for (const [rec, cursor, mode] of [[unsafe, 2, 'footage'], [s1, 5, 'footage'], [safe, 7, 'clear']] as const) {
      const a = draw(rec, cursor, mode, { reduced: true, now: 0, since: 0 });
      const b = draw(rec, cursor, mode, { reduced: true, now: 123_456, since: 99_999 });
      expect(b.calls).toEqual(a.calls);
    }
  });

  it('C5.5: without reduced motion the picture does move: the fog drifts and the glide changes the visitor', () => {
    const a = draw(s1, 5, 'footage', { now: 0, since: 100 });
    const b = draw(s1, 5, 'footage', { now: 1200, since: 400 });
    expect(b.calls).not.toEqual(a.calls);
  });
});

describe('noise', () => {
  it('C5.1: the noise is seeded: the same seed gives the same bytes, another seed gives other bytes', () => {
    const bytes = (seed: number) => {
      const data = new Uint8ClampedArray(64 * 4);
      fillNoise(data, mulberry32(seed), 0.5);
      return [...data];
    };
    expect(bytes(7)).toEqual(bytes(7));
    expect(bytes(7)).not.toEqual(bytes(8));
    const strong = new Uint8ClampedArray(16 * 4);
    fillNoise(strong, mulberry32(1), 1);
    const weak = new Uint8ClampedArray(16 * 4);
    fillNoise(weak, mulberry32(1), 0.1);
    const alpha = (d: Uint8ClampedArray) => d.filter((_, i) => i % 4 === 3).reduce((a, b) => a + b, 0);
    expect(alpha(strong)).toBeGreaterThan(alpha(weak));
  });
});
