import { describe, expect, it } from 'vitest';
import { FOG_LAYERS, STILL_GHOST_TIME, TitleScene, ghostAt, paintFog, titleLayout } from '../src/render/title';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

function title(reduced = false) {
  const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
  const made: ReturnType<typeof fakeSurface>[] = [];
  const scene = new TitleScene(canvas, () => {
    const s = fakeSurface();
    made.push(s);
    return s;
  }, { reduced: () => reduced, dpr: () => 1 });
  scene.resize(1280, 720);
  const frame = (now: number): Call[] => {
    canvas.calls.length = 0;
    scene.draw(now);
    return [...canvas.calls];
  };
  return { scene, canvas, frame, made };
}
const plain = (calls: Call[]): Call[] => calls.map((c) => c.map((a) => (typeof a === 'object' && a !== null ? '[object]' : a)) as Call);

describe('the title picture', () => {
  it('A8.1: the layout puts the window and the bed on the right of a wide window, and under the title of a tall one, inside the canvas', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [375, 812], [768, 1024]] as const) {
      const L = titleLayout(w, h);
      expect(L.pane.x, `${w}x${h}`).toBeGreaterThan(0);
      expect(L.pane.x + L.pane.w).toBeLessThan(w);
      expect(L.pane.y).toBeGreaterThan(0);
      expect(L.pane.y + L.pane.h).toBeLessThan(L.floorY);
      expect(L.bed.x).toBeGreaterThan(0);
      expect(L.bed.x).toBeLessThan(w);
      expect(L.bed.y).toBeLessThanOrEqual(h);
      expect(L.bed.k).toBeGreaterThan(20);
      expect(L.wide).toBe(w >= h * 1.05);
      if (L.wide) expect(L.bed.x).toBeGreaterThan(w * 0.45);
      else expect(L.pane.y).toBeGreaterThan(h * 0.4);
    }
  });

  it('A8.1: a ghost drifts slowly past the window: from one side of the glass to the other, then round again, and stands in the glass at first', () => {
    const L = titleLayout(1920, 1080);
    const size = L.pane.h * 0.5;
    const at = (t: number) => ghostAt(L.pane, t, size);
    expect(at(0).x).toBeGreaterThan(L.pane.x);
    expect(at(0).x).toBeLessThan(L.pane.x + L.pane.w);
    const xs = [0, 4000, 8000, 12000, 16000].map((t) => at(t).x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
    // Slow: a few tens of pixels a second.
    expect((xs[1]! - xs[0]!) / 4).toBeLessThan(40);
    expect(at(26000).x).toBeCloseTo(at(0).x, 6);
    expect(at(0).y).toBeGreaterThan(L.pane.y);
    expect(at(STILL_GHOST_TIME).x).toBeGreaterThan(L.pane.x);
  });

  it('A8.1: fog is made of soft blobs painted from a seed, and has three layers that drift at different speeds and heights', () => {
    const a = fakeContext();
    const b = fakeContext();
    paintFog(a.ctx, 600, 300, 'title-fog');
    paintFog(b.ctx, 600, 300, 'title-fog');
    expect(plain(a.calls)).toEqual(plain(b.calls));
    expect(a.calls.filter((c) => c[0] === 'createRadialGradient').length).toBeGreaterThanOrEqual(26);
    expect(FOG_LAYERS).toHaveLength(3);
    expect(new Set(FOG_LAYERS.map((l) => l.speed)).size).toBe(3);
    expect(new Set(FOG_LAYERS.map((l) => l.lift)).size).toBe(3);
    expect(FOG_LAYERS.some((l) => l.speed < 0) && FOG_LAYERS.some((l) => l.speed > 0)).toBe(true);
  });

  it('A8.1 / A8.2: the picture is lit and graded by the light and post layers of the ward: a multiply, a lighter, grain', () => {
    const t = title();
    const calls = t.frame(1000);
    const ops = calls.filter((c) => c[0] === 'set:globalCompositeOperation').map((c) => c[1]);
    expect(ops).toContain('multiply');
    expect(ops.filter((o) => o === 'lighter').length).toBeGreaterThanOrEqual(3);
    // The light map is a small surface of its own, and the post layer's grain is a tile.
    expect(t.made.some((s) => s.calls.some((c) => c[0] === 'set:globalCompositeOperation' && c[1] === 'multiply'))).toBe(true);
    expect(calls.filter((c) => c[0] === 'drawImage').length).toBeGreaterThan(8);
    // The girl is drawn with her candle, and the ghost behind the glass, before the frame of the window.
    expect(calls.some((c) => c[0] === 'set:fillStyle' && c[1] === '#f2a541')).toBe(true);
    const clip = calls.findIndex((c) => c[0] === 'clip');
    expect(clip).toBeGreaterThan(-1);
  });

  it('A8.2 / A5.4: the picture moves with time, and under reduced motion it is one still frame: the ghost stands in the window and nothing else changes', () => {
    const moving = title();
    expect(plain(moving.frame(2000))).not.toEqual(plain(moving.frame(7000)));
    const still = title(true);
    expect(plain(still.frame(2000))).toEqual(plain(still.frame(9000)));
    // The ghost is in the glass at that frame.
    const L = titleLayout(1280, 720);
    const translate = still.frame(0).filter((c) => c[0] === 'translate').map((c) => c[1] as number);
    const ghost = ghostAt(L.pane, STILL_GHOST_TIME, L.pane.h * 0.5);
    expect(translate.some((x) => Math.abs(x - ghost.x) < 0.01)).toBe(true);
  });

  it('A8.2: under reduced motion the loop draws once and then only when something changes', () => {
    const g = globalThis as unknown as { requestAnimationFrame: (f: (n: number) => void) => number; cancelAnimationFrame: (n: number) => void };
    const saved = [g.requestAnimationFrame, g.cancelAnimationFrame];
    const frames: ((n: number) => void)[] = [];
    g.requestAnimationFrame = (f) => frames.push(f);
    g.cancelAnimationFrame = () => {};
    try {
      const calm = title(true);
      let drawn = 0;
      const original = calm.scene.draw.bind(calm.scene);
      calm.scene.draw = (now: number) => {
        drawn++;
        original(now);
      };
      calm.scene.start();
      for (let i = 0; i < 20; i++) frames.shift()!(1000 + i * 16);
      expect(drawn).toBe(1);
      calm.scene.resize(900, 700);
      frames.shift()!(5000);
      expect(drawn).toBe(2);
      calm.scene.stop();
      const live = title(false);
      let drawnLive = 0;
      const originalLive = live.scene.draw.bind(live.scene);
      live.scene.draw = (now: number) => {
        drawnLive++;
        originalLive(now);
      };
      frames.length = 0;
      live.scene.start();
      for (let i = 0; i < 10; i++) frames.shift()!(1000 + i * 16);
      expect(drawnLive).toBe(10);
      live.scene.stop();
    } finally {
      [g.requestAnimationFrame, g.cancelAnimationFrame] = saved as [typeof g.requestAnimationFrame, typeof g.cancelAnimationFrame];
    }
  });

  it('A8.3: the title text is still there: the name, the line, a Begin button and the sound toggle (the screen tests check them)', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const text = readFileSync(join(import.meta.dirname, '../src/screens/title.ts'), 'utf8');
    for (const phrase of ['Midnight Ward', 'A ghost that obeys its spec.', "'Begin'", 'soundButtons']) expect(text).toContain(phrase);
    // It builds no play scene and no board.
    expect(text).not.toMatch(/makeScene|recordRun|buildWorld/);
  });
});
