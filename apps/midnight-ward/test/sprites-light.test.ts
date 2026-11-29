import { describe, expect, it } from 'vitest';
import { NIGHT_1, buildWorld } from '../src/levels';
import { makeCamera } from '../src/render/camera';
import { rim, shadowFor, upright } from '../src/render/sprites';
import { fakeContext } from './fixtures/fake-canvas';

const cam = makeCamera({ w: 9, h: 8 }, 800, 700);
const shadowCall = (light?: { lit: number; side: -1 | 1 }) => {
  const { ctx, calls } = fakeContext();
  upright(ctx, cam, 4, 4, { shadow: 0.26, shadowAlpha: 0.3, light }, () => {});
  return {
    alpha: Number(/, ([\d.]+)\)$/.exec(String(calls.find((c) => c[0] === 'set:fillStyle')![1]))![1]),
    ellipse: calls.find((c) => c[0] === 'ellipse')! as unknown as [string, number, number, number, number],
  };
};

describe('sprites lit by the candle', () => {
  it('A2.6: the contact shadow is lighter and shorter near the candle, and darker and longer far from it', () => {
    const near = shadowCall({ lit: 1, side: 1 });
    const far = shadowCall({ lit: 0, side: 1 });
    expect(near.alpha).toBeLessThan(far.alpha);
    expect(near.ellipse[3]).toBeLessThan(far.ellipse[3]);
    expect(shadowFor(0.3).alpha).toBe(0.3);
    expect(shadowCall().alpha).toBeCloseTo(0.3, 9);
  });

  it('A2.6: the shadow falls away from the candle: a candle to the east pushes it west', () => {
    const east = shadowCall({ lit: 0.5, side: 1 });
    const west = shadowCall({ lit: 0.5, side: -1 });
    expect(east.ellipse[1]).toBeLessThan(west.ellipse[1]);
  });

  it('A2.6: a warm rim is drawn on the side of the candle, as strong as the sprite is lit, and none where the candle does not reach', () => {
    const bounds = { x0: -0.3, x1: 0.3, y0: -0.9, y1: 0 };
    const rimOf = (lit: number, side: -1 | 1) => {
      const { ctx, calls } = fakeContext();
      rim(ctx, { lit, side }, bounds, () => ctx.rect(-0.3, -0.9, 0.6, 0.9));
      return calls;
    };
    const east = rimOf(0.8, 1);
    const grad = east.find((c) => c[0] === 'createLinearGradient')!;
    expect(grad[1]).toBe(0.3);
    expect(rimOf(0.8, -1).find((c) => c[0] === 'createLinearGradient')![1]).toBe(-0.3);
    expect(east.find((c) => c[0] === 'addColorStop')![2]).toBe('rgba(255, 196, 120, 0.496)');
    expect(east.map((c) => c[0]).indexOf('clip')).toBeLessThan(east.map((c) => c[0]).indexOf('fillRect'));
    expect(rimOf(0, 1)).toHaveLength(0);
    const { ctx, calls } = fakeContext();
    rim(ctx, undefined, bounds, () => {});
    expect(calls).toHaveLength(0);
    expect(buildWorld(NIGHT_1).actors.length).toBeGreaterThan(0);
  });
});
