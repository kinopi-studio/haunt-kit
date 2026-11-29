import { describe, expect, it } from 'vitest';
import { NIGHT_1, buildWorld } from '../src/levels';
import { MOTES_PER_GHOST, dawnMotes, ghostFade } from '../src/render/ambient';
import { makeCamera, project } from '../src/render/camera';
import { LightLayer, lightList, sweepRadius } from '../src/render/light';
import { CAUGHT_MS, DAWN_MS, Scene, mapInfo } from '../src/render/scene';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

function rig(reduced = false) {
  const world = buildWorld(NIGHT_1);
  const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
  const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => reduced, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
  scene.resize(600);
  // A ghost stands on the girl's tile, as at the end of a lost night.
  world.actors[1]!.pos = { ...world.actors[0]!.pos };
  scene.setWorld(world, { animate: false });
  const frame = (now: number): Call[] => {
    canvas.calls.length = 0;
    scene.draw(now);
    return [...canvas.calls];
  };
  return { scene, world, canvas, frame };
}

/** The scale applied to the lunging ghost: the largest `scale` call with two equal arguments above the camera's own. */
const ghostScales = (calls: Call[]): number[] => calls.filter((c) => c[0] === 'scale' && c[1] === c[2] && (c[1] as number) > 1 && (c[1] as number) < 1.5 && (c[1] as number) !== 1.22).map((c) => c[1] as number);

describe('capture', () => {
  it('A5.2: the ghost on the girl lunges: it grows toward 1.45 times its size and comes toward the camera, over CAUGHT_MS', () => {
    const r = rig();
    r.scene.setPhase('caught', 0);
    // `upright` translates to the feet, scales to the depth, and then the lunge scales again: the translate is two calls before it.
    const feetY = (calls: Call[]) => {
      const at = calls.findIndex((c, i) => i > 1 && c[0] === 'scale' && c[1] === c[2] && ghostScales([c]).length > 0 && calls[i - 2]![0] === 'translate');
      return [calls[at - 2]![2] as number];
    };
    const early = r.frame(120);
    const mid = r.frame(CAUGHT_MS * 0.5);
    const late = r.frame(CAUGHT_MS + 100);
    const peak = (calls: Call[]) => Math.max(0, ...ghostScales(calls).filter((s) => s > 1.001));
    expect(peak(early)).toBeLessThan(peak(mid));
    expect(peak(mid)).toBeLessThan(peak(late));
    expect(peak(late)).toBeCloseTo(1.45, 6);
    // It comes toward the camera: its feet are lower on the board.
    expect(Math.max(...feetY(late))).toBeGreaterThan(Math.max(...feetY(early)));
  });

  it('A5.2: its mouth opens as it lunges', () => {
    const r = rig();
    r.scene.setPhase('caught', 0);
    // The mouth is the last ellipse of the ghost: it is drawn before the hollow glow of the bed, so read it by its dark fill.
    const mouths = (calls: Call[]) => calls.map((c, i) => (c[0] === 'set:fillStyle' && /^rgba\(8, 20, 24, \.9\)/.test(String(c[1])) ? calls[i + 2] : null)).filter((c): c is Call => !!c && c[0] === 'ellipse').map((c) => c[4] as number);
    const early = Math.max(...mouths(r.frame(10)));
    const late = Math.max(...mouths(r.frame(CAUGHT_MS + 100)));
    expect(late).toBeGreaterThan(early);
  });

  it('A5.2: the room darkens and a red vignette pulses once (the vignette of the post layer)', () => {
    const r = rig();
    r.scene.setPhase('caught', 0);
    let t = 0;
    for (let i = 0; i < 100; i++) r.scene.draw((t += 33));
    expect(r.scene.currentDarkness).toBeGreaterThan(0.7);
    const red = (calls: Call[]) => calls.some((c) => c[0] === 'addColorStop' && /140, 28, 19/.test(String(c[2])));
    expect(red(r.frame(t + 33))).toBe(true);
    const calm = rig();
    expect(red(calm.frame(100))).toBe(false);
  });

  it('A5.4: under reduced motion the capture shows its final state at the first frame', () => {
    const r = rig(true);
    r.scene.setPhase('caught', 0);
    const first = r.frame(0);
    expect(Math.max(...ghostScales(first))).toBeCloseTo(1.45, 6);
    expect(r.scene.currentDarkness).toBeCloseTo(0.8, 6);
    expect(first.some((c) => c[0] === 'addColorStop' && /140, 28, 19/.test(String(c[2])))).toBe(true);
  });
});

describe('dawn', () => {
  it('A5.3: warm light sweeps in from the window and spreads: nothing at first, the whole board by the end', () => {
    expect(sweepRadius(0, 800, 700)).toBe(0);
    let last = 0;
    for (let k = 0.1; k <= 1.001; k += 0.1) {
      const r = sweepRadius(k, 800, 700);
      expect(r).toBeGreaterThan(last);
      last = r;
    }
    expect(sweepRadius(1, 800, 700)).toBeGreaterThan(Math.hypot(800, 700));
    const map = mapInfo(buildWorld(NIGHT_1));
    const cam = makeCamera(map, 800, 700);
    const sweepFrom = (dawn: number) => {
      const layer = new LightLayer(() => fakeSurface());
      const main = fakeContext();
      layer.draw(main.ctx, cam, { darkness: 0.08, dawn, lights: lightList({ girl: { x: 4, y: 4 }, ghosts: [], candles: [] }, 0), windowCol: 5, width: 800, height: 700, floorRows: map.h });
      return main.calls.filter((c) => c[0] === 'createRadialGradient');
    };
    expect(sweepFrom(0.5).length).toBe(sweepFrom(0).length + 1);
    const sweep = sweepFrom(0.5).at(-1)!;
    // It starts at the window.
    const glass = project(cam, 5.5, 1, 0.9);
    expect(sweep[1] as number).toBeCloseTo(glass.X, 0);
    expect(Math.abs((sweep[2] as number) - glass.Y)).toBeLessThan(30);
    expect(sweep[6] as number).toBeGreaterThan(sweepFrom(0.2).at(-1)![6] as number);
  });

  it('A5.3: ghosts dissolve: whole at first, thinner, then gone; and they turn into motes that rise and fade', () => {
    expect(ghostFade(0)).toBe(1);
    expect(ghostFade(0.1)).toBe(1);
    expect(ghostFade(0.9)).toBe(0);
    let last = 1;
    for (let k = 0.1; k <= 0.9; k += 0.05) {
      expect(ghostFade(k)).toBeLessThanOrEqual(last);
      last = ghostFade(k);
    }
    expect(dawnMotes(3, 1, 1, 0)).toEqual([]);
    expect(dawnMotes(3, 1, 1, 1)).toEqual([]);
    const early = dawnMotes(3, 1, 1, 0.3);
    const later = dawnMotes(3, 1, 1, 0.7);
    expect(early.length).toBeGreaterThan(0);
    expect(later.length).toBeGreaterThanOrEqual(early.length);
    expect(later.length).toBeLessThanOrEqual(MOTES_PER_GHOST);
    const mean = (m: { z: number }[]) => m.reduce((a, b) => a + b.z, 0) / m.length;
    expect(mean(later)).toBeGreaterThan(mean(early));
    expect(Math.max(...dawnMotes(3, 1, 1, 0.95).map((m) => m.alpha))).toBeLessThan(Math.max(...later.map((m) => m.alpha)));
    expect(dawnMotes(3, 1, 1, 0.5)).toEqual(dawnMotes(3, 1, 1, 0.5));
    expect(dawnMotes(4, 1, 1, 0.5)).not.toEqual(dawnMotes(3, 1, 1, 0.5));
  });

  it('A5.3: in the scene the ghosts are drawn at the start of the dawn and have gone by its end', () => {
    const world = buildWorld(NIGHT_1);
    const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
    const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
    scene.resize(600);
    scene.setWorld(world, { animate: false });
    scene.setPhase('dawn', 0);
    const teal = (now: number) => {
      canvas.calls.length = 0;
      scene.draw(now);
      return canvas.calls.filter((c) => c[0] === 'addColorStop' && /^rgba\(222, 252, 247/.test(String(c[2]))).length;
    };
    expect(teal(10)).toBe(2);
    expect(teal(DAWN_MS * 0.5)).toBe(2);
    expect(teal(DAWN_MS + 100)).toBe(0);
  });

  it('A5.4: under reduced motion the dawn is shown at once: the room in morning light, and no ghosts', () => {
    const world = buildWorld(NIGHT_1);
    const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
    const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => true, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
    scene.resize(600);
    scene.setWorld(world, { animate: false });
    scene.setPhase('dawn', 0);
    canvas.calls.length = 0;
    scene.draw(0);
    expect(canvas.calls.filter((c) => c[0] === 'addColorStop' && /^rgba\(222, 252, 247/.test(String(c[2])))).toHaveLength(0);
    expect(scene.currentDarkness).toBeCloseTo(0.08, 6);
    expect(canvas.calls.some((c) => c[0] === 'addColorStop' && /255, 220, 160/.test(String(c[2])))).toBe(true);
  });

  it('A5.5: the camera does not move for a capture or a dawn, and nothing in the frames is random', () => {
    const r = rig();
    const camera = { ...r.scene.camera };
    r.scene.setPhase('caught', 0);
    const a = r.frame(500).length;
    r.scene.setPhase('dawn', 1000);
    r.frame(1500);
    expect(r.scene.camera).toEqual(camera);
    r.scene.setPhase('caught', 5000);
    expect(r.frame(5500).length).toBe(a);
  });
});
