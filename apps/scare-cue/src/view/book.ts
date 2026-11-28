import { printRule } from 'haunt-kit';
import type { BookView, LineMark, Registry, World } from 'haunt-kit';
import { PROPS } from '../level';
import { ADJACENT, NEAR } from '../vocab';

export const REACH_NOTE = `near = within ${NEAR} steps of the prop \u00B7 adjacent = within ${ADJACENT} step`;

export interface PropsBookOptions {
  marks?: ReadonlyMap<number, LineMark>;
  tally?: ReadonlyMap<number, number>;
  animate?: boolean;
}

/**
 * The three props as the kit's spec book shows them: the printed lines of each prop, in order, with the reach
 * of `near` and `adjacent`. The sentences are the kit's `printRule`, so the book, the spec files and the report agree.
 */
export function propsBookView(world: World, registry: Registry, options: PropsBookOptions = {}): BookView {
  const actors = PROPS.map((prop) => {
    const actor = world.actors.find((a) => a.id === prop.id);
    return {
      id: prop.id,
      title: prop.title,
      badge: prop.file,
      lines: (actor?.lines ?? []).map((l) => ({ id: l.id, text: printRule(prop.id, l.rule, registry), origin: l.origin })),
      notes: [{ tone: 'hint' as const, text: REACH_NOTE }],
    };
  });
  return { actors, removable: true, animate: options.animate ?? false, marks: options.marks, tally: options.tally };
}

