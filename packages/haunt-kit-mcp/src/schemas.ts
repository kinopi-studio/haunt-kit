import { z } from 'zod';

export const APP_IDS = ['midnight-ward', 'scare-cue'] as const;

const app = z.string().describe(`The app: ${APP_IDS.join(' or ')}.`);
const level = z.string().describe('The level id. midnight-ward: prologue, night1, night2, night3, night4, night5, and the challenge of each night: prologue-challenge, night1-challenge, night2-challenge, night3-challenge, night4-challenge, night5-challenge, and the two levels with a blank card: night5-ink, night4-challenge-ink. scare-cue: garage.');

const insert = z.object({
  actor: z.string().describe('The id of the actor whose spec gets the rule, for example wisp, wisp-2 or jump-scare.'),
  line: z.number().int().min(1).describe('The 1-based line of the actor\'s spec the rule takes. 1 to the length of the spec plus 1.'),
  rule: z.string().describe('One EARS rule sentence for that actor, for example "IF the bell is near, THEN THE wisp SHALL stay still."'),
});

const item = z.object({
  type: z.string().describe('The item type, for example bell or salt.'),
  x: z.number().int().describe('Tile column, 0-based.'),
  y: z.number().int().describe('Tile row, 0-based.'),
});

/** The arguments of `solve_level`. */
export const solveShape = {
  app,
  level,
  inserts: z.array(insert).optional().describe('Scare Cue only: rules to insert before the check, applied in order.'),
};

/** The arguments of `explain_failure`. */
export const explainShape = {
  app,
  level,
  inserts: z.array(insert).optional().describe('Rules to insert, applied in order, each at its line of the spec as it stands then.'),
  items: z.array(item).optional().describe('Midnight Ward only: items placed on the board.'),
};

/** The arguments of `lint_spec`: exactly one of `path` and `markdown` (the handler checks that, so that the message is ours). */
export const lintShape = {
  path: z.string().optional().describe('A requirements file to lint: a path to a .md file, relative to the folder the server runs in (the workspace) or absolute.'),
  markdown: z.string().optional().describe('The text of a requirements.md to lint, instead of a path.'),
};

export const solveSchema = z.object(solveShape);
export const explainSchema = z.object(explainShape);
export const lintSchema = z.object(lintShape);

export type RawInsert = z.infer<typeof insert>;
export type RawItem = z.infer<typeof item>;
export type SolveArgs = z.infer<typeof solveSchema>;
export type ExplainArgs = z.infer<typeof explainSchema>;
export type LintArgs = z.infer<typeof lintSchema>;
