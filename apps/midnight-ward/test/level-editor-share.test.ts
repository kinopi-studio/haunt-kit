import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BUILT_IN, CARD_SET, KINDS, LIMITS, TEMPLATES, checkDrawing, drawingOfLevel, emptyDrawing, levelOf, normalize } from '../src/drawing';
import type { Drawing } from '../src/drawing';
import { runNight } from '../src/night';
import { levelSetups, planOfSetup } from '../src/pieces';
import { freshPlan } from '../src/plan';
import { hashFor, parseRoute } from '../src/route';
import { MAX_CODE_LENGTH, PREFIX, crc8, decodeDrawing, editHash, encodeDrawing, fromBase64Url, levelFromCode, playHash, shareLink, toBase64Url } from '../src/share';
import { solveLevel } from '../src/solve';

/** A drawing from numbers, repaired until it is complete: one bed, one to three ghosts, the limits kept. */
const drawingArb: fc.Arbitrary<Drawing> = fc
  .record({
    h: fc.integer({ min: 7, max: 9 }),
    tiles: fc.array(fc.integer({ min: 0, max: 7 }), { minLength: 49, maxLength: 49 }),
    bed: fc.integer({ min: 0, max: 48 }),
    ghost: fc.integer({ min: 0, max: 48 }),
    templates: fc.tuple(fc.integer({ min: 0, max: 1 }), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 1 }), fc.integer({ min: 0, max: 1 })),
    items: fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 })),
    cards: fc.array(fc.integer({ min: 0, max: 4 }), { maxLength: 3 }),
  })
  .map((raw): Drawing => {
    const cells = '.#BWwsnc';
    const count = (h: number): number => 7 * (h - 2);
    const n = count(raw.h);
    const tiles = raw.tiles.slice(0, n).map((t) => cells[t]!);
    const bed = raw.bed % n;
    for (let i = 0; i < n; i++) if (tiles[i] === 'B') tiles[i] = '.';
    tiles[bed] = 'B';
    let ghosts = 0;
    let windows = 0;
    let candles = 0;
    for (let i = 0; i < n; i++) {
      const c = tiles[i]!;
      if ('wsn'.includes(c) && ++ghosts > 3) tiles[i] = '.';
      if (c === 'W' && ++windows > 1) tiles[i] = '.';
      if (c === 'c' && ++candles > 2) tiles[i] = '.';
    }
    if (!tiles.some((c) => 'wsn'.includes(c))) tiles[(bed + 1 + (raw.ghost % (n - 1))) % n] = 'w';
    const rows = ['#########'];
    for (let y = 0; y < raw.h - 2; y++) rows.push(`#${tiles.slice(y * 7, y * 7 + 7).join('')}#`);
    rows.push('#########');
    const [girl, wisp, shade, snuffer] = raw.templates;
    const items = { bell: raw.items[0], salt: raw.items[1], candle: raw.items[2] };
    while (items.bell + items.salt + items.candle > 3) {
      if (items.bell > 0) items.bell--;
      else if (items.salt > 0) items.salt--;
      else items.candle--;
    }
    const d: Drawing = { rows, templates: { girl, wisp, shade, snuffer }, items, cards: raw.cards };
    if (d.templates.girl === 1 && !rows.some((r) => r.includes('W'))) d.templates.girl = 0;
    if (items.bell + items.salt + items.candle > rows.join('').split('.').length - 1) d.items = { bell: 0, salt: 0, candle: 0 };
    return d;
  })
  .filter((d) => checkDrawing(d).length === 0);

const small = (): Drawing => {
  const d = emptyDrawing(7);
  d.rows[1] = '#...B...#';
  d.rows[5] = '#...w...#';
  return d;
};

/** A valid code, taken apart and put together again with a changed bit, and a check byte that matches (so that the change is the only fault). */
function mended(code: string, change: (bytes: number[]) => void): string {
  const bytes = fromBase64Url(code.slice(PREFIX.length))!;
  const data = bytes.slice(0, -1);
  change(data);
  return PREFIX + toBase64Url([...data, crc8(data)]);
}
const setBits = (bytes: number[], offset: number, width: number, value: number): void => {
  for (let i = 0; i < width; i++) {
    const at = offset + i;
    const bit = (value >> (width - 1 - i)) & 1;
    bytes[at >> 3] = (bytes[at >> 3]! & ~(1 << (7 - (at & 7)))) | (bit << (7 - (at & 7)));
  }
};

describe('level-editor: the share code', () => {
  it('E2.1: a code is at most 40 characters, in the URL-safe alphabet after its prefix, for the largest drawing too', () => {
    // The most a drawing can hold: 9 rows, three ghosts, a bed, a window, two candles, three items and three cards.
    const legal: Drawing = {
      rows: ['#########', '#B.W.c.c#', '#w.s.n..#', ...Array.from({ length: 5 }, () => '#.......#'), '#########'],
      templates: { girl: 1, wisp: 3, shade: 1, snuffer: 1 },
      items: { bell: 1, salt: 1, candle: 1 },
      cards: [4, 3, 2],
    };
    expect(checkDrawing(legal)).toEqual([]);
    const code = encodeDrawing(legal);
    expect(code.startsWith(PREFIX)).toBe(true);
    expect(code.length).toBeLessThanOrEqual(MAX_CODE_LENGTH);
    // 2 + 147 + 8 + 6 + 2 + 9 bits, padded, with a check byte: 23 bytes, 31 characters, and the prefix.
    expect(code.length).toBe(34);
    expect(code.slice(PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(MAX_CODE_LENGTH).toBe(40);
    fc.assert(
      fc.property(drawingArb, (d) => {
        const c = encodeDrawing(d);
        return c.length <= 40 && /^v1\.[A-Za-z0-9_-]+$/.test(c);
      }),
      { numRuns: 300 },
    );
  });

  it('E2.2: a code starts with its version, and a code of another version is rejected with a reason that names it', () => {
    expect(encodeDrawing(small())).toMatch(/^v1\./);
    const code = encodeDrawing(small());
    const other = decodeDrawing(code.replace('v1.', 'v2.'));
    expect(other).toEqual({ ok: false, reason: 'The night was drawn with version 2 of the editor, which this game cannot read.' });
    expect(decodeDrawing(code.slice(3))).toEqual({ ok: false, reason: 'The link is not a night code.' });
    expect(decodeDrawing(code.replace('v1.', 'v10.'))).toMatchObject({ ok: false, reason: expect.stringContaining('version 10') });
  });

  it('E2.3: decoding what was encoded gives the drawing back, and one drawing has one code (property test)', () => {
    fc.assert(
      fc.property(drawingArb, (d) => {
        const code = encodeDrawing(d);
        const back = decodeDrawing(code);
        expect(back.ok).toBe(true);
        if (back.ok) {
          expect(back.drawing).toEqual(normalize(d));
          expect(encodeDrawing(back.drawing)).toBe(code);
        }
      }),
      { numRuns: 400 },
    );
    // A template for a kind that has no ghost on the board is not part of the night: the same night, the same code.
    const a = small();
    const b = { ...small(), templates: { girl: 0, wisp: 0, shade: 1, snuffer: 1 } };
    expect(encodeDrawing(a)).toBe(encodeDrawing(b));
    // Two different drawings have different codes.
    fc.assert(
      fc.property(drawingArb, drawingArb, (x, y) => {
        const same = JSON.stringify(normalize(x)) === JSON.stringify(normalize(y));
        return same === (encodeDrawing(x) === encodeDrawing(y));
      }),
      { numRuns: 200 },
    );
    expect(() => encodeDrawing(emptyDrawing(8))).toThrow(/not complete/);
  });

  it('E2.4: a code that is cut, stretched, damaged, empty or foreign is rejected with a reason, and decoding never throws', () => {
    const code = encodeDrawing({ ...small(), items: { bell: 1, salt: 0, candle: 0 }, cards: [0, 2] });
    const reason = (c: unknown): string => {
      const r = decodeDrawing(c);
      expect(r.ok, String(c)).toBe(false);
      return r.ok ? '' : r.reason;
    };
    expect(decodeDrawing(code).ok).toBe(true);
    expect(reason('')).toMatch(/no night/);
    expect(reason(null)).toMatch(/no night/);
    expect(reason(42)).toMatch(/no night/);
    expect(reason('hello')).toMatch(/not a night code/);
    expect(reason(`${PREFIX}`)).toMatch(/cut short|character/);
    expect(reason(code.slice(0, -1))).toBeTruthy();
    expect(reason(`${code}A`)).toBeTruthy();
    expect(reason(`${code}AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`)).toMatch(/too long/);
    expect(reason(code.replace(/.$/, '+'))).toMatch(/character that does not belong/);
    expect(reason(`${PREFIX}${code.slice(PREFIX.length).replace(/^./, (c) => (c === 'A' ? 'B' : 'A'))}`)).toMatch(/damaged/);
    // A field that is out of range, with a check byte that matches: the fault is the field alone.
    const girlAt = 2 + 7 * 5 * 3;
    expect(reason(mended(code, (b) => setBits(b, girlAt + 4, 2, 3)))).toMatch(/shade has a page that does not exist/);
    expect(reason(mended(code, (b) => setBits(b, girlAt, 2, 3)))).toMatch(/girl has a page that does not exist/);
    expect(reason(mended(code, (b) => setBits(b, 0, 2, 3)))).toMatch(/taller than any night/);
    const cardsAt = girlAt + 8 + 6;
    expect(reason(mended(code, (b) => setBits(b, cardsAt + 2, 3, 7)))).toMatch(/not one of the cards/);
    // The bed is gone, a fourth ghost, a window the girl needs, an item too many.
    const tilesAt = 2;
    const tile = (x: number, y: number): number => tilesAt + (y * 7 + x) * 3;
    expect(reason(mended(code, (b) => setBits(b, tile(3, 0), 3, 0)))).toBe('Draw her bed first.');
    expect(reason(mended(code, (b) => setBits(b, tile(0, 0), 3, 2)))).toBe('There can be only one bed.');
    expect(reason(mended(code, (b) => [[0, 0], [1, 0], [2, 0]].forEach(([x, y]) => setBits(b, tile(x!, y!), 3, 5))))).toBe('A night has at most 3 ghosts.');
    expect(reason(mended(code, (b) => setBits(b, girlAt, 2, 1)))).toBe('Her page leaves for the window: draw the window.');
    expect(reason(mended(code, (b) => setBits(b, girlAt + 8, 6, 0b111111)))).toBe('You can have 3 items in all.');
    // Padding that is not zero is a second spelling of the same night.
    const withPadding = mended(encodeDrawing(small()), (b) => {
      b[b.length - 1] = b[b.length - 1]! | 1;
    });
    expect(reason(withPadding)).toMatch(/not the way the editor writes/);
    // A page for a kind with no ghost on the board is a second spelling, too.
    expect(reason(mended(encodeDrawing(small()), (b) => setBits(b, girlAt + 4, 2, 1)))).toMatch(/not the way the editor writes/);

    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string().map((s) => PREFIX + s), fc.anything()), (text) => {
        decodeDrawing(text);
      }),
      { numRuns: 600 },
    );
    fc.assert(
      fc.property(drawingArb, fc.nat(60), fc.nat(63), (d, at, to) => {
        const c = encodeDrawing(d);
        const i = PREFIX.length + (at % (c.length - PREFIX.length));
        const mutated = c.slice(0, i) + 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[to]! + c.slice(i + 1);
        const r = decodeDrawing(mutated);
        // A change that is accepted is a different night with its own, canonical code.
        if (r.ok) expect(encodeDrawing(r.drawing)).toBe(mutated);
      }),
      { numRuns: 400 },
    );
  });

  it('E2.5: every built-in night and challenge, shared and opened, plays identically: the same outcomes, the same n of m, the same fewest pieces', () => {
    for (const level of BUILT_IN) {
      const code = encodeDrawing(drawingOfLevel(level)!);
      const opened = levelFromCode(code);
      expect(opened.ok, level.id).toBe(true);
      if (!opened.ok) continue;
      const back = opened.level;
      expect(back.rows).toEqual(level.rows);
      const a = solveLevel(level);
      const b = solveLevel(back);
      expect([b.solutions, b.total], level.id).toEqual([a.solutions, a.total]);
      expect(levelSetups(back).minimum, level.id).toBe(levelSetups(level).minimum);
      expect(levelSetups(back).setups.length, level.id).toBe(levelSetups(level).setups.length);
      // The same plans, played on both, end the same way: the empty board and the first setups the solver found.
      const plans = [freshPlan(level), ...levelSetups(level).setups.slice(0, 6).map((s) => planOfSetup(level, s))];
      for (const plan of plans) expect(runNight(back, plan).outcome, level.id).toBe(runNight(level, plan).outcome);
      expect(runNight(back, freshPlan(back)).outcome).toBe('lost');
    }
  }, 30_000);

  it('E2.6: the link to play is #/drawn/<code> and the link to edit is #/draw/<code>; a broken code reaches its screen, which says so', () => {
    const code = encodeDrawing(small());
    expect(playHash(code)).toBe(`#/drawn/${code}`);
    expect(editHash(code)).toBe(`#/draw/${code}`);
    expect(shareLink(code, 'https://example.org/ward/index.html#/draw/x')).toBe(`https://example.org/ward/index.html#/drawn/${code}`);
    expect(parseRoute(playHash(code), [])).toEqual({ screen: 'drawn', code });
    expect(parseRoute(editHash(code), [])).toEqual({ screen: 'draw', code });
    expect(parseRoute('#/draw', [])).toEqual({ screen: 'draw' });
    expect(hashFor({ screen: 'draw' })).toBe('#/draw');
    expect(hashFor({ screen: 'draw', code })).toBe(editHash(code));
    expect(hashFor({ screen: 'drawn', code })).toBe(playHash(code));
    // The router does not judge the code: the screen reads it.
    expect(parseRoute('#/drawn/not-a-code', [])).toEqual({ screen: 'drawn', code: 'not-a-code' });
    expect(parseRoute('#/drawn/%E0%A4%A', [])).toEqual({ screen: 'drawn', code: '%E0%A4%A' });
    expect(parseRoute('#/drawn/', [])).toEqual({ screen: 'title' });
    expect(parseRoute('#/drawn/a/b', [])).toEqual({ screen: 'title' });
    expect(parseRoute('#/night/night1', ['night1'])).toEqual({ screen: 'night', id: 'night1' });
    const opened = levelFromCode(code);
    expect(opened.ok && opened.level.drawn).toEqual({ code });
    expect(levelFromCode('v1.AAAA')).toMatchObject({ ok: false });
  });

  it('E2.1: the limits of the room, the templates and the cards are what the code has room for', () => {
    // The fields are 2 and 3 bits wide: the editor's lists must fit in them.
    expect(LIMITS.maxHeight - LIMITS.minHeight).toBeLessThanOrEqual(2);
    for (const kind of KINDS) expect(TEMPLATES[kind].length).toBeLessThanOrEqual(4);
    expect(CARD_SET.length).toBeLessThanOrEqual(8);
    expect(LIMITS.cards).toBeLessThanOrEqual(3);
    expect(LIMITS.perItem).toBeLessThanOrEqual(3);
    expect(levelOf(small(), 'x').rows).toEqual(small().rows);
  });
});
