import { PARCHMENT_SIZE, PARCHMENT_VARIANTS, paintParchment, parchmentSeed } from '../render/parchment';
import type { ParchmentKind } from '../render/parchment';

/**
 * The parchment of the page (parchment P1). The pictures of the paper are painted once, a texture at a time (one task each, so that no task is longer
 * than one picture and the title is never held up), turned into an image the stylesheet can use and set on `:root` as `--parch-wide-N` and
 * `--parch-page-N`. Until a picture is in, the stylesheet's own fallback shows. When all twelve are in, `data-parchment="ready"` is set; where
 * there is no canvas, `data-parchment="static"`. `data-parchment-ms` says how long the slowest-but-one picture took to paint (the median).
 */
export const PARCHMENT_KINDS: readonly ParchmentKind[] = ['wide', 'page'];

/** The name of the variable of a picture. */
export const parchmentVar = (kind: ParchmentKind, index: number): string => `--parch-${kind}-${index}`;

const installed = new WeakMap<Document, Promise<void>>();

/** Paints and installs the pictures. Calling it again for the same document returns the first call's promise and paints nothing. */
export function installParchment(doc: Document): Promise<void> {
  const known = installed.get(doc);
  if (known) return known;
  const root = doc.documentElement;
  const canvas = doc.createElement('canvas');
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext?.('2d') ?? null;
  } catch {
    ctx = null;
  }
  const win = doc.defaultView;
  if (!ctx || !canvas.toBlob || !win || typeof win.URL?.createObjectURL !== 'function') {
    root.dataset.parchment = 'static';
    const done = Promise.resolve();
    installed.set(doc, done);
    return done;
  }
  const jobs: { kind: ParchmentKind; index: number }[] = [];
  for (let index = 0; index < PARCHMENT_VARIANTS; index++) for (const kind of PARCHMENT_KINDS) jobs.push({ kind, index });
  const times: number[] = [];
  const context = ctx;
  const run = (): Promise<void> =>
    new Promise((resolve) => {
      const next = (n: number): void => {
        const job = jobs[n];
        if (!job) {
          times.sort((a, b) => a - b);
          root.dataset.parchmentMs = (times[Math.floor(times.length / 2)] ?? 0).toFixed(2);
          root.dataset.parchment = 'ready';
          resolve();
          return;
        }
        win.setTimeout(() => {
          const t = win.performance.now();
          const painted = paintParchment(parchmentSeed(job.kind, job.index), job.kind);
          const { width, height } = PARCHMENT_SIZE[job.kind];
          canvas.width = width;
          canvas.height = height;
          const image = context.createImageData(width, height);
          image.data.set(painted.data);
          context.putImageData(image, 0, 0);
          times.push(win.performance.now() - t);
          canvas.toBlob((blob) => {
            if (blob) root.style.setProperty(parchmentVar(job.kind, job.index), `url("${win.URL.createObjectURL(blob)}")`);
            next(n + 1);
          }, 'image/png');
        }, 0);
      };
      next(0);
    });
  const promise = run();
  installed.set(doc, promise);
  return promise;
}
