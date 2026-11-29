import { describe, expect, it } from 'vitest';
import { NIGHT_1, buildWorld } from '../src/levels';
import { makeCamera } from '../src/render/camera';
import { DUST_COUNT, drawDust, dustMotes } from '../src/render/ambient';
import { moonShaft } from '../src/render/light';
import { drawCurtains } from '../src/render/walls';
import { Materials } from '../src/render/materials';
import { Scene, mapInfo } from '../src/render/scene';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

const map = mapInfo(buildWorld(NIGHT_1));
const cam = makeCamera(map, 800, 700);

describe('life in the room', () => {
  it('A1.3: dust drifts inside the moonbeam: every mote is within the shaft, at every moment', () => {
    const [a, b, c, d] = moonShaft(5, 4.8);
    const xs = [a!.x, b!.x, c!.x, d!.x];
    const lo = { x: Math.min(...xs) - 0.1, x1: Math.max(...xs) + 0.1, y: 0.9, y1: 4.9 };
    for (const t of [0, 1000, 17000, 52000, 123456]) {
      const motes = dustMotes(5, 4.8, t);
      expect(motes).toHaveLength(DUST_COUNT);
      for (const m of motes) {
        expect(m.x).toBeGreaterThan(lo.x);
        expect(m.x).toBeLessThan(lo.x1);
        expect(m.y).toBeGreaterThan(lo.y);
        expect(m.y).toBeLessThan(lo.y1);
        expect(m.z).toBeGreaterThan(0);
        expect(m.z).toBeLessThan(1.4);
        expect(m.alpha).toBeGreaterThanOrEqual(0);
        expect(m.alpha).toBeLessThan(0.5);
      }
    }
  });

  it('A1.3: the dust moves with time and rises, and the same time gives the same dust', () => {
    expect(dustMotes(5, 4.8, 3000)).toEqual(dustMotes(5, 4.8, 3000));
    const a = dustMotes(5, 4.8, 0);
    const b = dustMotes(5, 4.8, 9000);
    expect(b).not.toEqual(a);
    const risen = b.filter((m, i) => m.z > a[i]!.z).length;
    expect(risen).toBeGreaterThan(DUST_COUNT / 2);
  });

  it('A1.3: dust is drawn small and added to the light, one dot for each mote, and not at all when its strength is 0', () => {
    const { ctx, calls } = fakeContext();
    drawDust(ctx, cam, 5, 4.8, 500, 1);
    expect(calls.filter((c) => c[0] === 'fillRect')).toHaveLength(DUST_COUNT);
    expect(calls.find((c) => c[0] === 'set:globalCompositeOperation')![1]).toBe('lighter');
    for (const c of calls.filter((c) => c[0] === 'fillRect')) expect(c[3] as number).toBeLessThan(6);
    const none = fakeContext();
    drawDust(none.ctx, cam, 5, 4.8, 500, 0);
    expect(none.calls).toHaveLength(0);
  });

  it('A4.5: under reduced motion the dust, the curtains and the flicker are constant: two frames at different times draw the same', () => {
    const world = buildWorld(NIGHT_1);
    const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
    const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => true, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
    scene.resize(600);
    scene.setWorld(world, { animate: false });
    scene.draw(0);
    const plain = (calls: Call[]) => calls.map((c) => c.map((a) => (typeof a === 'object' && a !== null ? '[object]' : a)));
    canvas.calls.length = 0;
    scene.draw(4000);
    const a = plain(canvas.calls);
    canvas.calls.length = 0;
    scene.draw(9000);
    expect(plain(canvas.calls)).toEqual(a);
  });

  it('A1.3: the curtains stir with time, and hang still without it', () => {
    const m = new Materials(() => fakeSurface());
    const row = (sway: number) => {
      const { ctx, calls } = fakeContext();
      drawCurtains(ctx, cam, 5, m, sway);
      return calls.filter((c) => c[0] === 'drawImage').map((c) => c[6] as number);
    };
    expect(row(0)).toEqual(row(0));
    expect(row(0.012)).not.toEqual(row(0));
    expect(row(0.012)).not.toEqual(row(-0.012));
  });
});
