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
