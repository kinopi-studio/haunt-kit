// node scripts/build-power.mjs: refreshes the two generated parts of the power in powers/haunt-kit/ from the project.
//   server/haunt-kit-mcp.js            the built MCP server (packages/haunt-kit-mcp/dist/server.js): one file, no dependencies
//   skills/ghost-grammar/SKILL.md      the ghost grammar of .kiro/steering/ghost-grammar.md, as a skill
// Run `pnpm build` first, and run this again whenever a level, a rule or the grammar changes. A test fails when they are stale.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const power = join(root, 'powers/haunt-kit');

/** The steering file without its front matter. */
export function steeringBody(text) {
  return text.replace(/^---\n[\s\S]*?\n---\n/, '').trimStart();
}

export const SKILL_HEADER = `---
name: ghost-grammar
description: The EARS grammar of Haunt Kit's ghosts and props, with the rules for order (the first true rule wins, a rule under an always-true rule is shadowed), distances, and the vocabulary. Use when writing, reading or checking EARS rules for a ghost, a character, a haunted house or a prop, or when a spec's rule order, shadowed rules or contradictions matter.
---

`;

export function skillText(steering) {
  return `${SKILL_HEADER}${steeringBody(steering)}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = join(root, 'packages/haunt-kit-mcp/dist/server.js');
  if (!existsSync(server)) {
    console.error('build-power: run `pnpm build` first (packages/haunt-kit-mcp/dist/server.js is missing)');
    process.exit(1);
  }
  mkdirSync(join(power, 'server'), { recursive: true });
  copyFileSync(server, join(power, 'server/haunt-kit-mcp.js'));
  writeFileSync(join(power, 'skills/ghost-grammar/SKILL.md'), skillText(readFileSync(join(root, '.kiro/steering/ghost-grammar.md'), 'utf8')));
  console.log('build-power: wrote powers/haunt-kit/server/haunt-kit-mcp.js and skills/ghost-grammar/SKILL.md');
}
