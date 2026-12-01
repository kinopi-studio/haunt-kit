import { HINTS } from './coach';
import type { CoachStep, CoachTarget } from './coach';
import { strongTile } from './glow';
import type { LevelDef } from './levels';
import { blankCount, usedCards } from './plan';
import type { Plan, Selection } from './plan';
import type { SealId } from './seals';
import { SEAL_IDS } from './seals';

/**
 * The guided first night (first-night F2, F7). A step is a function of the level, the phase, the plan, the selection and what the
 * player has done: it never reads the clock, and nothing here moves on by itself. The screen draws it (screens/spotlight.ts).
 */

/** What a step points at. A page is a spec page of an actor; the rest is what the coach points at. */
export type GuideAim = CoachTarget | { kind: 'page'; actor: string } | { kind: 'blank'; card: number };

/** What is lit while everything else dims: the aim itself, the whole board, the outcome in the side column, or the spec book. */
export type GuideSpot = 'aim' | 'board' | 'verdict' | 'book' | null;

export type GuideId = 'spec' | 'ring' | 'watch' | 'lost' | 'lost-again' | 'salt' | 'tile' | 'again' | 'dawn' | 'cards' | 'cards-slots' | 'ink';

export interface GuideStep {
  id: GuideId;
  /** The one short sentence on the slip. */
  text: string;
  aim: GuideAim | null;
  spot: GuideSpot;
  /** True when the rest of the screen dims. A note without a spotlight (`watch`) does not. */
  dim: boolean;
}

export interface GuideInput {
  phase: 'plan' | 'night' | 'won' | 'lost';
  plan: Plan;
  selection: Selection | null;
  /** The player has tapped the wisp's page, or gone on without it. */
  read: boolean;
  /** How many nights the guide has seen lost, the one just lost included. */
  losses: number;
}

/** The levels that have a guide: the Prologue (the whole sequence) and Night I (one step). */
export const GUIDED = ['prologue', 'night1'] as const;
export const hasGuide = (level: LevelDef): boolean => (GUIDED as readonly string[]).includes(level.id);

/** What each seal means, in a few words for the sentence of the dawn step (the longer rule is in `SEAL_RULE`). */
export const SEAL_MEANING: Record<SealId, string> = {
  survive: 'she lived to the dawn',
  lean: 'you used the fewest pieces',
  clean: 'every line you added did something',
};

const joinSeals = (): string => SEAL_IDS.map((id) => SEAL_MEANING[id]).join(', ').replace(/, ([^,]*)$/, ', and $1');

const step = (id: GuideId, text: string, aim: GuideAim | null, spot: GuideSpot, dim = true): GuideStep => ({ id, text, aim, spot, dim });

/** The sentence of each step of the Prologue, in one place so that a test can read them. */
export const SAY = {
  spec: 'This is the wisp\u2019s spec. Every bell, it does this line.',
  ring: 'Ring midnight with nothing placed, and watch.',
  watch: 'Watch. Each bell, the wisp does its line.',
  lost: 'The note names the line that did it. Fix the plan, then ring again.',
  lostAgain: 'Not there. Follow the footprints, and put the salt where they pass through the gap.',
  salt: 'Salt blocks a ghost. Tap the salt.',
  tile: 'Now tap a chalked tile.',
  again: 'Ring midnight again.',
  ringFirst: 'Ring midnight and watch.',
  dawn: `Dawn. The three seals, left to right: ${joinSeals()}.`,
  ink: 'Write the line yourself. Tap a word to change it.',
  cards: 'A card is a new line. Tap a card, then tap where it goes in a spec. Lines higher up win.',
} as const;

/**
 * The step of the Prologue's guide, or `null` for a level without one. The first row that fits wins, in this order:
 * night (watch), lost, won, then while planning: salt in hand (tile), salt placed (again), nothing placed and nothing lost yet
 * (spec, then ring), and otherwise salt. So a player who goes ahead lands on the row that fits and is never held back.
 */
export function guideStep(level: LevelDef, input: GuideInput): GuideStep | null {
  if (level.id !== 'prologue') return null;
  const { plan, selection } = input;
  switch (input.phase) {
    case 'night':
      return step('watch', SAY.watch, null, null, false);
    case 'lost':
      return input.losses >= 2 ? step('lost-again', SAY.lostAgain, { kind: 'retry' }, 'verdict', false) : step('lost', SAY.lost, { kind: 'retry' }, 'verdict', false);
    case 'won':
      // The steps that point at the ledger do not dim the page: the pages under the ledger recede by lying lower, with a softer shadow and paler ink (parchment PM6).
      return step('dawn', SAY.dawn, { kind: 'next' }, 'verdict', false);
    case 'plan':
      break;
  }
  if (selection?.kind === 'item') {
    const tile = strongTile(level, plan, selection.type);
    return step('tile', SAY.tile, tile ? { kind: 'tile', ...tile } : null, 'board');
  }
  if (plan.items.length > 0) return step('again', input.losses > 0 ? SAY.again : SAY.ringFirst, { kind: 'ring' }, 'aim');
  if (input.losses === 0) {
    return input.read ? step('ring', SAY.ring, { kind: 'ring' }, 'aim') : step('spec', SAY.spec, { kind: 'page', actor: 'wisp' }, 'aim');
  }
  return step('salt', SAY.salt, { kind: 'tool', type: 'salt' }, 'aim');
}

/**
 * Night I's one step (F7.1). It stands in front of the coach's `Take a card` and slot steps until the first card is in a spec: with no
 * card in hand it points at the first card, with one in hand at the book, where every open line shows its caret, and it aims at the slot
 * the coach wants. `coach` is the step the coach would give: the guide adds the sentence and the spotlight, not a second opinion.
 */
export function cardsStep(level: LevelDef, input: Pick<GuideInput, 'phase' | 'plan' | 'selection'>, coach: CoachStep | null): GuideStep | null {
  if (level.id !== 'night1' || input.phase !== 'plan' || usedCards(input.plan).size > 0) return null;
  const hint = HINTS[level.id]!;
  const { selection } = input;
  if (selection?.kind === 'card') {
    const wanted = hint.cards.find((c) => c.card === selection.card) ?? hint.cards[0]!;
    const aim = coach?.target?.kind === 'slot' ? coach.target : ({ kind: 'slot', actor: wanted.actor, at: wanted.at } as const);
    return step('cards-slots', SAY.cards, aim, 'book');
  }
  if (coach?.id.startsWith('card-') && coach.target?.kind === 'card') return step('cards', SAY.cards, coach.target, 'aim');
  return null;
}

/** The id under which the one step of the blank card is remembered in `mw.guide`. */
export const INK_GUIDE = 'ink';

/**
 * The one step of a blank card (rule-forge W4.8): the first time a level has one, it lights the blank card and points at its first word, and
 * waits until the player has tapped a word (or the quill). `touched` is that tap. It is a function of the level, the phase and the tap only.
 */
export function inkStep(level: LevelDef, input: Pick<GuideInput, 'phase'> & { touched: boolean }): GuideStep | null {
  if (blankCount(level) === 0 || input.phase !== 'plan' || input.touched) return null;
  return step('ink', SAY.ink, { kind: 'blank', card: level.cards.length }, 'aim');
}
