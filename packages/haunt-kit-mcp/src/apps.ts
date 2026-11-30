import { explain, recordRun } from 'haunt-kit';
import { makeNames } from 'midnight-ward/src/content';
import { LEVELS as MW_LEVELS, buildWorld as buildNight } from 'midnight-ward/src/levels';
import type { LevelDef } from 'midnight-ward/src/levels';
import { CHALLENGES as MW_CHALLENGES } from 'midnight-ward/src/levels-challenges';
import { INK_LEVELS as MW_INKS } from 'midnight-ward/src/levels-ink';
import { freshPlan, itemTypes, placeItem, remaining, toPlacement } from 'midnight-ward/src/plan';
import { emptyBoard, solveLevel } from 'midnight-ward/src/solve';
import { createRegistry as createNightRegistry } from 'midnight-ward/src/vocab';
import type { PlacedItem } from 'midnight-ward/src/vocab';
import { lossSentences } from 'midnight-ward/src/wording';
import { checkInserts } from 'scare-cue/src/check';
import { buildWithRules, checkRules, registry as scareRegistry } from 'scare-cue/src/level';
import { explainOutcome } from 'scare-cue/src/wording';
import { resolveInserts } from './inserts';
import type { RuleInsert } from 'scare-cue/src/level';
import type { RawInsert, RawItem } from './schemas';

/** What a tool says when it works: a `summary` sentence first, then the facts. */
export type Payload = { summary: string } & Record<string, unknown>;

/** What an adapter returns when the arguments do not fit the level. The message is for the caller. */
export interface Failure {
  error: string;
}

export const isFailure = (x: Payload | Failure): x is Failure => 'error' in x;

const fmt = (n: number): string => n.toLocaleString('en-US');

export interface Args {
  inserts: readonly RawInsert[];
  items: readonly RawItem[];
}

export interface AppAdapter {
  id: string;
  levels: readonly string[];
  /** How a level stands. */
  solve(level: string, args: Pick<Args, 'inserts'> & { items?: readonly RawItem[] }): Payload | Failure;
  /** The shortest failing trace of a level, explained. */
  explain(level: string, args: Args): Payload | Failure;
}

// Midnight Ward -----------------------------------------------------------------------------------------

const nightOf = (id: string): LevelDef | undefined => [...MW_LEVELS, ...MW_CHALLENGES, ...MW_INKS].find((l) => l.id === id);

/** Places the items the caller gave with the game's own plan model, so the rules of the board are the game's. */
function place(level: LevelDef, items: readonly RawItem[]): { plan: ReturnType<typeof freshPlan> } | Failure {
  let plan = freshPlan(level);
  const types = itemTypes(level);
  for (const [i, item] of items.entries()) {
    const label = `item ${i + 1}`;
    if (!types.includes(item.type as PlacedItem)) return { error: `${label}: ${level.name} has no item "${item.type}" (items: ${types.join(', ')}).` };
    if (remaining(level, plan, item.type as PlacedItem) <= 0) return { error: `${label}: ${level.name} gives no more "${item.type}" items.` };
    const next = placeItem(level, plan, item.type as PlacedItem, item.x, item.y);
    if (!next) return { error: `${label}: tile (${item.x}, ${item.y}) is not free floor: it is a wall, the bed, an actor's tile, outside the board, or already holds an item.` };
    plan = next;
  }
  return { plan };
}

export const midnightWard: AppAdapter = {
  id: 'midnight-ward',
  levels: [...MW_LEVELS, ...MW_CHALLENGES, ...MW_INKS].map((l) => l.id),

  solve(levelId, args) {
    const level = nightOf(levelId)!;
    if (args.inserts.length > 0) {
      return { error: 'solve_level for midnight-ward takes no inserts: the solver already tries every card at every line. Use explain_failure to try a rule.' };
    }
    if (args.items && args.items.length > 0) return { error: 'solve_level takes no items: the solver already tries every placement.' };
    const found = solveLevel(level);
    const empty = emptyBoard(level);
    const percent = ((100 * found.solutions) / found.total).toFixed(2);
    return {
      summary: `${level.name}: ${fmt(found.solutions)} of ${fmt(found.total)} setups survive (${percent}%). An empty board ends ${empty}.`,
      app: 'midnight-ward',
      level: level.id,
      kind: 'solutions',
      solutions: found.solutions,
      total: found.total,
      solveRate: Number((found.solutions / found.total).toFixed(4)),
      emptyBoard: empty,
    };
  },

  explain(levelId, args) {
    const level = nightOf(levelId)!;
    const registry = createNightRegistry();
    const placed = place(level, args.items);
    if ('error' in placed) return placed;
    const base = buildNight(level, [], [], registry);
    const resolved = resolveInserts(base, registry, args.inserts);
    if (!resolved.ok) return { error: resolved.error };

    const world = buildNight(level, toPlacement(level, placed.plan), resolved.inserts, registry);
    const recording = recordRun(world, registry);
    const names = makeNames(world.actors);
    const setup = { items: placed.plan.items, inserts: args.inserts.length };
    if (recording.status !== 'violated') {
      return {
        summary: `${level.name}: the night ends ${recording.status} with this setup. Nothing fails.`,
        app: 'midnight-ward',
        level: level.id,
        outcome: 'no failure',
        status: recording.status,
        ...setup,
      };
    }
    const findings = explain(recording, registry, { actorName: names.name, tickWord: 'bell', originNote: { card: 'your card' } }).findings;
    const sentences = lossSentences(recording, registry);
    const last = recording.traces.at(-1)!;
    return {
      summary: `${level.name} is lost at bell ${last.tick}. ${sentences[0]}`,
      app: 'midnight-ward',
      level: level.id,
      outcome: 'failed',
      bell: last.tick,
      property: last.violation!.property,
      sentences,
      findings,
      ...setup,
    };
  },
};

// Scare Cue ---------------------------------------------------------------------------------------------

/** The only level of the house. */
export const GARAGE = 'garage';

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** The inserts as the app's level takes them, or the message that says what is wrong with them. */
function ruleInserts(inserts: readonly RawInsert[]): { inserts: RuleInsert[] } | Failure {
  const resolved = resolveInserts(buildWithRules(), scareRegistry, inserts);
  return resolved.ok ? { inserts: resolved.inserts } : { error: resolved.error };
}

export const scareCue: AppAdapter = {
  id: 'scare-cue',
  levels: [GARAGE],

  solve(_level, args) {
    if (args.items && args.items.length > 0) return { error: 'scare-cue takes no items: its props are fixed, and the rules are what you change.' };
    const resolved = ruleInserts(args.inserts);
    if ('error' in resolved) return resolved;
    const result = checkRules(resolved.inserts);
    const base = { app: 'scare-cue', level: GARAGE, kind: 'check', inserts: args.inserts.length };
    if (result.verdict === 'safe') {
      const scarePercent = Math.round((100 * result.goalPaths) / result.paths);
      return {
        summary: `Safe: ${fmt(result.paths)} paths checked, and ${scarePercent}% of them still get a scare.`,
        ...base,
        verdict: 'safe',
        paths: result.paths,
        goalPaths: result.goalPaths,
        scarePercent,
        states: result.states,
      };
    }
    const failed = result.counterexamples.map((c) => ({ property: c.property, bell: c.tick }));
    const bells = result.shortest.tick;
    return {
      summary: `Unsafe: ${failed.map((f) => `${f.property} fails at bell ${f.bell}`).join(', ')}. The shortest failing walk takes ${bells} ${plural(bells, 'bell', 'bells')}.`,
      ...base,
      verdict: 'unsafe',
      failed,
      shortest: { property: result.shortest.property, bell: bells, moves: result.shortest.moves.map((m) => ({ x: m.x, y: m.y })) },
      states: result.states,
    };
  },

  explain(_level, args) {
    if (args.items.length > 0) return { error: 'scare-cue takes no items: its props are fixed, and the rules are what you change.' };
    const resolved = ruleInserts(args.inserts);
    if ('error' in resolved) return resolved;
    const outcome = checkInserts(resolved.inserts);
    const failure = explainOutcome(outcome);
    const base = { app: 'scare-cue', level: GARAGE, inserts: args.inserts.length };
    if (!failure || outcome.verdict === 'safe') {
      return {
        summary: 'Safe: no walk breaks a safety rule with these rules, so there is no failing trace.',
        ...base,
        outcome: 'no failure',
        verdict: 'safe',
      };
    }
    return {
      summary: `${failure.headline} ${failure.sentences[0]}`,
      ...base,
      outcome: 'failed',
      verdict: 'unsafe',
      property: failure.property,
      bell: failure.bell,
      moves: outcome.moves,
      headline: failure.headline,
      sentences: failure.sentences,
      findings: failure.findings,
      failed: outcome.properties.filter((p) => p.state === 'violated').map((p) => ({ property: p.id, bell: p.bell })),
    };
  },
};

/** Every app the server knows. */
export const APPS: readonly AppAdapter[] = [midnightWard, scareCue];
