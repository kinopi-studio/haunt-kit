import type { Surface } from '../../src/render/surface';

export type Call = [name: string, ...args: unknown[]];

/** A 2D context that records every call and every property it is given. Gradients and text measures return stubs. */
export function fakeContext(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const state: Record<string, unknown> = { globalCompositeOperation: 'source-over', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px sans-serif' };
  const ctx = new Proxy(state, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      return (...args: unknown[]) => {
        calls.push([prop, ...args]);
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return { addColorStop: (...a: unknown[]) => calls.push(['addColorStop', ...a]) };
        if (prop === 'measureText') return { width: String(args[0]).length * 6 };
        return undefined;
      };
    },
    set(target, prop: string, value) {
      target[prop] = value;
      calls.push([`set:${prop}`, value]);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

export interface FakeSurface extends Surface {
  ctx: CanvasRenderingContext2D;
  calls: Call[];
}

export function fakeSurface(): FakeSurface {
  const { ctx, calls } = fakeContext();
  return { width: 0, height: 0, ctx, calls, getContext: () => ctx };
}

export const names = (calls: Call[]): string[] => calls.map((c) => c[0]);

/**
 * The boxes of the paper tags in a recording. A tag is a wavy path of quadratic curves that is filled (parchment-everywhere PE2.5): its box is the box of the
 * curves' control points, which lie within a pixel of the tag's rectangle. The same path is also clipped and stroked for the burnt edge; only a filled one counts.
 */
export function tagBoxes(calls: Call[]): { x: number; y: number; w: number; h: number }[] {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  let points: [number, number][] = [];
  for (const call of calls) {
    if (call[0] === 'beginPath') points = [];
    else if (call[0] === 'quadraticCurveTo') points.push([call[1] as number, call[2] as number]);
    else if (call[0] === 'fill' && points.length >= 8) {
      const xs = points.map((p) => p[0]);
      const ys = points.map((p) => p[1]);
      out.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
      points = [];
    }
  }
  return out;
}

/**
 * The strokes of a recording that outline something: a stroke that is neither clipped to the paper it darkens (the burnt edge of a tag, which only darkens
 * inward) nor the linen thread through its hole. A tag has none.
 */
export function strayStrokes(calls: Call[]): Call[] {
  const stray: Call[] = [];
  let clipped = false;
  let colour = '';
  for (const call of calls) {
    if (call[0] === 'clip') clipped = true;
    else if (call[0] === 'restore') clipped = false;
    else if (call[0] === 'set:strokeStyle') colour = String(call[1]);
    else if (call[0] === 'stroke' && !clipped && !/214, 196, 150/.test(colour)) stray.push(call);
  }
  return stray;
}
