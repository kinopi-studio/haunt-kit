import { loadSpec } from 'haunt-kit';
import type { BlankSpec, Rule } from 'haunt-kit';
import { CHALLENGES } from './levels-challenges';
import { LEVELS } from './levels';
import type { LevelDef } from './levels';
import { createRegistry } from './vocab';
import type { PlacedItem } from './vocab';

/**
 * A night that a player draws. It is made of the rows of a map (the legend of `vocab.ts`), a template for the girl and for each kind of ghost,
 * the items and the cards. Everything in it comes from the nights of the game: the editor adds no word and no rule.
 */
export interface Drawing {
  /** 9 characters wide, 7 to 9 rows, a wall on the border. Inside: `.` floor, `#` wall, `B` bed, `W` window, `w` `s` `n` ghosts, `c` a lit candle. */
  rows: string[];
  /** The index of the template of each kind. A kind with no ghost on the board has 0. */
  templates: Templates;
  items: Record<PlacedItem, number>;
  /** Indexes into `CARD_SET`, in the order the player gets them. */
  cards: number[];
  /** Blank cards, as indexes into `BLANK_OFFERS`: each is a card the player writes from that offer. Absent when there is none. */
  blanks?: number[];
}

export type Kind = 'girl' | 'wisp' | 'shade' | 'snuffer';
export type Templates = Record<Kind, number>;

export const KINDS: readonly Kind[] = ['girl', 'wisp', 'shade', 'snuffer'];
export const GHOST_KINDS: readonly Exclude<Kind, 'girl'>[] = ['wisp', 'shade', 'snuffer'];
export const ITEM_TYPES: readonly PlacedItem[] = ['bell', 'salt', 'candle'];

/** The tile characters inside the room, in the order the share code numbers them. */
export const TILES = '.#BWwsnc';

/** What may be drawn, and the most of each. */
export const LIMITS = { width: 9, minHeight: 7, maxHeight: 9, ghosts: 3, windows: 1, candles: 2, items: 3, perItem: 3, cards: 3, blanks: 2 } as const;

/** A character spec taken from the nights. The lines are the lines of a spec file, word for word. */
export interface Template {
  name: string;
  /** The night it comes from, for the sentence under the list. */
  from: string;
  lines: string[];
}

const WISP_STAYS = ['IF a lit candle is near, THEN THE wisp SHALL stay still.', 'THE wisp SHALL move toward the girl.'];

/** The specs of the existing nights, by the kind of character they are about. The order is part of the share code of version 1. */
export const TEMPLATES: Record<Kind, readonly Template[]> = {
  girl: [
    { name: 'Sleeps', from: 'Night I', lines: ['THE girl SHALL stay still.'] },
    { name: 'Leaves for the window at bell 3', from: 'Night II', lines: ['WHEN the clock has struck 3, THE girl SHALL walk toward the window.'] },
  ],
  wisp: [
    { name: 'Follows her', from: 'Night I', lines: ['THE wisp SHALL move toward the girl.'] },
    { name: 'Held by a candle', from: 'Night III', lines: WISP_STAYS },
    {
      name: 'Two minds and a rewrite',
      from: 'Night IV',
      lines: [
        'WHEN the girl is near, THE wisp SHALL move toward the girl.',
        'IF the bell is near, THEN THE wisp SHALL move away from the girl.',
        'THE wisp SHALL move toward the girl.',
        'WHEN the clock strikes 6, THE wisp SHALL write "WHEN the girl is near, THE wisp SHALL move toward the girl." at line 1.',
      ],
    },
    { name: 'Deaf to the candle from bell 3', from: 'the Night III challenge', lines: ['WHEN the clock has struck 3, THE wisp SHALL move toward the girl.', ...WISP_STAYS] },
  ],
  shade: [
    { name: 'Wakes when she is near', from: 'Night II', lines: ['WHEN the girl is near, THE shade SHALL move toward the girl.', 'THE shade SHALL stay still.'] },
    {
      name: 'Waits for the ninth bell',
      from: 'Night V',
      lines: ['IF a lit candle is near, THEN THE shade SHALL stay still.', 'WHEN the clock has struck 9, THE shade SHALL move toward the girl.', 'THE shade SHALL stay still.'],
    },
  ],
  snuffer: [
    {
      name: 'Hunts the candles',
      from: 'Night III',
      lines: ['WHEN a lit candle is near, THE snuffer SHALL snuff the candle.', 'WHEN the girl is near, THE snuffer SHALL move toward the girl.', 'THE snuffer SHALL move toward the candle.'],
    },
    { name: 'Snuffs, then follows the flame', from: 'Night V', lines: ['WHEN a lit candle is near, THE snuffer SHALL snuff the candle.', 'THE snuffer SHALL move toward the candle.'] },
  ],
};

/**
 * Every distinct card of the nights and challenges, once, in a fixed order. It is a list and not derived, so that a share code of version 1
 * means the same cards for ever. A test checks that every card of every level is in it.
 */
export const CARD_SET: readonly Rule[] = [
  { kw: 'IF', cond: 'bell_near', act: 'stay' },
  { kw: 'IF', cond: 'candle_near', act: 'stay' },
  { kw: 'IF', cond: 'bell_near', act: 'away_girl' },
  { kw: 'WHEN', cond: 'tick_after', act: 'toward_bed', n: 5 },
  { kw: 'IF', cond: 'candle_near', act: 'toward_girl' },
];

/**
 * What a blank card of a drawn night may offer: three short lists of registered words (every list is checked by `checkBlank`, at most 8 rules). Like
 * `CARD_SET` it is a literal, so that a share code means the same offers for ever, and the order is part of the code.
 */
export interface BlankOffer {
  name: string;
  spec: BlankSpec;
}
export const BLANK_OFFERS: readonly BlankOffer[] = [
  { name: 'the bell or the girl', spec: { conds: [{ cond: 'bell_near' }, { cond: 'girl_near' }], acts: ['stay', 'away_girl'] } },
  { name: 'the candle or the girl', spec: { conds: [{ cond: 'candle_near' }, { cond: 'girl_near' }], acts: ['stay', 'toward_girl'] } },
  { name: 'the clock or the bell', spec: { conds: [{ cond: 'tick_after', ns: [4, 8] }, { cond: 'bell_near' }], acts: ['stay', 'away_girl'] } },
];

/** The index of a rule in the card set, or -1. */
export const cardIndex = (rule: Rule): number => CARD_SET.findIndex((c) => c.kw === rule.kw && c.cond === rule.cond && c.act === rule.act && c.n === rule.n);

const GHOST_OF: Record<string, Exclude<Kind, 'girl'>> = { w: 'wisp', s: 'shade', n: 'snuffer' };
const CHAR_OF: Record<Exclude<Kind, 'girl'>, string> = { wisp: 'w', shade: 's', snuffer: 'n' };

/** The number of rows and the interior of a drawing, as tiles. */
export const heightOf = (d: Pick<Drawing, 'rows'>): number => d.rows.length;

/** How many tiles of one character the room holds. */
export const countTiles = (rows: readonly string[], ch: string): number => rows.reduce((n, row) => n + [...row].filter((c) => c === ch).length, 0);

/** The kinds of ghost that stand in the room. */
export const kindsOnBoard = (d: Pick<Drawing, 'rows'>): Exclude<Kind, 'girl'>[] => GHOST_KINDS.filter((k) => countTiles(d.rows, CHAR_OF[k]) > 0);

export const ghostCount = (d: Pick<Drawing, 'rows'>): number => GHOST_KINDS.reduce((n, k) => n + countTiles(d.rows, CHAR_OF[k]), 0);

export const itemTotal = (items: Drawing['items']): number => ITEM_TYPES.reduce((n, t) => n + items[t], 0);

/** A room with nothing in it but its walls. */
export function emptyDrawing(height = 8): Drawing {
  const rows = [
    '#########',
    ...Array.from({ length: height - 2 }, () => '#.......#'),
    '#########',
  ];
  return { rows, templates: { girl: 0, wisp: 0, shade: 0, snuffer: 0 }, items: { bell: 0, salt: 0, candle: 0 }, cards: [] };
}

const isInt = (n: unknown, low: number, high: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= low && n <= high;

/**
 * What is wrong with a drawing, as sentences, most pressing first. A drawing with no problem is complete. The first sentences are about what
 * a player has not drawn yet; the later ones are limits that the editor never lets a player break, and that a share code could.
 */
export function checkDrawing(d: Drawing): string[] {
  const { rows } = d;
  const problems: string[] = [];
  const h = rows.length;
  if (h < LIMITS.minHeight || h > LIMITS.maxHeight || rows.some((r) => typeof r !== 'string' || r.length !== LIMITS.width)) {
    return [`The room must be ${LIMITS.width} tiles wide and ${LIMITS.minHeight} to ${LIMITS.maxHeight} tall.`];
  }
  const border = rows.every((r, y) => (y === 0 || y === h - 1 ? /^#+$/.test(r) : r[0] === '#' && r[LIMITS.width - 1] === '#'));
  if (!border) return ['The room needs a wall all round it.'];
  const inside = rows.slice(1, -1).map((r) => r.slice(1, -1));
  if (inside.some((r) => [...r].some((c) => !TILES.includes(c)))) return ['The room holds a tile that does not exist.'];

  const beds = countTiles(inside, 'B');
  if (beds === 0) problems.push('Draw her bed first.');
  if (beds > 1) problems.push('There can be only one bed.');
  const ghosts = ghostCount({ rows: inside });
  if (ghosts === 0) problems.push('Add a ghost: a night needs one.');
  if (ghosts > LIMITS.ghosts) problems.push(`A night has at most ${LIMITS.ghosts} ghosts.`);
  const windows = countTiles(inside, 'W');
  if (windows > LIMITS.windows) problems.push('There can be only one window.');
  if (countTiles(inside, 'c') > LIMITS.candles) problems.push(`The room has at most ${LIMITS.candles} candles drawn on it.`);
  if (d.templates.girl === 1 && windows === 0) problems.push('Her page leaves for the window: draw the window.');
  for (const kind of KINDS) {
    if (!isInt(d.templates[kind], 0, TEMPLATES[kind].length - 1)) problems.push(`There is no such page for the ${kind}.`);
  }
  for (const type of ITEM_TYPES) {
    if (!isInt(d.items[type], 0, LIMITS.perItem)) problems.push(`You can have 0 to ${LIMITS.perItem} of each item.`);
  }
  if (itemTotal(d.items) > LIMITS.items) problems.push(`You can have ${LIMITS.items} items in all.`);
  if (d.cards.length > LIMITS.cards || d.cards.some((c) => !isInt(c, 0, CARD_SET.length - 1))) problems.push(`You can have ${LIMITS.cards} cards in all, from the cards of the nights.`);
  const blanks = d.blanks ?? [];
  if (blanks.length > LIMITS.blanks || blanks.some((b) => !isInt(b, 0, BLANK_OFFERS.length - 1))) problems.push(`You can have ${LIMITS.blanks} blank cards, each from one of the ${BLANK_OFFERS.length} offers.`);
  else if (d.cards.length + blanks.length > LIMITS.cards) problems.push(`You can have ${LIMITS.cards} cards in all, blank ones included.`);
  if (countTiles(rows, '.') < itemTotal(d.items)) problems.push('There is not enough bare floor for the items.');
  return problems;
}

/** The same drawing with the template of a kind that has no ghost reset to 0, so that one drawing has one code. */
export function normalize(d: Drawing): Drawing {
  const on = new Set<Kind>(['girl', ...kindsOnBoard({ rows: d.rows.slice(1, -1) })]);
  const templates = { ...d.templates };
  for (const kind of KINDS) if (!on.has(kind)) templates[kind] = 0;
  const out: Drawing = { rows: [...d.rows], templates, items: { ...d.items }, cards: [...d.cards] };
  if (d.blanks && d.blanks.length > 0) out.blanks = [...d.blanks];
  return out;
}

/** The spec text of a drawing: a section for the girl and for each kind of ghost on the board, its lines word for word from the nights. */
export function specTextOf(d: Drawing): string {
  const on = new Set<Kind>(['girl', ...kindsOnBoard({ rows: d.rows.slice(1, -1) })]);
  const sections = KINDS.filter((k) => on.has(k)).map((k) => `## The ${k}\n\n${TEMPLATES[k][d.templates[k]]!.lines.join('\n')}`);
  return `# A drawn night\n\nDrawn by a player.\n\n${sections.join('\n\n')}\n`;
}

/** The level of a complete drawing. `code` is its share code: it is part of the id, so that two drawings never share a cache entry. */
export function levelOf(d: Drawing, code: string): LevelDef {
  const problems = checkDrawing(d);
  if (problems.length > 0) throw new Error(`the drawing is not complete: ${problems[0]}`);
  const n = normalize(d);
  return {
    id: `drawn:${code}`,
    name: 'A drawn night',
    rows: n.rows,
    specText: specTextOf(n),
    items: ITEM_TYPES.flatMap((t) => Array<PlacedItem>(n.items[t]).fill(t)),
    cards: n.cards.map((c) => ({ ...CARD_SET[c]! })),
    ...(n.blanks ? { blanks: n.blanks.map((b) => BLANK_OFFERS[b]!.spec) } : {}),
    drawn: { code },
  };
}

/** The drawing of a built-in night or challenge, or `null` when it cannot be expressed (a rule that no template holds, a card outside the set). */
export function drawingOfLevel(level: LevelDef): Drawing | null {
  const registry = createRegistry();
  // A level with a blank card has the offer of its own: the editor's three offers are not it.
  if (level.blanks) return null;
  const { spec, errors } = loadSpec(level.specText, registry);
  if (errors.length > 0) return null;
  const inside = level.rows.slice(1, -1).map((r) => r.slice(1, -1));
  const on = new Set<Kind>(['girl', ...kindsOnBoard({ rows: inside })]);
  const templates: Templates = { girl: 0, wisp: 0, shade: 0, snuffer: 0 };
  const events: unknown[] = [];
  for (const kind of KINDS) {
    if (!on.has(kind)) continue;
    const found = TEMPLATES[kind].findIndex((t) => {
      const parsed = loadSpec(t.lines.join('\n'), registry).spec;
      if (JSON.stringify(parsed.actors[kind] ?? []) !== JSON.stringify(spec.actors[kind] ?? [])) return false;
      return true;
    });
    if (found < 0) return null;
    templates[kind] = found;
    events.push(...loadSpec(TEMPLATES[kind][found]!.lines.join('\n'), registry).spec.events);
  }
  if (JSON.stringify(events) !== JSON.stringify(spec.events)) return null;
  const items = { bell: 0, salt: 0, candle: 0 };
  for (const type of level.items) items[type]++;
  const cards = level.cards.map(cardIndex);
  if (cards.some((c) => c < 0)) return null;
  const drawing: Drawing = { rows: [...level.rows], templates, items, cards };
  return checkDrawing(drawing).length === 0 ? drawing : null;
}

/** Every built-in night and challenge. */
export const BUILT_IN: readonly LevelDef[] = [...LEVELS, ...CHALLENGES];

// ---- drawing: what each tool does ----

export type Pen = 'wall' | 'floor' | 'bed' | 'window' | 'candle' | 'wisp' | 'shade' | 'snuffer';

export const PENS: readonly Pen[] = ['wall', 'floor', 'bed', 'window', 'candle', 'wisp', 'shade', 'snuffer'];

const PEN_CHAR: Record<Pen, string> = { wall: '#', floor: '.', bed: 'B', window: 'W', candle: 'c', wisp: 'w', shade: 's', snuffer: 'n' };

/** The character a pen draws. */
export const penChar = (pen: Pen): string => PEN_CHAR[pen];

/** The pen that draws a tile character, or `null` for a character that is not a pen's. */
export const penOf = (ch: string): Pen | null => PENS.find((p) => PEN_CHAR[p] === ch) ?? null;

/** What the player sees when a pen cannot be used here. */
export type Painted = { drawing: Drawing } | { refused: string };

const GHOST_PEN: Record<string, true> = { wisp: true, shade: true, snuffer: true };

const WORD: Record<Pen, string> = { wall: 'wall', floor: 'floor', bed: 'bed', window: 'window', candle: 'candle', wisp: 'wisp', shade: 'shade', snuffer: 'snuffer' };

/** The word for the piece a pen draws, for a sentence. */
export const penWord = (pen: Pen): string => WORD[pen];

/**
 * Draws on the tile (`x`, `y`) of the room: a column from 0 and a row from 0, both counted from the top left corner of the whole room, so that
 * the border (column 0 and 8) is out of reach. A piece replaces what was there. The bed and the window move when they are drawn again. A pen
 * that would pass a limit is refused, and the sentence says which.
 */
export function paint(d: Drawing, x: number, y: number, pen: Pen): Painted {
  const h = d.rows.length;
  if (x < 1 || y < 1 || x > LIMITS.width - 2 || y > h - 2) return { refused: 'That is the wall of the room.' };
  const ch = PEN_CHAR[pen];
  const here = d.rows[y]![x]!;
  if (here === ch) return { drawing: d };
  const rows = [...d.rows];
  const set = (px: number, py: number, c: string): void => {
    rows[py] = rows[py]!.slice(0, px) + c + rows[py]!.slice(px + 1);
  };
  // A piece that only one of may stand moves from where it was.
  if (pen === 'bed' || pen === 'window') {
    rows.forEach((row, ry) => {
      const rx = row.indexOf(ch);
      if (rx >= 0) set(rx, ry, '.');
    });
  }
  const without = (c: string): number => countTiles(d.rows, c) - (here === c ? 1 : 0);
  if (pen === 'candle' && without('c') >= LIMITS.candles) return { refused: `The room has room for ${LIMITS.candles} candles.` };
  if (pen in GHOST_PEN) {
    const others = ghostCount({ rows: d.rows }) - (ghostKindOf(here) ? 1 : 0);
    if (others >= LIMITS.ghosts) return { refused: `A night has at most ${LIMITS.ghosts} ghosts.` };
  }
  set(x, y, ch);
  return { drawing: normalize({ ...d, rows }) };
}

/** The kind of ghost on a tile character, or `null`. */
export const ghostKindOf = (ch: string): Exclude<Kind, 'girl'> | null => GHOST_OF[ch] ?? null;

/** The room one row taller or shorter (`height` from 7 to 9). A shorter room loses what stood in the rows that go. */
export function resize(d: Drawing, height: number): Drawing {
  const h = Math.max(LIMITS.minHeight, Math.min(LIMITS.maxHeight, height));
  const inner = d.rows.slice(1, -1);
  const want = h - 2;
  const rows = ['#########', ...Array.from({ length: want }, (_, i) => inner[i] ?? '#.......#'), '#########'];
  return normalize({ ...d, rows });
}

/** Sets how many of an item the player gets, keeping the total and each type within the limits. Returns the drawing unchanged when it cannot. */
export function setItems(d: Drawing, type: PlacedItem, count: number): Drawing {
  const n = Math.max(0, Math.min(LIMITS.perItem, count));
  const items = { ...d.items, [type]: n };
  return itemTotal(items) > LIMITS.items ? d : { ...d, items };
}

/** One more of a card, at the end of the list. Unchanged at the limit. */
export function addCard(d: Drawing, card: number): Drawing {
  return d.cards.length + (d.blanks?.length ?? 0) >= LIMITS.cards || card < 0 || card >= CARD_SET.length ? d : { ...d, cards: [...d.cards, card] };
}

/** One more blank card of an offer. Unchanged at the limit of blank cards, or of cards in all. */
export function addBlank(d: Drawing, offer: number): Drawing {
  const blanks = d.blanks ?? [];
  if (offer < 0 || offer >= BLANK_OFFERS.length || blanks.length >= LIMITS.blanks || d.cards.length + blanks.length >= LIMITS.cards) return d;
  return { ...d, blanks: [...blanks, offer].sort((a, b) => a - b) };
}

/** One less blank card of an offer. */
export function removeBlank(d: Drawing, offer: number): Drawing {
  const blanks = d.blanks ?? [];
  const at = blanks.indexOf(offer);
  if (at < 0) return d;
  const rest = blanks.filter((_, i) => i !== at);
  const { blanks: _gone, ...without } = d;
  void _gone;
  return rest.length > 0 ? { ...without, blanks: rest } : without;
}

/** One less of a card: the last time it is in the list. */
export function removeCard(d: Drawing, card: number): Drawing {
  const at = d.cards.lastIndexOf(card);
  return at < 0 ? d : { ...d, cards: d.cards.filter((_, i) => i !== at) };
}

export function setTemplate(d: Drawing, kind: Kind, template: number): Drawing {
  return template < 0 || template >= TEMPLATES[kind].length ? d : { ...d, templates: { ...d.templates, [kind]: template } };
}

const COUNT_WORD = ['no', 'a', 'two', 'three'];
const PLURAL: Record<Exclude<Kind, 'girl'>, string> = { wisp: 'wisps', shade: 'shades', snuffer: 'snuffers' };

/** The ghosts of a drawing in words, as the heading of the play screen says them: `A wisp and two shades`. */
export function ghostWords(d: Pick<Drawing, 'rows'>): string {
  const parts = GHOST_KINDS.flatMap((k) => {
    const n = countTiles(d.rows, CHAR_OF[k]);
    return n === 0 ? [] : [`${COUNT_WORD[n] ?? n} ${n === 1 ? k : PLURAL[k]}`];
  });
  const text = parts.length <= 1 ? (parts[0] ?? 'no ghosts') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
