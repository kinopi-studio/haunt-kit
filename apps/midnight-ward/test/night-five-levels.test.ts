// @vitest-environment happy-dom
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadSpec } from 'haunt-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDEAS, JOURNAL, levelInfo, makeNames } from '../src/content';
import { hintFor } from '../src/hint';
import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, NIGHT_5, PROLOGUE, buildWorld } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { runNight } from '../src/night';
import { levelSetups, planOfSetup } from '../src/pieces';
import { freshPlan, insertCard, levelActors, placeItem } from '../src/plan';
import { mountPlay } from '../src/screens/play';
import { PAGE_MARKS } from '../src/screens/icons';
import { mountEnding } from '../src/screens/ending';
import { mountLevels } from '../src/screens/levels';
import { sealsOf } from '../src/seals';
import { emptyBoard, solveLevel } from '../src/solve';
import { createRegistry } from '../src/vocab';
import type { Screen } from '../src/app';
import { bruteForce } from './fixtures/brute-force';
import { testServices } from './fixtures/services';

const here = import.meta.dirname;
const kit = join(here, '../../../packages/haunt-kit/src');

/** The conditions and actions the rules of a level use, read from its world and its cards. */
function wordsOf(level: LevelDef): Set<string> {
  const words = new Set<string>();
  for (const actor of buildWorld(level).actors) for (const line of actor.lines) [line.rule.cond, line.rule.act].forEach((w) => words.add(w));
  for (const card of level.cards) [card.cond, card.act].forEach((w) => words.add(w));
  for (const event of buildWorld(level).events) [event.rule.cond, event.rule.act].forEach((w) => words.add(w));
  return words;
}

/** Night V with the shade waking at another bell, or with no rewrite. A copy of the real specs with one idea taken out. */
const withShadeAt = (n: number): LevelDef => ({ ...NIGHT_5, id: `night5-shade-${n}`, specText: NIGHT_5.specText.replace('has struck 9', `has struck ${n}`) });
const withoutRewrite = (): LevelDef => ({ ...NIGHT_5, id: 'night5-no-rewrite', specText: NIGHT_5.specText.replace(/## The sixth bell[\s\S]*$/, '') });

describe('Night V is tuned with the solver', () => {
  it('N1.1: the levels are the Prologue and Nights I to V in order, and none of them is a challenge', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(['prologue', 'night1', 'night2', 'night3', 'night4', 'night5']);
    expect(LEVELS.map((l) => l.name)).toEqual(['Prologue', 'Night I', 'Night II', 'Night III', 'Night IV', 'Night V']);
    for (const level of LEVELS) expect(level.challenge, level.id).toBeUndefined();
  });

  it('N1.2: Night V has three ghosts, one item and cards, a spec file the parser accepts, and only words the vocabulary registers', () => {
    const world = buildWorld(NIGHT_5);
    expect(world.actors.filter((a) => a.kind !== 'girl').map((a) => a.kind).sort()).toEqual(['shade', 'snuffer', 'wisp']);
    expect(NIGHT_5.items).toEqual(['bell']);
    expect(NIGHT_5.cards.length).toBeGreaterThanOrEqual(2);
    expect(existsSync(join(here, '../specs/night-5.md'))).toBe(true);
    const { errors } = loadSpec(NIGHT_5.specText, createRegistry());
    expect(errors).toEqual([]);
    // Every word is one that an earlier night already uses: no condition or action was added for it (N1.9).
    const earlier = new Set<string>();
    for (const level of [PROLOGUE, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4]) wordsOf(level).forEach((w) => earlier.add(w));
    for (const word of wordsOf(NIGHT_5)) expect(earlier.has(word), `${word} is new`).toBe(true);
  });

  it('N1.3: fewer than 10% of the setups survive, at least 2 do, and the empty board loses', () => {
    const { solutions, total } = solveLevel(NIGHT_5);
    expect(solutions).toBeGreaterThanOrEqual(2);
    expect((100 * solutions) / total, `${solutions} of ${total}`).toBeLessThan(10);
    expect(emptyBoard(NIGHT_5)).toBe('violated');
  });

  it('N1.4: the fewest pieces are 3 or 4, equal to the solver\u2019s list and to a brute force written with plain loops', () => {
    const { setups, minimum } = levelSetups(NIGHT_5);
    expect(minimum).toBeGreaterThanOrEqual(3);
    expect(minimum).toBeLessThanOrEqual(4);
    expect(minimum).toBe(Math.min(...setups.map((s) => s.pieces)));
    const brute = bruteForce(NIGHT_5);
    const solved = solveLevel(NIGHT_5);
    expect([brute.wins, brute.total, brute.minPieces]).toEqual([solved.solutions, solved.total, minimum]);
  });

  it('N1.5: every card is used by a surviving setup, and every card can be put where it never fires', () => {
    const { setups } = levelSetups(NIGHT_5);
    const first = setups[0]!;
    NIGHT_5.cards.forEach((_, card) => {
      expect(setups.some((s) => s.cards.some((c) => c.card === card)), `card ${card + 1} is used`).toBe(true);
      let dead = false;
      for (const actor of levelActors(NIGHT_5)) {
        const base = planOfSetup(NIGHT_5, { ...first, cards: [] });
        for (let at = 0; at <= base.lists[actor.id]!.length && !dead; at++) {
          const plan = insertCard(NIGHT_5, base, card, actor.id, at);
          if (!plan) continue;
          const night = runNight(NIGHT_5, plan);
          const world = buildWorld(NIGHT_5, [], [{ actor: actor.id, at, rule: NIGHT_5.cards[card]! }]);
          const id = world.actors.find((a) => a.id === actor.id)!.lines[at]!.id;
          if (night.stats.get(id)?.fired === 0) dead = true;
        }
      }
      expect(dead, `card ${card + 1} can be placed where it never fires`).toBe(true);
    });
  });

  it('N1.6: every surviving setup puts each card at line 1 of the spec it is written for, and none freezes a ghost without that idea', () => {
    const { setups, minimum } = levelSetups(NIGHT_5);
    const bell = NIGHT_5.cards.findIndex((c) => c.cond === 'bell_near');
    const candle = NIGHT_5.cards.findIndex((c) => c.cond === 'candle_near');
    for (const setup of setups) {
      const where = Object.fromEntries(setup.cards.map((c) => [c.card, `${c.actor}:${c.at}`]));
      expect(where[bell], JSON.stringify(setup)).toBe('wisp:0');
      expect(where[candle], JSON.stringify(setup)).toBe('snuffer:0');
      expect(setup.items.map((i) => i.type)).toEqual(['bell']);
      // The wisp is never frozen by its own spec: the bell card pushes it away, and the card that stays still is only the snuffer's.
      expect(setup.cards.filter((c) => NIGHT_5.cards[c.card]!.act === 'stay').map((c) => c.actor)).toEqual(['snuffer']);
    }
    // No setup with fewer pieces than all three survives, so none of them is a shortcut.
    expect(setups.every((s) => s.pieces === minimum)).toBe(true);
    // The bell sits where the wisp hears it on its way out: within 2 steps of the wisp's tile at the first bell or of a tile it flees to.
    for (const setup of setups) {
      const run = runNight(NIGHT_5, planOfSetup(NIGHT_5, setup));
      expect(run.outcome).toBe('won');
      const heard = run.recording.frames.some((frame) => {
        const wisp = frame.actors.find((a) => a.id === 'wisp')!;
        return Math.abs(wisp.pos.x - setup.items[0]!.x) + Math.abs(wisp.pos.y - setup.items[0]!.y) <= 2;
      });
      expect(heard, JSON.stringify(setup)).toBe(true);
    }
  });

  it('N1.7: Night V needs the boundary, the side effect and the rewrite: with each idea moved or taken out the night changes', () => {
    const base = levelSetups(NIGHT_5);
    const baseSolved = solveLevel(NIGHT_5);
    // The boundary: with `has struck 10` the shade moves three times, not four, and does not reach her. The candle card is no longer needed.
    const late = withShadeAt(10);
    expect(levelSetups(late).minimum).toBeLessThan(base.minimum);
    // Bell 8 is not different from bell 9 for the shade as laid out, so the edge that matters is the one above.
    expect(levelSetups(withShadeAt(8)).minimum).toBe(base.minimum);
    // The rewrite: without it more setups survive.
    expect(solveLevel(withoutRewrite()).solutions).toBeGreaterThan(baseSolved.solutions);
    // The order: the snuffer's card under its first line, and the wisp's card under its first line, lose.
    const snuffer = levelActors(NIGHT_5).find((a) => a.kind === 'snuffer')!;
    const wisp = levelActors(NIGHT_5).find((a) => a.kind === 'wisp')!;
    const winning = base.setups[0]!;
    for (const [card, actor] of [[NIGHT_5.cards.findIndex((c) => c.cond === 'candle_near'), snuffer], [NIGHT_5.cards.findIndex((c) => c.cond === 'bell_near'), wisp]] as const) {
      let plan = placeItem(NIGHT_5, freshPlan(NIGHT_5), 'bell', winning.items[0]!.x, winning.items[0]!.y)!;
      for (const other of winning.cards) if (other.card !== card) plan = insertCard(NIGHT_5, plan, other.card, other.actor, other.at)!;
      plan = insertCard(NIGHT_5, plan, card, actor.id, 1)!;
      expect(runNight(NIGHT_5, plan).outcome, `card ${card + 1} at line 2`).toBe('lost');
    }
  });

  it('N1.9: the kit holds no Midnight Ward word, and the app\u2019s vocabulary file has the words Night V needs', () => {
    const words = /\b(?:shade|snuffer|wisp|candle|bell)s?\b/i;
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
    for (const file of walk(kit)) expect(words.exec(readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))?.[0], file).toBeUndefined();
    const registry = createRegistry();
    for (const word of [...wordsOf(NIGHT_5)].filter((w) => w !== 'always')) expect(registry.condition(word) ?? registry.action(word), word).toBeDefined();
  });
});

describe('Night V in the game', () => {
  it('N2.1: Night V has a numeral, a concept, a lesson, a diary page about the last night, and a drawing on its page', () => {
    const info = levelInfo(NIGHT_5);
    expect([info.numeral, info.concept]).toEqual(['V', 'The whole spec']);
    expect(info.lesson.length).toBeGreaterThan(40);
    const page = JOURNAL.night5!;
    expect(page.length).toBeGreaterThanOrEqual(2);
    expect(page.length).toBeLessThanOrEqual(3);
    expect(page.join(' ')).toMatch(/dawn/);
    expect(page.join(' ')).toMatch(/last night/);
    expect(PAGE_MARKS.night5).toContain('<svg');
    expect(IDEAS.at(-1)).toMatchObject({ id: 'night5', idea: 'The whole spec' });
  });

  it('N2.2: the three hints of Night V come from the solver, and following the third again and again leads to a win', () => {
    let plan = freshPlan(NIGHT_5);
    const first = hintFor(NIGHT_5, plan, 1);
    expect(first.text).toContain(`bell ${runNight(NIGHT_5, plan).bells}`);
    expect(hintFor(NIGHT_5, plan, 2).text.length).toBeGreaterThan(20);
    const { setups } = levelSetups(NIGHT_5);
    for (let i = 0; i < 6 && runNight(NIGHT_5, plan).outcome === 'lost'; i++) {
      const hint = hintFor(NIGHT_5, plan, 3);
      const target = hint.target;
      expect(target, hint.text).not.toBeNull();
      if (target?.kind === 'tile') plan = placeItem(NIGHT_5, plan, target.item, target.x, target.y) ?? plan;
      if (target?.kind === 'card') plan = insertCard(NIGHT_5, plan, target.index, target.actor, target.at) ?? plan;
      // Each hint points at a piece of some surviving setup.
      expect(setups.some((s) => (target?.kind === 'card' ? s.cards.some((c) => c.card === target.index && c.actor === target.actor && c.at === target.at) : true))).toBe(true);
    }
    expect(runNight(NIGHT_5, plan).outcome).toBe('won');
    // No hint text is written for the level.
    expect(readFileSync(join(here, '../src/hint.ts'), 'utf8')).not.toMatch(/night5|Night V/);
  });

  it('N2.3: a win of Night V earns the three seals against the solver\u2019s fewest pieces', () => {
    const { setups, minimum } = levelSetups(NIGHT_5);
    const names = makeNames(levelActors(NIGHT_5));
    const report = sealsOf(runNight(NIGHT_5, planOfSetup(NIGHT_5, setups[0]!)), minimum, names);
    expect([report.survive.earned, report.lean.earned, report.clean.earned]).toEqual([true, true, true]);
    // Every surviving setup of Night V has the fewest pieces, so any win earns all three seals.
    for (const setup of setups) expect(setup.pieces).toBe(minimum);
  });
});

describe('Night V on the screens', () => {
  let host: HTMLElement;
  let screen: Screen | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = null;
    vi.useRealTimers();
  });

  it('N2.3: the page of Night V on the level select says its fewest pieces from the solver and shows three seals', () => {
    const rig = testServices();
    rig.services.progress.earnSeals('night5', ['survive']);
    screen = mountLevels(host, rig.services, () => {}, { screen: 'nights' });
    const page = host.querySelector('a.folio[data-level="night5"]')!;
    expect(page.querySelector('.folio-numeral')!.textContent).toBe('V');
    expect(page.querySelector('.folio-pieces')!.getAttribute('aria-label')).toBe(`fewest pieces: ${levelSetups(NIGHT_5).minimum}`);
    expect([...page.querySelectorAll('.seal.earned')].map((s) => (s as HTMLElement).dataset.seal)).toEqual(['survive']);
    expect(page.querySelectorAll('.seal')).toHaveLength(3);
  });

  /** Plays the first surviving setup of a level on the play screen and lets the night run to its dawn. */
  const win = (level: LevelDef) => {
    const rig = testServices();
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: level.id });
    const scene = rig.scenes.at(-1)!;
    const plan = planOfSetup(level, levelSetups(level).setups.find((s) => s.items.length === level.items.length)!);
    for (const piece of plan.items) {
      host.querySelector<HTMLElement>(`[data-tool="${piece.type}"]`)!.click();
      scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
      host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    for (const [actor, list] of Object.entries(plan.lists)) {
      list.forEach((entry, at) => {
        if (entry.t !== 'card') return;
        host.querySelector<HTMLElement>(`[data-card="${entry.c}"]`)!.click();
        host.querySelector<HTMLElement>(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`)!.click();
      });
    }
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    return rig;
  };

  it('N2.3: the dawn of Night V shows the three seals earned and the fewest pieces of the solver', () => {
    const rig = win(NIGHT_5);
    expect([...host.querySelectorAll('.verdict .seal.earned')].map((s) => (s as HTMLElement).dataset.seal)).toEqual(['survive', 'lean', 'clean']);
    expect(host.querySelector('.verdict .pieces')!.getAttribute('aria-label')).toBe(`fewest pieces: ${levelSetups(NIGHT_5).minimum}`);
    expect(rig.services.progress.sealsFor('night5')).toEqual(['survive', 'lean', 'clean']);
    expect(host.querySelector('#next')!.textContent).toBe('Read the last page');
  });

  it('N2.4: the dawn of Night IV offers Night V, and the dawn of Night V offers the last page', () => {
    win(NIGHT_4);
    expect(host.querySelector('#next')!.textContent).toBe('Go to Night V');
    screen!.destroy();
    host.replaceChildren();
    win(NIGHT_5);
    expect(host.querySelector('#next')!.textContent).toBe('Read the last page');
  });

  it('N2.5: the ending needs Night V, lists six ideas with the seals of each night, and its sixth idea names the ideas the last night combines', () => {
    const rig = testServices();
    const routes: { screen: string }[] = [];
    rig.services.progress.markCleared('night4');
    screen = mountEnding(host, rig.services, (r) => routes.push(r), { screen: 'ending' });
    expect(routes).toEqual([{ screen: 'nights' }]);
    screen.destroy();
    host.replaceChildren();
    rig.services.progress.markCleared('night5');
    rig.services.progress.earnSeals('night5', ['survive', 'lean']);
    screen = mountEnding(host, rig.services, () => {}, { screen: 'ending' });
    const ideas = [...host.querySelectorAll<HTMLElement>('.idea')];
    expect(ideas).toHaveLength(6);
    const last = ideas.at(-1)!;
    expect(last.querySelector('h3')!.textContent).toBe('The whole spec');
    expect(last.querySelector('.idea-night')!.textContent).toBe('Night V');
    expect(last.querySelector('.idea-line')!.textContent).toMatch(/order.*edge.*side effect.*rewrites itself/);
    expect([...last.querySelectorAll('.seal.earned')].map((x) => (x as HTMLElement).dataset.seal)).toEqual(['survive', 'lean']);
    expect(host.querySelector('.ending-sub')!.textContent).toMatch(/^Six nights, six things/);
  });

  it('N2.6: the level select shows six pages with none locked, six columns from 1240 px, one column on a phone', () => {
    const rig = testServices();
    screen = mountLevels(host, rig.services, () => {}, { screen: 'nights' });
    const pages = [...host.querySelectorAll<HTMLAnchorElement>('a.folio')];
    expect(pages.map((p) => p.dataset.level)).toEqual(LEVELS.map((l) => l.id));
    for (const page of pages) expect(page.getAttribute('aria-disabled')).toBeNull();
    const css = readFileSync(join(here, '../src/styles.css'), 'utf8');
    expect(css).toMatch(/@media \(min-width: 1240px\) \{\s*\.folios \{ grid-template-columns: repeat\(6, minmax\(0, 1fr\)\); \}/);
    expect(css).toMatch(/\.folios li:nth-child\(6\) \.folio \{ --tilt:/);
    expect(css).toMatch(/\.folios \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  });
});
