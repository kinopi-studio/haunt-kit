import { describe, expect, it } from 'vitest';
import { drawWisp, silhouetteOf } from '../src/render/sprites';
import type { GhostLook } from '../src/render/sprites';
import { fakeContext } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

const wisp = (look: Partial<GhostLook> = {}) => {
  const { ctx, calls } = fakeContext();
  drawWisp(ctx, { time: 0, phase: 0, highlight: false, ...look });
  return calls;
};
const plain = (calls: Call[]): Call[] => calls.map((c) => c.map((a) => (typeof a === 'object' && a !== null ? '[object]' : a)) as Call);
const count = (calls: Call[], name: string): number => calls.filter((c) => c[0] === name).length;

describe('ghosts', () => {
  it('A4.1: a ghost is translucent: its body is a gradient that is brighter at the top and almost clear at the hem', () => {
    const calls = wisp();
    const stops = calls.filter((c) => c[0] === 'addColorStop').map((c) => String(c[2]));
    const body = stops.filter((c) => /^rgba\((222|160|110),/.test(c));
    expect(body).toHaveLength(3);
    const alpha = (c: string) => Number(/, ([\d.]+)\)$/.exec(c)![1]);
    expect(alpha(body[0]!)).toBeGreaterThan(alpha(body[1]!));
    expect(alpha(body[1]!)).toBeGreaterThan(alpha(body[2]!));
    expect(alpha(body[2]!)).toBeLessThan(0.2);
    for (const c of body) expect(alpha(c)).toBeLessThan(1);
  });

  it('A4.1: it has hollow eyes with a lit rim and a faint glow inside, a mouth, a trail below the hem and a halo', () => {
    const calls = wisp();
    const dark = calls.filter((c) => c[0] === 'set:fillStyle' && /^rgba\(8, 20, 24/.test(String(c[1])));
    expect(dark.length).toBeGreaterThanOrEqual(3);
    expect(calls.filter((c) => c[0] === 'set:strokeStyle' && /200, 255, 250/.test(String(c[1]))).length).toBe(2);
    // The trail: three faint ellipses below the feet (y > 0).
    const trail = calls.filter((c) => c[0] === 'ellipse' && (c[2] as number) > 0);
    expect(trail).toHaveLength(3);
    expect(calls.some((c) => c[0] === 'createRadialGradient')).toBe(true);
  });

  it('A4.1: the hem ripples with time, and stands still when the time is fixed', () => {
    const at = (time: number) => plain(wisp({ time }));
    expect(at(0)).toEqual(at(0));
    expect(at(400)).not.toEqual(at(0));
    const hem = (time: number) => wisp({ time }).filter((c) => c[0] === 'quadraticCurveTo').map((c) => c[2]);
    expect(hem(400)).not.toEqual(hem(0));
  });

  it('A4.1: the mouth opens when the ghost catches her, and it dissolves with its fade', () => {
    const mouth = (open: number) => wisp({ open }).filter((c) => c[0] === 'ellipse').at(-1)! as unknown as number[];
    expect(mouth(1)[4]).toBeGreaterThan(mouth(0)[4]!);
    expect(mouth(1)[3]).toBeGreaterThan(mouth(0)[3]!);
    expect(wisp({ fade: 0.4 }).find((c) => c[0] === 'set:globalAlpha')![1]).toBe(0.4);
    expect(wisp().some((c) => c[0] === 'set:globalAlpha')).toBe(false);
  });

  it('A4.2: Wisp I and Wisp II have different silhouettes: a hooded teardrop with three tails, a taller tattered shape with five', () => {
    const hood = wisp({ kind: 'hood' });
    const tatter = wisp({ kind: 'tatter' });
    expect(plain(hood)).not.toEqual(plain(tatter));
    // The tails of the hem are the curves that end each tooth.
    const tails = (calls: Call[]) => calls.filter((c) => c[0] === 'quadraticCurveTo').length;
    expect(tails(hood)).toBe(3);
    expect(tails(tatter)).toBe(5);
    const top = (calls: Call[]) => Math.min(...calls.filter((c) => c[0] === 'moveTo').map((c) => c[2] as number));
    expect(top(tatter)).toBeLessThan(top(hood));
    // The tattered one has arms that trail, and the hooded one has a dark hood opening instead.
    expect(count(tatter, 'bezierCurveTo')).toBeGreaterThan(count(hood, 'bezierCurveTo') - 4);
    expect(tatter.filter((c) => c[0] === 'set:strokeStyle' && /160, 232, 222/.test(String(c[1])))).toHaveLength(1);
  });

  it('A4.2: the silhouette comes from the numeral or the id, so that the same ghost always has the same one', () => {
    expect(silhouetteOf('I')).toBe('hood');
    expect(silhouetteOf('II')).toBe('tatter');
    expect(silhouetteOf('III')).toBe('hood');
    expect(silhouetteOf('IV')).toBe('tatter');
    expect(silhouetteOf('', 'wisp')).toBe('hood');
    expect(silhouetteOf('', 'wisp-2')).toBe('tatter');
    expect(silhouetteOf('', 'wisp-3')).toBe('hood');
    for (const [n, id] of [['I', 'wisp'], ['II', 'wisp-2'], ['', 'shade']] as const) expect(silhouetteOf(n, id)).toBe(silhouetteOf(n, id));
  });
});

describe('the girl and her bed', () => {
  const top = (calls: Call[]) => Math.min(...calls.filter((c) => c[0] === 'arc' || c[0] === 'ellipse').map((c) => (c[2] as number) - (c[0] === 'arc' ? (c[3] as number) : (c[4] as number))));

  it('A4.3: she is at least 1.3 times as tall as the tallest ghost, and bigger again for the bed scale', async () => {
    const { drawGirl, GHOST_TOP, BED_SCALE } = await import('../src/render/sprites');
    const girl = fakeContext();
    drawGirl(girl.ctx, 0);
    const height = -top(girl.calls);
    const tallest = -Math.min(GHOST_TOP.hood, GHOST_TOP.tatter);
    expect(height / tallest).toBeGreaterThanOrEqual(1.3);
    expect(BED_SCALE).toBeGreaterThan(1);
  });

  it('A4.3: the bed is iron: a headboard with two posts, a top rail and bars, a lower footboard, a pillow and a blanket', async () => {
    const { drawBedBack, drawBedFront, BED } = await import('../src/render/sprites');
    const back = fakeContext();
    drawBedBack(back.ctx);
    const front = fakeContext();
    drawBedFront(front.ctx);
    // Seven bars and two posts in the headboard, and a rail that curves.
    expect(back.calls.filter((c) => c[0] === 'lineTo').length).toBeGreaterThanOrEqual(9);
    expect(back.calls.filter((c) => c[0] === 'quadraticCurveTo').length).toBeGreaterThanOrEqual(2);
    expect(back.calls.some((c) => c[0] === 'roundRect')).toBe(true);
    expect(back.calls.filter((c) => c[0] === 'set:fillStyle' || c[0] === 'addColorStop').map((c) => String(c.at(-1))).some((c) => /efe6cc/.test(c))).toBe(true);
    // The footboard is lower than the headboard, and the blanket is in front.
    expect(Math.abs(BED.foot)).toBeLessThan(Math.abs(BED.head));
    expect(front.calls.filter((c) => c[0] === 'lineTo').length).toBeGreaterThanOrEqual(9);
    expect(front.calls.some((c) => c[0] === 'addColorStop' && /5f4a30/.test(String(c[2])))).toBe(true);
  });

  it('A4.3: the scene draws the headboard and pillow, then the girl, then the blanket and footboard, on every level', async () => {
    const { LEVELS, buildWorld } = await import('../src/levels');
    const { Scene, mapInfo } = await import('../src/render/scene');
    const { fakeSurface } = await import('./fixtures/fake-canvas');
    for (const level of LEVELS) {
      const world = buildWorld(level);
      const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
      const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
      scene.resize(600);
      scene.setWorld(world, { animate: false });
      canvas.calls.length = 0;
      scene.draw(100);
      const at = (re: RegExp) => canvas.calls.findIndex((c) => (c[0] === 'addColorStop' || c[0] === 'set:fillStyle') && re.test(String(c.at(-1))));
      const pillow = at(/efe6cc/);
      const hair = at(/#3a2a1e/);
      const blanket = at(/5f4a30/);
      expect(pillow, level.id).toBeGreaterThan(-1);
      expect(hair, level.id).toBeGreaterThan(pillow);
      expect(blanket, level.id).toBeGreaterThan(hair);
    }
  });

  it('A4.5: the girl\u2019s flame flickers with time, and is the same at the same time', async () => {
    const { drawGirl, GIRL_FLAME } = await import('../src/render/sprites');
    const flame = (time: number) => {
      const { ctx, calls } = fakeContext();
      drawGirl(ctx, 0, 'bed', time);
      return calls.filter((c) => c[0] === 'ellipse' && Math.abs((c[1] as number) - GIRL_FLAME.x) < 0.02 && (c[4] as number) > 0.05).map((c) => [c[1], c[4]]);
    };
    expect(flame(100)).toEqual(flame(100));
    expect(flame(100)).not.toEqual(flame(160));
    expect(flame(0)).toEqual(flame(0));
  });
});
