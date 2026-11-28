/** A 2D context that records every call and every property it is given. Nothing is drawn. */
export type Call = [name: string, ...args: unknown[]];

export interface FakeCtx {
  ctx: CanvasRenderingContext2D;
  calls: Call[];
  /** The values given to a property, in order. */
  sets(name: string): unknown[];
  count(name: string): number;
  /** The calls of one kind. */
  of(name: string): Call[];
}

export function fakeCtx(): FakeCtx {
  const calls: Call[] = [];
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(_, name: string) {
      if (name in target) return target[name];
      if (name === 'createRadialGradient' || name === 'createLinearGradient') {
        return (...args: unknown[]) => {
          calls.push([name, ...args]);
          // Plain data, so that two recordings of the same drawing are equal. The method is not enumerable.
          const gradient: { kind: string; stops: unknown[][] } = { kind: name, stops: [] };
          Object.defineProperty(gradient, 'addColorStop', {
            enumerable: false,
            value: (...stop: unknown[]) => {
              gradient.stops.push(stop);
              calls.push(['addColorStop', ...stop]);
            },
          });
          return gradient;
        };
      }
      if (name === 'createImageData') {
        return (w: number, h: number) => {
          calls.push([name, w, h]);
          return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
        };
      }
      return (...args: unknown[]) => void calls.push([name, ...args]);
    },
    set(_, name: string, value) {
      target[name] = value;
      calls.push([`set:${name}`, value]);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return {
    ctx,
    calls,
    sets: (name) => calls.filter((c) => c[0] === `set:${name}`).map((c) => c[1]),
    count: (name) => calls.filter((c) => c[0] === name).length,
    of: (name) => calls.filter((c) => c[0] === name),
  };
}
