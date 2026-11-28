import { recordMoves } from 'haunt-kit';
import type { CounterexampleResult, Pos, Recording, World } from 'haunt-kit';
import { SAFETY_IDS, SAMPLE_WALK, buildWithRules, checkRules, registry } from './level';
import type { RuleInsert } from './level';
import { toInserts } from './rules';
import type { Rules } from './rules';
import { VISITOR } from './vocab';

/** A short name for each safety rule, for the monitor's banner. The sentence of a rule comes from the registry. */
export const SHORT_NAMES: Readonly<Record<string, string>> = {
  S1: 'no fog in the dark',
  S2: 'no scare within reach',
};

/**
 * What the safety panel says about one property. `violated` has the bell of the shortest failing walk.
 * `open` means no failure was found; it is not a proof, because a walk that breaks another rule stops there.
 * `holds` is only used when every walk was checked and none failed.
 */
export interface PropertyState {
  id: string;
  text: string;
  short: string;
  state: 'violated' | 'holds' | 'open';
  bell: number | null;
}

/** The walk the monitor shows: the shortest failing one, or a sample walk when the check is safe. */
export interface Footage {
  kind: 'counterexample' | 'sample';
  recording: Recording;
}

/** Everything one check found, computed once. The page and the report read this and nothing else. */
export interface Outcome {
  verdict: 'safe' | 'unsafe';
  /** The kit's result, as returned. */
  result: CounterexampleResult;
  /** The house with the rules inserted, before any bell. */
  world: World;
  inserts: RuleInsert[];
  properties: PropertyState[];
  footage: Footage;
  /** Safe only: the percent of paths on which the visitor got a scare, `goalPaths` over `paths`, rounded. */
  coveragePct: number | null;
  /** Unsafe only: the visitor's moves of the shortest failing walk. */
  moves: Pos[];
}

export function propertyText(id: string): string {
  return registry.property(id)?.description ?? id;
}

/** Checks every visitor path with the rules as they stand. */
export function runCheck(rules: Rules): Outcome {
  return checkInserts(toInserts(rules));
}

/** The same check for a list of inserts, applied one after another. Other tools than the page use it. */
export function checkInserts(inserts: RuleInsert[]): Outcome {
  const world = buildWithRules(inserts);
  const result = checkRules(inserts);

  const failed = new Map<string, number>();
  if (result.verdict === 'unsafe') for (const c of result.counterexamples) failed.set(c.property, c.tick);
  const properties: PropertyState[] = SAFETY_IDS.map((id) => ({
    id,
    text: propertyText(id),
    short: SHORT_NAMES[id] ?? propertyText(id),
    state: failed.has(id) ? 'violated' : result.verdict === 'safe' ? 'holds' : 'open',
    bell: failed.get(id) ?? null,
  }));

  if (result.verdict === 'unsafe') {
    const moves = result.shortest.moves.map((m) => ({ x: m.x, y: m.y }));
    const recording = recordMoves(world, registry, VISITOR, moves);
    if (recording.status !== 'violated' || recording.traces.at(-1)?.tick !== result.shortest.tick) {
      throw new Error('internal error: the recorded walk does not fail where the search said it fails');
    }
    return { verdict: 'unsafe', result, world, inserts, properties, footage: { kind: 'counterexample', recording }, coveragePct: null, moves };
  }

  const recording = recordMoves(world, registry, VISITOR, SAMPLE_WALK);
  if (recording.status !== 'complete') throw new Error('internal error: the sample walk does not complete a safe visit');
  return {
    verdict: 'safe',
    result,
    world,
    inserts,
    properties,
    footage: { kind: 'sample', recording },
    coveragePct: Math.round((100 * result.goalPaths) / result.paths),
    moves: [],
  };
}
