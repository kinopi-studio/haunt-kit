// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeNames } from '../src/content';
import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, PROLOGUE, buildWorld } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { runNight } from '../src/night';
import { levelSetups, minimumPieces, planOfSetup } from '../src/pieces';
import { freshPlan, insertCard, levelActors, placeItem } from '../src/plan';
import type { Plan } from '../src/plan';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { SEAL_IDS, SEAL_LABEL, earnedSeals, sealsOf } from '../src/seals';
import { Progress, safeStorage } from '../src/storage';
import type { Screen } from '../src/app';
import { MemoryStorage, testServices } from './fixtures/services';
import type { StubScene } from './fixtures/services';

const must = <T>(v: T | null): T => {
  if (v === null) throw new Error('expected a value');
  return v;
};
const namesOf = (level: LevelDef) => makeNames(levelActors(level));
const reportOf = (level: LevelDef, plan: Plan) => sealsOf(runNight(level, plan), minimumPieces(level), namesOf(level));

/** The plan the coach leads Night II to: the bell by the shade, a card in each spec. Three pieces, and 3 is the fewest. */
function night2Coached(): Plan {
  let plan = must(placeItem(NIGHT_2, freshPlan(NIGHT_2), 'bell', 4, 3));
  plan = must(insertCard(NIGHT_2, plan, 1, 'shade', 0));
  return must(insertCard(NIGHT_2, plan, 0, 'girl', 0));
}
/** The plan the coach leads Night III to: the candle beside the wisp and the card above the snuffer's first line. Two pieces, the fewest. */
function night3Coached(): Plan {
  const plan = must(placeItem(NIGHT_3, freshPlan(NIGHT_3), 'candle', 7, 2));
  return must(insertCard(NIGHT_3, plan, 0, 'snuffer', 0));
}
/** A winning plan with more pieces than the fewest in which every card fires, found among the solver's setups. */
function wastefulPlan(level: LevelDef): Plan {
  const minimum = minimumPieces(level);
  for (const setup of levelSetups(level).setups) {
    if (setup.pieces <= minimum) continue;
    const plan = planOfSetup(level, setup);
    if (sealsOf(runNight(level, plan), minimum, namesOf(level)).clean.earned) return plan;
  }
  throw new Error('no such setup');
}
/** A winning plan in which some card never fires, found among the solver's setups. */
function deadCardPlan(level: LevelDef): Plan {
  for (const setup of levelSetups(level).setups) {
    const plan = planOfSetup(level, setup);
    const run = runNight(level, plan);
    if (sealsOf(run, minimumPieces(level), namesOf(level)).clean.earned === false) return plan;
  }
  throw new Error('no such setup');
}

describe('the three seals', () => {
  it('G5.2: Survive is earned when the night is won and not when it is lost', () => {
    const win = reportOf(PROLOGUE, must(placeItem(PROLOGUE, freshPlan(PROLOGUE), 'salt', 4, 3)));
    expect(win.survive).toEqual({ earned: true, why: '' });
    const loss = reportOf(PROLOGUE, freshPlan(PROLOGUE));
    expect(loss.survive.earned).toBe(false);
    expect(loss.survive.why).toMatch(/^She was caught at bell \d+\.$/);
    expect(earnedSeals(loss)).toEqual([]);
  });

  it('G5.3: Lean is earned with as many pieces as the minimum from the solver, and the reason names both numbers when it is not', () => {
    expect(minimumPieces(NIGHT_3)).toBe(2);
    const lean = reportOf(NIGHT_3, wastefulPlan(NIGHT_3));
    const run = runNight(NIGHT_3, wastefulPlan(NIGHT_3));
    expect(run.outcome).toBe('won');
    expect(lean.lean.earned).toBe(false);
    expect(lean.lean.why).toBe(`You used 3 pieces; ${minimumPieces(NIGHT_3)} is possible.`);
    // The setup with the fewest pieces earns it.
    const smallest = levelSetups(NIGHT_3).setups.find((s) => s.pieces === minimumPieces(NIGHT_3))!;
    expect(reportOf(NIGHT_3, planOfSetup(NIGHT_3, smallest)).lean.earned).toBe(true);
    expect(reportOf(NIGHT_3, night3Coached()).lean.earned).toBe(true);
    // One piece in the singular.
    expect(reportOf(PROLOGUE, must(placeItem(PROLOGUE, freshPlan(PROLOGUE), 'salt', 4, 3))).lean.earned).toBe(true);
  });

  it('G5.3: the Lean reason on the dawn is computed from the solver at run time: another minimum gives another sentence', () => {
    const run = runNight(NIGHT_2, night2Coached());
    expect(sealsOf(run, 1, namesOf(NIGHT_2)).lean.why).toBe('You used 3 pieces; 1 is possible.');
    expect(sealsOf(run, 3, namesOf(NIGHT_2)).lean.earned).toBe(true);
  });

  it('G5.4: Clean spec is earned when every inserted line fired, and a night with no inserted line earns it', () => {
    expect(reportOf(NIGHT_2, night2Coached()).clean.earned).toBe(true);
    expect(reportOf(PROLOGUE, must(placeItem(PROLOGUE, freshPlan(PROLOGUE), 'salt', 4, 3))).clean).toEqual({ earned: true, why: '' });
  });

  it('G5.4 / G5.6: a won night with a card that never fired does not earn Clean spec, and the reason names the line and the actor from the run', () => {
    const plan = deadCardPlan(NIGHT_3);
    const run = runNight(NIGHT_3, plan);
    expect(run.outcome).toBe('won');
    const report = sealsOf(run, minimumPieces(NIGHT_3), namesOf(NIGHT_3));
    expect(report.survive.earned).toBe(true);
    expect(report.clean.earned).toBe(false);
    const dead = [...run.stats.values()].find((s) => s.origin === 'card' && s.fired === 0)!;
    const actor = run.recording.frames.at(-1)!.actors.find((a) => a.id === dead.actor)!;
    const line = actor.lines.findIndex((l) => l.id === dead.id) + 1;
    expect(report.clean.why).toBe(`Your card at line ${line} of ${namesOf(NIGHT_3).title(dead.actor)} never fired.`);
  });

  it('G5.6: every seal not earned has one line that says why, and every earned one has none', () => {
    for (const plan of [night3Coached(), freshPlan(NIGHT_3), wastefulPlan(NIGHT_3), deadCardPlan(NIGHT_3)]) {
      const report = reportOf(NIGHT_3, plan);
      for (const id of SEAL_IDS) {
        expect(report[id].earned === (report[id].why === ''), `${id}: ${report[id].why}`).toBe(true);
        expect(report[id].why).not.toContain('\n');
      }
    }
  });

  it('G5.3: on every level a setup the solver lists earns Lean exactly when it has the fewest pieces', () => {
    for (const level of LEVELS) {
      const { setups, minimum } = levelSetups(level);
      for (const setup of setups.filter((_, i) => i % 11 === 0)) {
        expect(reportOf(level, planOfSetup(level, setup)).lean.earned, `${level.id} ${setup.pieces}`).toBe(setup.pieces === minimum);
      }
    }
  });
});

describe('seals are kept', () => {
  it('G5.1: seals are stored per night, survive a new Progress, and a seal earned stays earned', () => {
    const storage = new MemoryStorage();
    const progress = new Progress(storage);
    expect(progress.sealsFor('night1')).toEqual([]);
    progress.earnSeals('night1', ['survive']);
    progress.earnSeals('night1', ['clean']);
    progress.earnSeals('night1', []);
    expect(progress.sealsFor('night1')).toEqual(['survive', 'clean']);
    expect(new Progress(storage).sealsFor('night1')).toEqual(['survive', 'clean']);
    expect(progress.sealsFor('night2')).toEqual([]);
    progress.earnSeals('night1', ['lean']);
    expect(new Progress(storage).sealsFor('night1')).toEqual(['survive', 'lean', 'clean']);
  });

  it('G5.1: a broken value, an unknown seal or a failing storage does not break the game', () => {
    const storage = new MemoryStorage();
    storage.setItem('mw.seals', '{not json');
    expect(new Progress(storage).sealsFor('night1')).toEqual([]);
    storage.setItem('mw.seals', JSON.stringify({ night1: ['survive', 'gold', 7], night2: 'x', night3: null }));
    const progress = new Progress(storage);
    expect(progress.sealsFor('night1')).toEqual(['survive']);
    expect(progress.sealsFor('night2')).toEqual([]);
    const throwing = new Progress(safeStorage(() => ({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } })));
    expect(() => throwing.earnSeals('night1', ['survive'])).not.toThrow();
    expect(throwing.sealsFor('night1')).toEqual(['survive']);
  });

  it('G5.1: the hinted mark and the journal mark are kept like the other lists', () => {
    const storage = new MemoryStorage();
    const progress = new Progress(storage);
    expect([progress.hinted('night2'), progress.journalSeen('night2')]).toEqual([false, false]);
    progress.markHinted('night2');
    progress.markJournalSeen('night2');
    const again = new Progress(storage);
    expect([again.hinted('night2'), again.journalSeen('night2'), again.hinted('night1')]).toEqual([true, true, false]);
  });
});

describe('the seals on the screens', () => {
  let root: HTMLElement;
  let screen: Screen | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = null;
    vi.useRealTimers();
  });

  /** Opens a night, puts a plan on it by tapping, rings midnight and runs the replay to its end. */
  function play(rigOptions: { storage?: MemoryStorage }, id: string, plan: Plan): { scene: StubScene; rig: ReturnType<typeof testServices> } {
    const rig = testServices(rigOptions);
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
    const scene = rig.scenes.at(-1)!;
    const level = LEVELS.find((l) => l.id === id)!;
    for (const piece of plan.items) {
      root.querySelector<HTMLElement>(`[data-tool="${piece.type}"]`)!.click();
      scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
      root.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    for (const [actor, list] of Object.entries(plan.lists)) {
      list.forEach((entry, at) => {
        if (entry.t !== 'card') return;
        root.querySelector<HTMLElement>(`[data-card="${entry.c}"]`)!.click();
        root.querySelector<HTMLElement>(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`)!.click();
      });
    }
    void level;
    root.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    return { scene, rig };
  }

  it('G5.5 / G5.6: the dawn shows the three seals as wax with their names, says which were earned, gives a line for each that was not, and shows the fewest pieces', () => {
    play({}, 'night3', wastefulPlan(NIGHT_3));
    const verdict = root.querySelector('.verdict')!;
    expect(verdict.classList.contains('won')).toBe(true);
    const seals = [...verdict.querySelectorAll<HTMLElement>('.seal')];
    expect(seals.map((s) => s.dataset.seal)).toEqual(['survive', 'lean', 'clean']);
    expect(seals.map((s) => s.classList.contains('earned'))).toEqual([true, false, true]);
    expect(seals.map((s) => s.querySelector('.sr-only')!.textContent)).toEqual(['Survive seal, earned', 'Lean seal, not earned', 'Clean spec seal, earned']);
    expect(verdict.querySelector('.seal-summary')!.textContent).toBe('Tonight you earned the Survive and Clean spec seals.');
    const missed = [...verdict.querySelectorAll('.seal-missed')].map((p) => p.textContent);
    expect(missed).toEqual([`Lean seal missed. You used 3 pieces; ${minimumPieces(NIGHT_3)} is possible.`]);
    const pieces = verdict.querySelector('.pieces')!;
    expect(pieces.getAttribute('aria-label')).toBe(`fewest pieces: ${minimumPieces(NIGHT_3)}`);
    expect(pieces.querySelectorAll('.piece')).toHaveLength(minimumPieces(NIGHT_3));
    expect(root.querySelector('#live')!.textContent).toContain('Tonight you earned the Survive and Clean spec seals.');
  });

  it('G5.1 / G5.7: winning stores the seals, a later worse win does not take one away, and a loss gives none', () => {
    const storage = new MemoryStorage();
    const small = levelSetups(NIGHT_3).setups.find((s) => s.pieces === minimumPieces(NIGHT_3))!;
    play({ storage }, 'night3', planOfSetup(NIGHT_3, small));
    expect(new Progress(storage).sealsFor('night3')).toEqual(['survive', 'lean', 'clean']);
    screen!.destroy();
    root.replaceChildren();
    play({ storage }, 'night3', wastefulPlan(NIGHT_3));
    // The second win really is the worse one: on its own it has no Lean seal.
    expect([...root.querySelectorAll('.verdict .seal')].map((e) => e.classList.contains('earned'))).toEqual([true, false, true]);
    expect(new Progress(storage).sealsFor('night3')).toEqual(['survive', 'lean', 'clean']);
    screen!.destroy();
    root.replaceChildren();
    play({ storage }, 'night3', freshPlan(NIGHT_3));
    expect(root.querySelector('.verdict.lost')).not.toBeNull();
    expect(root.querySelector('.verdict .seal')).toBeNull();
    expect(new Progress(storage).sealsFor('night3')).toEqual(['survive', 'lean', 'clean']);
    // A night that was never won has none.
    expect(new Progress(storage).sealsFor('night1')).toEqual([]);
  });

  it('G5.5 / G5.7: the level select shows the three seals of every night, earned or not, with names, "fewest pieces: N" from the solver, and no night is locked', () => {
    const rig = testServices();
    rig.services.progress.earnSeals('night1', ['survive', 'clean']);
    screen = mountLevels(root, rig.services, () => {}, { screen: 'nights' });
    const folios = [...root.querySelectorAll<HTMLElement>('a.folio')];
    expect(folios).toHaveLength(LEVELS.length);
    folios.forEach((folio, i) => {
      const level = LEVELS[i]!;
      expect([...folio.querySelectorAll('.seal .sr-only')].map((n) => n.textContent?.replace(/ seal, .*/, ''))).toEqual(SEAL_IDS.map((id) => SEAL_LABEL[id]));
      const pieces = folio.querySelector('.folio-pieces')!;
      expect(pieces.getAttribute('aria-label')).toBe(`fewest pieces: ${minimumPieces(level)}`);
      expect(pieces.getAttribute('data-tip')).toBe(`as few as ${minimumPieces(level)} ${minimumPieces(level) === 1 ? 'piece' : 'pieces'}`);
      expect(pieces.querySelectorAll('.piece')).toHaveLength(minimumPieces(level));
      expect(folio.getAttribute('aria-disabled')).toBeNull();
    });
    const night1 = folios[1]!;
    expect([...night1.querySelectorAll('.seal')].map((s) => s.classList.contains('earned'))).toEqual([true, false, true]);
    expect([...folios[0]!.querySelectorAll('.seal.earned')]).toHaveLength(0);
    expect(buildWorld(NIGHT_1).status).toBe('running');
  });

  it('G5.7: no night is locked: on a fresh game every night opens, and a night that was won can be played again from planning', () => {
    for (const level of LEVELS) {
      const rig = testServices();
      screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: level.id });
      expect(root.querySelector<HTMLButtonElement>('#ring')!.disabled, level.id).toBe(false);
      screen.destroy();
      root.replaceChildren();
    }
    const small = levelSetups(NIGHT_2).setups.find((s) => s.pieces === minimumPieces(NIGHT_2))!;
    const { rig } = play({}, 'night2', planOfSetup(NIGHT_2, small));
    expect(root.querySelector('.verdict.won')).not.toBeNull();
    root.querySelector<HTMLElement>('#back-to-plan')!.click();
    expect(root.querySelector<HTMLButtonElement>('#ring')!.disabled).toBe(false);
    root.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    expect(root.querySelector('.verdict.won')).not.toBeNull();
    expect(rig.services.progress.sealsFor('night2')).toEqual(['survive', 'lean', 'clean']);
  });

  it('G6.6: a night that was hinted says so on the level select', () => {
    const rig = testServices();
    rig.services.progress.markHinted('night3');
    screen = mountLevels(root, rig.services, () => {}, { screen: 'nights' });
    const hinted = [...root.querySelectorAll<HTMLElement>('a.folio')].filter((f) => f.querySelector('.folio-hinted'));
    expect(hinted.map((f) => f.dataset.level)).toEqual(['night3']);
    expect(hinted[0]!.querySelector('.folio-hinted')!.getAttribute('aria-label')).toBe('hinted');
    expect(hinted[0]!.querySelector('.folio-hinted svg')).not.toBeNull();
  });
});
