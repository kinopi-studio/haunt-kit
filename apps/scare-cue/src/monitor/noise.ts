/** A small seeded generator (mulberry32): the same seed gives the same noise every time. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const NOISE_W = 160;
export const NOISE_H = 120;

/** Fills RGBA bytes with green-tinted noise. `amount` from 0 to 1 sets how strong it is. */
export function fillNoise(data: Uint8ClampedArray, rand: () => number, amount: number): void {
  for (let i = 0; i + 3 < data.length; i += 4) {
    const v = rand() * 255;
    data[i] = v * 0.6;
    data[i + 1] = v;
    data[i + 2] = v * 0.7;
    data[i + 3] = rand() * 255 * amount;
  }
}

/** A canvas of noise that the monitor draws over the picture, and the way to refresh it. */
export interface NoiseTile {
  source: CanvasImageSource;
  refresh(amount: number): void;
}

/** Makes the tile, or `null` when the document cannot make a 2D canvas. The seed is fixed, so two runs look the same. */
export function createNoiseTile(doc: Document, seed = 20_26): NoiseTile | null {
  const canvas = doc.createElement('canvas');
  canvas.width = NOISE_W;
  canvas.height = NOISE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rand = mulberry32(seed);
  return {
    source: canvas,
    refresh(amount) {
      const image = ctx.createImageData(NOISE_W, NOISE_H);
      fillNoise(image.data, rand, amount);
      ctx.putImageData(image, 0, 0);
    },
  };
}
