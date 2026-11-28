import type { z } from 'zod';
import { APPS, isFailure } from './apps';
import type { AppAdapter, Failure, Payload } from './apps';
import { explainSchema, solveSchema } from './schemas';

/** What a tool returns: one text block holding a JSON document, or an error message. */
export interface ToolResult {
  [key: string]: unknown;
  content: { type: 'text'; text: string }[];
  isError?: boolean;
}

const failure = (message: string): ToolResult => ({ content: [{ type: 'text', text: message }], isError: true });
const success = (payload: Payload): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] });

function describeIssues(error: z.ZodError): string {
  return `Invalid arguments: ${error.issues.map((i) => `${i.path.length > 0 ? `${i.path.join('.')}: ` : ''}${i.message}`).join('; ')}.`;
}

/** Finds the app and the level, or says which ids are valid. */
function lookup(app: string, level: string): { adapter: AppAdapter } | Failure {
  const adapter = APPS.find((a) => a.id === app);
  if (!adapter) return { error: `Unknown app "${app}". Valid apps: ${APPS.map((a) => a.id).join(', ')}.` };
  if (!adapter.levels.includes(level)) return { error: `Unknown level "${level}" for ${app}. Valid levels: ${adapter.levels.join(', ')}.` };
  return { adapter };
}

/** Runs one tool body. Nothing escapes: any problem comes back as an error result (T2.7). */
function guarded(run: () => ToolResult): ToolResult {
  try {
    return run();
  } catch (error) {
    return failure(`The tool failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** `solve_level`: how a level stands. */
export function solveLevelHandler(args: unknown): ToolResult {
  return guarded(() => {
    const parsed = solveSchema.safeParse(args);
    if (!parsed.success) return failure(describeIssues(parsed.error));
    const { app, level, inserts } = parsed.data;
    const found = lookup(app, level);
    if ('error' in found) return failure(found.error);
    const result = found.adapter.solve(level, { inserts: inserts ?? [] });
    return isFailure(result) ? failure(result.error) : success(result);
  });
}

/** `explain_failure`: the shortest failing trace of a level, in plain English with line numbers. */
export function explainFailureHandler(args: unknown): ToolResult {
  return guarded(() => {
    const parsed = explainSchema.safeParse(args);
    if (!parsed.success) return failure(describeIssues(parsed.error));
    const { app, level, inserts, items } = parsed.data;
    const found = lookup(app, level);
    if ('error' in found) return failure(found.error);
    const result = found.adapter.explain(level, { inserts: inserts ?? [], items: items ?? [] });
    return isFailure(result) ? failure(result.error) : success(result);
  });
}
