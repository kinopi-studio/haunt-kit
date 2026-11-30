import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadSpec } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import {
  BUILT_IN,
  CARD_SET,
  GHOST_KINDS,
  KINDS,
  LIMITS,
  TEMPLATES,
  addCard,
  cardIndex,
  checkDrawing,
  drawingOfLevel,
  emptyDrawing,
  ghostWords,
  kindsOnBoard,
  levelOf,
  normalize,
  paint,
  removeCard,
  resize,
  setItems,
  setTemplate,
  specTextOf,
} from '../src/drawing';
import type { Drawing, Pen } from '../src/drawing';
import { CHALLENGES } from '../src/levels-challenges';
import { LEVELS } from '../src/levels';
import { levelSetups } from '../src/pieces';
import { solveLevel } from '../src/solve';
import { createRegistry } from '../src/vocab';

const specsDir = join(import.meta.dirname, '../specs');
const specFiles = readdirSync(specsDir).map((f) => readFileSync(join(specsDir, f), 'utf8'));
const everySpecLine = new Set<string>([...specFiles, ...CHALLENGES.map((c) => c.specText)].flatMap((text) => text.split('\n').map((l) => l.trim())));

const put = (d: Drawing, x: number, y: number, pen: Pen): Drawing => {
  const result = paint(d, x, y, pen);
  if ('refused' in result) throw new Error(result.refused);
  return result.drawing;
};

/** A small complete night: a bed and a wisp. */
const small = (): Drawing => put(put(emptyDrawing(7), 4, 1, 'bed'), 4, 5, 'wisp');

describe('level-editor: what can be drawn', () => {
  it('E1.1: the room is 9 wide and 7 to 9 tall with a wall all round it, and can be made taller or shorter', () => {
    for (const h of [7, 8, 9]) {
      const d = emptyDrawing(h);
      expect(d.rows).toHaveLength(h);
      expect(d.rows.every((r) => r.length === 9)).toBe(true);
      expect(d.rows[0]).toBe('#########');
      expect(d.rows.at(-1)).toBe('#########');
      expect(d.rows.slice(1, -1).every((r) => r.startsWith('#') && r.endsWith('#'))).toBe(true);
    }
    expect(resize(emptyDrawing(7), 8).rows).toHaveLength(8);
    expect(resize(emptyDrawing(9), 7).rows).toHaveLength(7);
    expect(resize(emptyDrawing(9), 12).rows).toHaveLength(9);
    expect(resize(emptyDrawing(7), 2).rows).toHaveLength(7);
    // The existing nights are 9 wide and 7 to 9 tall: the size the editor offers.
    for (const level of BUILT_IN) {
      expect(level.rows[0]).toHaveLength(LIMITS.width);
      expect(level.rows.length).toBeGreaterThanOrEqual(LIMITS.minHeight);
      expect(level.rows.length).toBeLessThanOrEqual(LIMITS.maxHeight);
    }
    // A shorter room loses what stood in the rows that go.
    const tall = put(put(resize(emptyDrawing(7), 9), 4, 1, 'bed'), 4, 7, 'wisp');
    expect(resize(tall, 7).rows.join('')).not.toContain('w');
    expect(checkDrawing({ ...emptyDrawing(8), rows: ['########', ...emptyDrawing(8).rows.slice(1)] })[0]).toMatch(/9 tiles wide/);
    const open = emptyDrawing(7);
    open.rows[3] = '.' + open.rows[3]!.slice(1);
    expect(checkDrawing(open)).toEqual(['The room needs a wall all round it.']);
  });

  it('E1.2: the pieces replace what was there, the bed and the window move, and the limits are kept', () => {
    let d = emptyDrawing(8);
    d = put(d, 2, 2, 'wall');
    expect(d.rows[2]![2]).toBe('#');
    d = put(d, 2, 2, 'bed');
    expect(d.rows[2]![2]).toBe('B');
    d = put(d, 5, 4, 'bed');
    expect(d.rows[2]![2]).toBe('.');
    expect(d.rows[4]![5]).toBe('B');
    d = put(put(d, 1, 1, 'window'), 6, 1, 'window');
    expect(d.rows.join('').match(/W/g)).toHaveLength(1);
    expect(d.rows[1]![6]).toBe('W');
    d = put(put(d, 1, 6, 'candle'), 2, 6, 'candle');
    expect(paint(d, 3, 6, 'candle')).toEqual({ refused: 'The room has room for 2 candles.' });
    expect(paint(put(d, 3, 6, 'floor'), 2, 6, 'floor')).toHaveProperty('drawing');
    d = put(put(put(d, 1, 3, 'wisp'), 2, 3, 'shade'), 3, 3, 'snuffer');
    const fourth = paint(d, 4, 3, 'wisp');
    expect(fourth).toEqual({ refused: 'A night has at most 3 ghosts.' });
    // A ghost may replace a ghost at the limit.
    expect(paint(d, 3, 3, 'wisp')).toHaveProperty('drawing');
    // The wall of the room is out of reach.
    expect(paint(d, 0, 3, 'floor')).toEqual({ refused: 'That is the wall of the room.' });
    expect(paint(d, 8, 3, 'wall')).toEqual({ refused: 'That is the wall of the room.' });
    expect(paint(d, 3, 7, 'wall')).toEqual({ refused: 'That is the wall of the room.' });
    expect(ghostWords(d)).toBe('A wisp, a shade and a snuffer');
  });

  it('E1.3: every kind has templates, every line of them is a line of a night, and a kind with no ghost shows none', () => {
    expect(TEMPLATES.girl).toHaveLength(2);
    expect(TEMPLATES.wisp).toHaveLength(4);
    expect(TEMPLATES.shade).toHaveLength(2);
    expect(TEMPLATES.snuffer).toHaveLength(2);
    for (const kind of KINDS) {
      for (const template of TEMPLATES[kind]) {
        for (const line of template.lines) expect(everySpecLine.has(line), `${template.name}: ${line}`).toBe(true);
      }
    }
    const d = small();
    expect(kindsOnBoard({ rows: d.rows.slice(1, -1) })).toEqual(['wisp']);
    expect(specTextOf(d)).toContain('## The wisp');
    expect(specTextOf(d)).not.toContain('## The shade');
    expect(specTextOf(d)).not.toContain('## The snuffer');
    // A template of a kind with no ghost is reset, so that one drawing has one code.
    const chosen = setTemplate(setTemplate(d, 'shade', 1), 'wisp', 2);
    expect(normalize(chosen).templates).toEqual({ girl: 0, wisp: 2, shade: 0, snuffer: 0 });
    expect(setTemplate(d, 'wisp', 9)).toBe(d);
    expect(GHOST_KINDS).toEqual(['wisp', 'shade', 'snuffer']);
  });

  it('E1.4: the player chooses how many bells, salt and candles, three in all, each at most three', () => {
    let d = small();
    d = setItems(d, 'bell', 2);
    d = setItems(d, 'salt', 1);
    expect(d.items).toEqual({ bell: 2, salt: 1, candle: 0 });
    expect(setItems(d, 'candle', 1)).toBe(d);
    expect(setItems(d, 'bell', 9).items.bell).toBe(2);
    expect(setItems(setItems(small(), 'bell', 3), 'bell', -2).items.bell).toBe(0);
    expect(checkDrawing({ ...small(), items: { bell: 2, salt: 2, candle: 0 } })).toContain('You can have 3 items in all.');
    expect(checkDrawing({ ...small(), items: { bell: 4, salt: 0, candle: 0 } })).toContain('You can have 0 to 3 of each item.');
  });

  it('E1.5: the cards come from the card set, three at most, and the same card may be chosen twice; every card of every night is in it', () => {
    for (const level of BUILT_IN) {
      for (const card of level.cards) expect(cardIndex(card), `${level.id}`).toBeGreaterThanOrEqual(0);
    }
    expect(CARD_SET).toHaveLength(5);
    expect(new Set(CARD_SET.map((c) => JSON.stringify(c))).size).toBe(CARD_SET.length);
    let d = small();
    d = addCard(addCard(addCard(d, 0), 0), 2);
    expect(d.cards).toEqual([0, 0, 2]);
    expect(addCard(d, 1)).toBe(d);
    expect(addCard(small(), 5).cards).toEqual([]);
    expect(removeCard(d, 0).cards).toEqual([0, 2]);
    expect(removeCard(d, 4)).toBe(d);
    expect(checkDrawing({ ...small(), cards: [0, 1, 2, 3] })[0]).toMatch(/3 cards in all/);
    expect(checkDrawing({ ...small(), cards: [7] })[0]).toMatch(/3 cards in all/);
  });

  it('E1.6: a drawing becomes a level of the words of vocab.ts, and what is missing is said in a sentence', () => {
    const registry = createRegistry();
    for (const kind of KINDS) {
      TEMPLATES[kind].forEach((_, template) => {
        let d = small();
        d = { ...d, rows: d.rows.map((r) => r.replace('w', kind === 'wisp' ? 'w' : kind === 'shade' ? 's' : 'n')) };
        d = put(d, 1, 1, 'window');
        d = setTemplate(d, kind, template);
        expect(checkDrawing(d)).toEqual([]);
        const { errors } = loadSpec(levelOf(d, 'x').specText, registry);
        expect(errors, `${kind} ${template}`).toEqual([]);
      });
    }
    expect(checkDrawing(emptyDrawing(8))).toEqual(['Draw her bed first.', 'Add a ghost: a night needs one.']);
    expect(checkDrawing(put(emptyDrawing(8), 3, 3, 'bed'))).toEqual(['Add a ghost: a night needs one.']);
    expect(checkDrawing(put(emptyDrawing(8), 3, 3, 'wisp'))).toEqual(['Draw her bed first.']);
    const leaves = setTemplate(small(), 'girl', 1);
    expect(checkDrawing(leaves)).toEqual(['Her page leaves for the window: draw the window.']);
    expect(checkDrawing(put(leaves, 6, 1, 'window'))).toEqual([]);
    expect(() => levelOf(emptyDrawing(8), 'x')).toThrow(/not complete/);
    const level = levelOf(setItems(addCard(small(), 2), 'bell', 1), 'abc');
    expect(level.id).toBe('drawn:abc');
    expect(level.drawn).toEqual({ code: 'abc' });
    expect(level.items).toEqual(['bell']);
    expect(level.cards).toEqual([CARD_SET[2]]);
    // The level is a copy: changing it does not change the card set.
    level.cards[0]!.act = 'stay';
    expect(CARD_SET[2]!.act).toBe('away_girl');
    // Not enough floor for the items is said.
    const cramped = { ...small(), rows: small().rows.map((r, y) => (y > 0 && y < 6 ? r.replace(/\./g, '#') : r)), items: { bell: 1, salt: 0, candle: 0 } };
    expect(checkDrawing(cramped)).toContain('There is not enough bare floor for the items.');
  });

  it('E1.7: every night and every challenge is a drawing with the same rows, items, cards and rules, and the same solver counts', () => {
    expect(BUILT_IN).toHaveLength(12);
    const registry = createRegistry();
    for (const level of BUILT_IN) {
      const drawing = drawingOfLevel(level);
      expect(drawing, level.id).not.toBeNull();
      expect(checkDrawing(drawing!), level.id).toEqual([]);
      const back = levelOf(drawing!, level.id);
      expect(back.rows, level.id).toEqual(level.rows);
      expect(back.items, level.id).toEqual(level.items);
      expect(back.cards, level.id).toEqual(level.cards);
      const was = loadSpec(level.specText, registry).spec;
      const now = loadSpec(back.specText, registry).spec;
      expect(now.actors, level.id).toEqual(was.actors);
      expect(now.events, level.id).toEqual(was.events);
      const a = solveLevel(level);
      const b = solveLevel(back);
      expect({ solutions: b.solutions, total: b.total }, level.id).toEqual({ solutions: a.solutions, total: a.total });
      expect(levelSetups(back).minimum, level.id).toBe(levelSetups(level).minimum);
    }
    expect(LEVELS.every((l) => drawingOfLevel(l) !== null)).toBe(true);
    // A level with a rule that no template holds, or a card outside the set, is not a drawing.
    expect(drawingOfLevel({ ...LEVELS[1]!, specText: LEVELS[1]!.specText.replace('move toward the girl', 'stay still') })).toBeNull();
    expect(drawingOfLevel({ ...LEVELS[1]!, cards: [{ kw: 'IF', cond: 'girl_near', act: 'stay' }] })).toBeNull();
  }, 30_000);
});
