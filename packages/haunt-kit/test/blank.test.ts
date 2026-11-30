import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAX_BLANK_CHOICES,
  addItem,
  blankChoices,
  blankRules,
  boardChoices,
  checkBlank,
  choiceOfRule,
  cloneWorld,
  findSolutions,
  insertLine,
  listSolutions,
  parseSentence,
  printChoice,
  printRule,
  recordRun,
  run,
} from '../src/index';
import type { BlankSpec, Registry, Rule } from '../src/index';
import { createRegistry as midnightWard } from '../../../apps/midnight-ward/src/vocab';
import { createRegistry as scareCue } from '../../../apps/scare-cue/src/vocab';
import { contactProperty, createToyRegistry, toyWorld } from './fixtures/toy-vocab';

const toy = (): Registry => createToyRegistry().addProperty(contactProperty);

describe('W1: the kit offers words, not ghosts', () => {
  const spec: BlankSpec = { conds: [{ cond: 'near' }, { cond: 'late', ns: [3, 6] }], acts: ['approach', 'retreat'] };

  it('W1.1: an offer is checked against the registry', () => {
    const r = toy();
    expect(checkBlank(spec, r)).toBeNull();
    expect(checkBlank({ conds: [{ cond: 'nope' }], acts: ['approach'] }, r)).toMatch(/not registered/);
    expect(checkBlank({ conds: [{ cond: 'near' }], acts: ['nope'] }, r)).toMatch(/not registered/);
    expect(checkBlank({ conds: [{ cond: 'near', ns: [2] }], acts: ['approach'] }, r)).toMatch(/takes no number/);
    expect(checkBlank({ conds: [{ cond: 'late' }], acts: ['approach'] }, r)).toMatch(/needs the numbers/);
    expect(checkBlank({ conds: [], acts: ['approach'] }, r)).toMatch(/at least one/);
    expect(checkBlank({ conds: [{ cond: 'near' }], acts: [] }, r)).toMatch(/at least one/);
    expect(checkBlank({ conds: [{ cond: 'near' }, { cond: 'near' }], acts: ['approach'] }, r)).toMatch(/twice/);
    expect(checkBlank({ conds: [{ cond: 'near' }], acts: ['approach', 'approach'] }, r)).toMatch(/twice/);
    const many: BlankSpec = { conds: [{ cond: 'late', ns: Array.from({ length: MAX_BLANK_CHOICES }, (_, i) => i) }], acts: ['approach', 'retreat'] };
    expect(checkBlank(many, r)).toMatch(/at most 24/);
    expect(() => blankRules(many, r)).toThrow(/cannot be offered/);
    expect(MAX_BLANK_CHOICES).toBe(24);
  });

  it('W1.2: the choices are every condition (with each number) paired with every action, in a fixed order, as IF rules', () => {
    const r = toy();
    expect(blankChoices(spec).map((c) => `${c.cond}${c.n ?? ''}/${c.act}`)).toEqual([
      'near/approach', 'near/retreat', 'late3/approach', 'late3/retreat', 'late6/approach', 'late6/retreat',
    ]);
    const rules = blankRules(spec, r);
    expect(rules).toHaveLength(6);
    expect(rules.every((x) => x.kw === 'IF')).toBe(true);
    expect(rules[2]).toEqual({ kw: 'IF', cond: 'late', n: 3, act: 'approach' });
    expect(rules.map((x) => choiceOfRule(x))).toEqual(blankChoices(spec));
    expect(choiceOfRule({ kw: 'WHEN', cond: 'near', act: 'approach' })).toBeNull();
    expect(printChoice('seeker', { cond: 'late', n: 6, act: 'retreat' }, r)).toBe('IF the clock is past 6, THEN THE seeker SHALL step away from the target.');
  });

  const registries: [string, () => Registry][] = [['Midnight Ward', midnightWard], ['Scare Cue', scareCue], ['the toy vocabulary', toy]];
  for (const [name, make] of registries) {
    it(`W1.3: every rule a blank card can hold prints and parses back to itself (${name})`, () => {
      const r = make();
      const conds = r.conditions().map((c) => ({ cond: c.id, ns: r.conditionHasParam(c.id) ? [0, 1, 7, 12] : undefined }));
      const acts = r.actions().map((a) => a.id);
      const offer = (cs: BlankSpec['conds'], as: string[]): BlankSpec => ({ conds: cs, acts: as });
      fc.assert(
        fc.property(fc.subarray(conds, { minLength: 1, maxLength: 3 }), fc.subarray(acts, { minLength: 1, maxLength: 3 }), (cs, as) => {
          const chosen = offer(cs.map((c) => ({ cond: c.cond, ...(c.ns ? { ns: c.ns.slice(0, 2) } : {}) })), as);
          for (const rule of blankRules(chosen, r)) {
            const text = printRule('ghost', rule, r);
            const parsed = parseSentence(text, r);
            expect(parsed.ok, text).toBe(true);
            if (parsed.ok && parsed.value.type === 'rule') {
              expect(parsed.value.rule).toEqual(rule);
              expect(parsed.value.actor).toBe('ghost');
            }
          }
        }),
        { numRuns: 60 },
      );
    });
  }

  it('W1.4: the kit files of this feature name no game and import only from the grammar and the registry', () => {
    const src = readFileSync(join(import.meta.dirname, '../src/grammar/compose.ts'), 'utf8');
    expect(/\b(?:ghosts?|girls?|wisps?|shades?|snuffers?|candles?|salt|bells?|visitors?|fog)\b/i.exec(src)?.[0]).toBeUndefined();
    const from = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(from.sort()).toEqual(['../registry/registry', './print', './types', './validate']);
  });
});

describe('W2: the solver enumerates a blank card', () => {
  // A seeker three tiles from a target on a corridor, one block to place, one printed card and one blank card.
  const row = '#S..T....#';
  const makeBase = () => toyWorld(['##########', row, '##########'], 'THE seeker SHALL step toward the target.', toy());
  const tiles = [3, 4, 5, 6, 7, 8].map((x) => ({ x, y: 1 }));
  const free = tiles.filter((t) => t.x !== 4);
  const block = { type: 'block', make: (pos: { x: number; y: number }) => ({ type: 'block', pos, solid: true }) };
  const printed: Rule = { kw: 'IF', cond: 'near', act: 'rest' };
  const offer: BlankSpec = { conds: [{ cond: 'near' }, { cond: 'late', ns: [2, 5] }], acts: ['rest', 'retreat'] };
  const rules = blankRules(offer, toy());
  const generator = () => boardChoices({ base: makeBase(), tiles: free, items: [block], cards: [printed], blanks: [rules], actors: ['seeker'] });

  it('W2.1: blank cards come after the printed ones, a used one carries `written`, and a card left out is one choice', () => {
    const all = [...generator().choices()];
    const lines = 1;
    const printedWays = [null, 0, 1];
    let total = 0;
    for (const p of printedWays) total += free.length * (1 + ((lines + (p === null ? 0 : 1) + 1) * rules.length));
    expect(all).toHaveLength(total);
    for (const c of all) {
      expect(c.cards).toHaveLength(2);
      expect(c.cards[0] === null || c.cards[0].written === undefined).toBe(true);
      const blank = c.cards[1];
      if (blank === null) continue;
      expect(blank.written).toBeGreaterThanOrEqual(0);
      expect(blank.written).toBeLessThan(rules.length);
    }
    // Left out: once for every board of the printed card, whatever the card could have said.
    expect(all.filter((c) => c.cards[1] === null)).toHaveLength(free.length * printedWays.length);
    // The world a choice builds holds the written line with its rule, flagged.
    const withBlank = all.find((c) => c.cards[1] !== null && c.cards[0] === null)!;
    const world = generator().build(withBlank);
    const line = world.actors.find((a) => a.id === 'seeker')!.lines.find((l) => l.written)!;
    expect(line.origin).toBe('card');
    expect(line.rule).toEqual(rules[withBlank.cards[1]!.written!]);
    expect(world.actors.flatMap((a) => a.lines).filter((l) => l.written)).toHaveLength(1);
  });

  it('W2.2: the count with a blank card equals a brute force written without boardChoices', () => {
    const r = toy();
    // By hand: every tile, the printed card unused / at line 0 / at line 1, and the blank card unused / at a line with one of its rules.
    let total = 0;
    let solutions = 0;
    const play = (x: number, p: number | null, b: { rule: Rule; at: number } | null): void => {
      const world = makeBase();
      addItem(world, { type: 'block', pos: { x, y: 1 }, solid: true });
      if (p !== null) insertLine(world, 'seeker', p, printed, 'card');
      if (b) insertLine(world, 'seeker', b.at, b.rule, 'card', true);
      world.properties = ['no_contact'];
      run(world, r);
      total++;
      if (world.status === 'complete') solutions++;
    };
    for (const { x } of free) {
      for (const p of [null, 0, 1]) {
        play(x, p, null);
        const lineCount = 1 + (p === null ? 0 : 1);
        for (const rule of rules) for (let at = 0; at <= lineCount; at++) play(x, p, { rule, at });
      }
    }
    const found = findSolutions(generator(), r, 'no_contact');
    expect(found.total).toBe(total);
    expect(found.solutions).toBe(solutions);
    expect(solutions).toBeGreaterThan(0);
    expect(solutions).toBeLessThan(total);
    expect(listSolutions(generator(), r, 'no_contact').all).toHaveLength(solutions);
  });

  it('W2.3: a written line keeps its flag through clones and every frame of a recording, and the other lines never have it', () => {
    const r = toy();
    const world = makeBase();
    insertLine(world, 'seeker', 0, rules[0]!, 'card', true);
    insertLine(world, 'seeker', 1, printed, 'card');
    const flags = (w: typeof world): (boolean | undefined)[] => w.actors.flatMap((a) => a.lines.map((l) => l.written));
    expect(flags(world)).toEqual([true, undefined, undefined]);
    expect(flags(cloneWorld(world))).toEqual([true, undefined, undefined]);
    world.properties = ['no_contact'];
    const recording = recordRun(world, r);
    expect(recording.frames.length).toBeGreaterThan(1);
    for (const frame of recording.frames) expect(flags(frame)).toEqual([true, undefined, undefined]);
    for (const frame of recording.frames) expect(frame.actors.flatMap((a) => a.lines).every((l) => !('written' in l) || l.written === true)).toBe(true);
  });

  it('W2.5: with no blank card the choices are what they were, and carry no `written` key', () => {
    const plain = [...boardChoices({ base: makeBase(), tiles: free, items: [block], cards: [printed], actors: ['seeker'] }).choices()];
    const empty = [...boardChoices({ base: makeBase(), tiles: free, items: [block], cards: [printed], blanks: [], actors: ['seeker'] }).choices()];
    expect(empty).toEqual(plain);
    expect(plain).toHaveLength(free.length * 3);
    expect(JSON.stringify(plain)).not.toContain('written');
  });
});
