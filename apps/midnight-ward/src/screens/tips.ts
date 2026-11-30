// Where a caption (`data-tip`, drawn by the stylesheet as a small paper tooltip) goes so that it stays whole inside the window.
// The author of a control says where the caption prefers to be with `data-tip-pos` (`down`, `start`, `end`). When it would leave the
// visible part of the window (the window less the sticky dock), the page flips it above or below, or lines it up with the other
// edge, with `data-tip-fit`. The stylesheet draws `data-tip-fit` over `data-tip-pos`. Nothing here is drawn or timed: it only
// reads rectangles when the pointer comes over a control or the keyboard reaches it.

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface TipPlace {
  vertical: 'up' | 'down';
  align: 'center' | 'start' | 'end';
}

/** The gap between a control and its caption, as in the stylesheet. */
export const TIP_GAP = 4;
/** Height of a caption (one line of 15 px serif with its padding), and the width of a character of it, rounded up so that the guess is never short. */
export const TIP_HEIGHT = 26;
export const TIP_CHAR = 7.4;
export const TIP_PAD = 18;

/** The size the caption of `text` will have, estimated: a pseudo-element cannot be measured. */
export function tipSize(text: string): { w: number; h: number } {
  return { w: text.length * TIP_CHAR + TIP_PAD, h: TIP_HEIGHT };
}

/** What the author's `data-tip-pos` asks for. */
export function preferredPlace(pos: string | undefined): TipPlace {
  const words = (pos ?? '').split(/\s+/);
  return { vertical: words.includes('down') ? 'down' : 'up', align: words.includes('start') ? 'start' : words.includes('end') ? 'end' : 'center' };
}

/** The caption's rectangle for a place. */
export function tipRect(target: Area, tip: { w: number; h: number }, place: TipPlace): Area {
  const left = place.align === 'start' ? target.left : place.align === 'end' ? target.right - tip.w : (target.left + target.right) / 2 - tip.w / 2;
  const top = place.vertical === 'down' ? target.bottom + TIP_GAP : target.top - TIP_GAP - tip.h;
  return { left, top, right: left + tip.w, bottom: top + tip.h };
}

const inside = (a: Area, bounds: Area): boolean => a.left >= bounds.left && a.right <= bounds.right && a.top >= bounds.top && a.bottom <= bounds.bottom;

/**
 * The place for a caption: the one the author asked for if it fits in `bounds`, otherwise the first that fits, trying the other side
 * of the control first and then the other alignments. If none fits, the author's place stays.
 */
export function placeTip(target: Area, tip: { w: number; h: number }, bounds: Area, prefer: TipPlace): TipPlace {
  const verticals: TipPlace['vertical'][] = prefer.vertical === 'up' ? ['up', 'down'] : ['down', 'up'];
  const aligns: TipPlace['align'][] = [prefer.align, ...(['center', 'start', 'end'] as const).filter((a) => a !== prefer.align)];
  for (const vertical of verticals) for (const align of aligns) if (inside(tipRect(target, tip, { vertical, align }), bounds)) return { vertical, align };
  return prefer;
}

/** The part of the window a caption may use: all of it, less the sticky dock that lies over the foot of the page. */
function visibleArea(doc: Document): Area {
  const view = doc.defaultView;
  const area = { left: 0, top: 0, right: view?.innerWidth ?? 0, bottom: view?.innerHeight ?? 0 };
  const dock = doc.querySelector('.dock');
  if (dock) {
    const r = dock.getBoundingClientRect();
    if (r.height > 0 && r.top > area.top) area.bottom = Math.min(area.bottom, r.top);
  }
  return area;
}

/**
 * Keeps every caption in the window: when the pointer comes over a control with a `data-tip`, or the keyboard reaches it, the control
 * gets `data-tip-fit` if its caption would not fit where the author put it. Returns a function that removes the listeners.
 * The seal rows are left alone: the stylesheet places their captions by its own rules.
 */
export function installTips(doc: Document): () => void {
  const fit = (event: Event): void => {
    const start = event.target as Element | null;
    const control = start?.closest?.<HTMLElement>('[data-tip]');
    if (!control || control.closest('.seals')) return;
    const text = control.dataset.tip ?? '';
    const r = control.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    const area = visibleArea(doc);
    const prefer = preferredPlace(control.dataset.tipPos);
    const place = placeTip({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }, tipSize(text), area, prefer);
    if (place.vertical === prefer.vertical && place.align === prefer.align) delete control.dataset.tipFit;
    else control.dataset.tipFit = `${place.vertical} ${place.align}`;
  };
  doc.addEventListener('pointerover', fit);
  doc.addEventListener('focusin', fit);
  return () => {
    doc.removeEventListener('pointerover', fit);
    doc.removeEventListener('focusin', fit);
  };
}
