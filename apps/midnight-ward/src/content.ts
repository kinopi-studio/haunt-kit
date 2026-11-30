import { ghostWords } from './drawing';
import type { LevelDef } from './levels';

/** What a level teaches, in the words the level select and the play screen show. */
export interface LevelInfo {
  /** The numeral or name on the title card: `Prologue`, `I`, `IV`. */
  numeral: string;
  /** The idea the level teaches, in a few words. */
  concept: string;
  /** One or two plain sentences. */
  lesson: string;
}

export const LEVEL_INFO: Record<string, LevelInfo> = {
  prologue: {
    numeral: 'Prologue',
    concept: 'Condition and action',
    lesson: 'Salt blocks a ghost. Read the wisp\u2019s spec, then put the salt where it must pass.',
  },
  night1: {
    numeral: 'I',
    concept: 'Rule order',
    lesson: 'Only the first true line runs. A card placed under an always-true line can never fire.',
  },
  night2: {
    numeral: 'II',
    concept: 'Boundaries',
    lesson: 'Every condition has an edge: \u201chas struck 3\u201d is true from bell 3 on, and a bell is heard only within 2 steps.',
  },
  night3: {
    numeral: 'III',
    concept: 'Side effects',
    lesson: 'One line can change another actor\u2019s condition. The snuffer puts the candle out, and the wisp was held by it.',
  },
  night4: {
    numeral: 'IV',
    concept: 'Contradiction and change',
    lesson: 'Two lines can be true at once, and the first one wins. At the sixth bell the wisp writes itself a new first line.',
  },
  night5: {
    numeral: 'V',
    concept: 'The whole spec',
    lesson: 'Order, the edge of a word, a side effect and a spec that rewrites itself, all in one room.',
  },
};

/** The goal of every night, written at the top of the board beside the twelve bells (F1.1). */
export const GOAL = 'Keep her safe until the twelfth bell.';

/**
 * What the line under the heading says on the first two nights: the loss and the loop (F1.2). The other nights keep their lesson.
 * The level select still shows the lesson, which says what the night teaches.
 */
export const PLAY_LESSON: Record<string, string> = {
  prologue: 'If a ghost reaches her, she is gone. Plan, ring midnight, watch, fix it and ring again.',
  night1: 'If a ghost reaches her, she is gone. Plan, ring midnight, watch, fix it and ring again.',
};

/** The line under the heading of the play screen. */
export function playLesson(level: LevelDef): string {
  return PLAY_LESSON[level.id] ?? levelInfo(level).lesson;
}

/** What the heading of a night that a player drew says: the folio, the ghosts it holds, and one sentence. */
export const DRAWN_FOLIO = 'Drawn by a player';
export const DRAWN_LESSON = 'Someone drew this night. Read its pages, then keep her safe.';

/** The night a level belongs to: a challenge, and a level written in ink, belong to the night they vary (`night4-challenge` to `night4`). */
export const nightOf = (level: LevelDef): string => (level.challenge?.of ?? level.id).replace(/-challenge$/, '');

export function levelInfo(level: LevelDef): LevelInfo {
  if (level.drawn) return { numeral: DRAWN_FOLIO, concept: ghostWords({ rows: level.rows.slice(1, -1) }), lesson: DRAWN_LESSON };
  // A challenge says what it is by its title and its rule, under the numeral of its night.
  if (level.challenge) return { numeral: LEVEL_INFO[nightOf(level)]?.numeral ?? level.name, concept: level.challenge.title, lesson: level.challenge.rule };
  return LEVEL_INFO[level.id] ?? { numeral: level.name, concept: '', lesson: '' };
}

/** The name of a night as the heading shows it: `Prologue`, `Night I`. A challenge has the name of its night. */
export function nightTitle(level: LevelDef): string {
  if (level.drawn) return DRAWN_FOLIO;
  const base = nightOf(level);
  return base === 'prologue' ? 'Prologue' : `Night ${LEVEL_INFO[base]?.numeral ?? level.name}`;
}

const KIND_WORD: Record<string, string> = { girl: 'girl', wisp: 'wisp', shade: 'shade', snuffer: 'snuffer' };
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export interface Names {
  /** For a page title or a label: `The girl`, `Wisp I`. */
  title(actorId: string): string;
  /** Inside a sentence: `the girl`, `Wisp I`. */
  name(actorId: string): string;
  /** `I` or `II` when several actors share a kind, else an empty string. */
  numeral(actorId: string): string;
}

/** Names for the actors of a world. Several actors of one kind are told apart by numerals, in turn order. */
export function makeNames(actors: readonly { id: string; kind: string }[]): Names {
  const byId = new Map(actors.map((a) => [a.id, a]));
  const numeral = (id: string): string => {
    const actor = byId.get(id);
    if (!actor) return '';
    const same = actors.filter((a) => a.kind === actor.kind);
    return same.length > 1 ? (NUMERALS[same.indexOf(actor)] ?? String(same.indexOf(actor) + 1)) : '';
  };
  const word = (id: string): string => KIND_WORD[byId.get(id)?.kind ?? ''] ?? id;
  const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
  const ghost = (id: string): string => `${capital(word(id))}${numeral(id) ? ` ${numeral(id)}` : ''}`;
  return {
    numeral,
    title: (id) => (byId.get(id)?.kind === 'girl' ? 'The girl' : ghost(id)),
    name: (id) => (byId.get(id)?.kind === 'girl' ? 'the girl' : ghost(id)),
  };
}

/**
 * One page of the girl's diary before each night, two or three lines that set the mood and hint at the night's idea. The
 * Prologue has none: it comes before the diary starts. The page is shown the first time a night is opened.
 */
export const JOURNAL: Record<string, readonly string[]> = {
  night1: [
    'The two grey ones came back tonight. They do the first thing they were told and never look at the rest.',
    'If I want them to hear me, my words must come before theirs.',
  ],
  night2: [
    'Something tall stands under the window now. It is three steps from my bed, and three is near enough: it is awake before I move.',
    'The clock in the hall says when I may leave my bed. From the third bell, and every bell after. A bell I hang is heard two steps away, no more.',
  ],
  night3: [
    'A small bent one carries a snuffer on a long pole. It walks to every candle I leave burning.',
    'The grey one waits only while a flame is lit. Whatever the snuffer does, the grey one hears of it.',
  ],
  night4: [
    'Tonight the grey one has two minds. When I come near it follows, and when the bell is near it flees, and both are true at once.',
    'At the sixth bell it writes itself a new first line. I will watch the page, and not the dark.',
  ],
  night5: [
    'Tomorrow the doctor signs my paper and I go home at dawn. This is the last night in the ward, and every one of them has come.',
    'The grey one with two minds, the tall one who sleeps by a flame, the small one with his pole. I will read each page to the end before I hang the bell.',
  ],
};

/** The idea each night taught, in the order the ending lists them. `id` is the level whose seals belong to it. */
export const IDEAS: readonly { id: string; idea: string; line: string }[] = [
  { id: 'prologue', idea: 'Condition and action', line: 'Every rule is a condition and an action. Read what it waits for, then what it does.' },
  { id: 'night1', idea: 'Rule order and shadowing', line: 'Only the first true line runs. A line under an always-true line never fires.' },
  { id: 'night2', idea: 'Boundaries', line: 'Every condition has an edge: where \u201cnear\u201d stops, and from which bell \u201chas struck\u201d holds.' },
  { id: 'night3', idea: 'Side effects', line: 'One line can change what another spec says. Follow what an action leaves behind.' },
  { id: 'night4', idea: 'Contradiction and change', line: 'Two lines can be true at once, and a spec can rewrite itself while it runs.' },
  { id: 'night5', idea: 'The whole spec', line: 'The last night used all of it at once: the order of the lines, the edge of a word, a side effect and a spec that rewrites itself.' },
];
