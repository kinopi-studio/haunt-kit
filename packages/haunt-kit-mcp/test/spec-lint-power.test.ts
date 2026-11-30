import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const walk = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir).flatMap((e) => (statSync(join(dir, e)).isDirectory() ? walk(join(dir, e)) : [join(dir, e)])) : [];

describe('the power and the hook of spec-lint', () => {
  it('L11.1: the power names lint_spec in its README and in the check-a-spec skill, with the loop, and has the keywords requirements.md and lint', () => {
    const manifest = JSON.parse(read('powers/haunt-kit/plugin.json')) as { keywords: string[]; description: string };
    expect(manifest.keywords).toEqual(expect.arrayContaining(['requirements.md', 'lint', 'EARS', 'ghost', 'haunted house', 'spec order']));
    expect(manifest.description).toMatch(/requirements\.md/);
    const readme = read('powers/haunt-kit/README.md');
    const skill = read('powers/haunt-kit/skills/check-a-spec/SKILL.md');
    for (const text of [readme, skill]) {
      expect(text).toContain('lint_spec');
      expect(text).toMatch(/shadowed/);
      expect(text).toMatch(/requirements\.md/);
    }
    expect(readme).toMatch(/Its three tools/);
    expect(readme).toContain('approximate');
    expect(skill).toContain('## Linting a requirements.md with `lint_spec`');
    for (const step of ['`path`', '`summary`', '`sentence`', 'does not do']) expect(skill).toContain(step);
    // The skill still names what it named before.
    for (const word of ['solve_level', 'explain_failure', 'ghost-grammar', 'never fired']) expect(skill).toContain(word);
    expect(skill).toMatch(/^---\nname: check-a-spec\ndescription: .*requirements\.md.*\n---\n/);
  });

  const file = JSON.parse(read('.kiro/hooks/spec-lint-on-save.json')) as {
    version: string;
    hooks: { name: string; description: string; trigger: string; matcher: string; enabled: boolean; action: { type: string; prompt: string } }[];
  };
  const hook = file.hooks[0]!;

  it('L11.2: the hook file is a valid hook file with trigger PostFileSave and an agent action', () => {
    expect(file.version).toBe('v1');
    expect(file.hooks).toHaveLength(1);
    expect(hook).toMatchObject({ name: 'spec-lint-on-save', trigger: 'PostFileSave', enabled: true });
    expect(hook.action.type).toBe('agent');
    expect(hook.description.match(/[.!?](\s|$)/g)).toHaveLength(1);
  });

  it('L11.2: the matcher matches every .kiro/specs/<name>/requirements.md of the repository and no other path', () => {
    const matcher = new RegExp(hook.matcher);
    const specs = readdirSync(join(root, '.kiro/specs')).map((d) => `.kiro/specs/${d}/requirements.md`);
    expect(specs.length).toBeGreaterThanOrEqual(15);
    for (const path of specs) expect(matcher.test(path), path).toBe(true);
    expect(matcher.test(join(root, '.kiro/specs/spec-lint/requirements.md'))).toBe(true);
    for (const path of [
      '.kiro/specs/spec-lint/design.md',
      '.kiro/specs/spec-lint/tasks.md',
      '.kiro/specs/requirements.md',
      '.kiro/specs/a/b/requirements.md',
      'docs/requirements.md',
      'requirements.md',
      '.kiro/steering/product.md',
      '.kiro/specs/spec-lint/requirements.md.bak',
      'apps/midnight-ward/specs/night-1.md',
    ]) {
      expect(matcher.test(path), path).toBe(false);
    }
    // And every file under .kiro/specs that it matches is a requirements.md.
    const all = walk(join(root, '.kiro/specs')).map((f) => f.slice(root.length + 1));
    expect(all.filter((f) => matcher.test(f)).every((f) => f.endsWith('/requirements.md'))).toBe(true);
  });

  it('L11.2: the prompt runs the command on the saved file, reports each finding with its line number, and edits nothing', () => {
    const { prompt } = hook.action;
    expect(prompt).toContain('node apps/spec-lint/cli.mjs');
    for (const word of ['saved file', 'line <n>', 'exit code is 0', 'exit code is 1', 'exit code is 2', 'Change no file', 'Do not edit requirements.md']) expect(prompt, word).toContain(word);
    expect(existsSync(join(root, 'apps/spec-lint/cli.mjs'))).toBe(true);
    expect(prompt).not.toMatch(/\b(write|overwrite|delete)\b/i);
  });

  it('L11.3: the workspace mcp.json auto-approves lint_spec with the two tools it already approved', () => {
    const config = JSON.parse(read('.kiro/settings/mcp.json')) as { mcpServers: Record<string, { autoApprove: string[] }> };
    expect(config.mcpServers['haunt-kit']!.autoApprove).toEqual(['solve_level', 'explain_failure', 'lint_spec']);
  });
});
