import { printRule } from 'haunt-kit';
import type { BookView, LineMark, Registry, World } from 'haunt-kit';
import { PROPS } from '../level';
import { ADJACENT, NEAR } from '../vocab';

export const REACH_NOTE = `near means within ${NEAR} steps of the prop. adjacent means within ${ADJACENT} step.`;

export interface PropsBookOptions {
  marks?: ReadonlyMap<number, LineMark>;
  tally?: ReadonlyMap<number, number>;
  animate?: boolean;
  /** Show a caret in the margin of the page of this prop, at every line and after the last (the line a new rule is inserted at). */
  slotsFor?: string;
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
      subtitle: 'its spec',
      lines: (actor?.lines ?? []).map((l) => ({ id: l.id, text: printRule(prop.id, l.rule, registry), origin: l.origin })),
      notes: [{ tone: 'hint' as const, text: REACH_NOTE }],
    };
  });
  return {
    actors,
    removable: true,
    animate: options.animate ?? false,
    marks: options.marks,
    tally: options.tally,
    ...(options.slotsFor ? { slots: true, slotActors: [options.slotsFor] } : {}),
  };
}

