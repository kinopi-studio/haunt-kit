import { NIGHT_2 } from '../apps/midnight-ward/src/levels';
import type { LevelDef } from '../apps/midnight-ward/src/levels';
import { levelSetups } from '../apps/midnight-ward/src/pieces';
import { emptyBoard, solveLevel } from '../apps/midnight-ward/src/solve';

const rule = (kw: string, cond: string, act: string, n?: number) => ({ kw, cond, act, ...(n === undefined ? {} : { n }) }) as any;
function mkRows(shade: [number, number], win: [number, number], bed: [number, number] = [2, 2]) {
  const rows = ['#########', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#########'].map((r) => r.split(''));
  rows[bed[1]]![bed[0]] = 'B';
  rows[win[1]]![win[0]] = 'W';
  rows[shade[1]]![shade[0]] = 's';
  return rows.map((r) => r.join(''));
}
import { runNight } from '../apps/midnight-ward/src/night';
import { planOfSetup } from '../apps/midnight-ward/src/pieces';
import { removeCard } from '../apps/midnight-ward/src/plan';
function essential(lv: LevelDef) {
  const d = levelSetups(lv);
  const res = lv.cards.map(() => 0);
  for (const s of d.setups) {
    const plan = planOfSetup(lv, s);
    lv.cards.forEach((_, c) => {
      if (!s.cards.some((x) => x.card === c)) return;
      const without = removeCard(plan, c);
      if (runNight(lv, without).outcome === 'lost') res[c]!++;
    });
  }
  return res;
}
import { buildWorld } from '../apps/midnight-ward/src/levels';
import { createRegistry, makeItem } from '../apps/midnight-ward/src/vocab';
import { run } from '../packages/haunt-kit/src/index';
export function trace(level: LevelDef, items: { type: any; x: number; y: number }[] = [], cards: any[] = []) {
  const reg = createRegistry();
  const w = buildWorld(level, items.map((i) => makeItem(i.type, i.x, i.y)), cards, reg);
  const traces = run(w, reg);
  for (const tr of traces) console.log(`t${tr.tick}`, tr.turns.map((x: any) => `${x.actor}@${x.to.x},${x.to.y} L${(x.fired ?? -1) + 1}`).join('  '));
  console.log(w.status);
}
export function main() {
  const A = rule('WHEN', 'tick_after', 'toward_bed', 6);
  const B = rule('IF', 'bell_near', 'stay');
  const lv: LevelDef = { ...NIGHT_2, id: 'n2x', rows: mkRows([4, 2], [5, 1], [1, 5]), cards: [A, B] };
  console.log(lv.rows.join('\n'));
  trace(lv);
  console.log('--- with bell (4,3), B at shade 0');
  trace(lv, [{ type: 'bell', x: 4, y: 3 }], [{ actor: 'shade', at: 0, rule: B }]);
  console.log('--- plus A at girl 0');
  trace(lv, [{ type: 'bell', x: 4, y: 3 }], [{ actor: 'girl', at: 0, rule: A }, { actor: 'shade', at: 0, rule: B }]);
  const d = levelSetups(lv);
  console.log(solveLevel(lv), d.minimum);
  for (const s of d.setups.filter((x) => !x.cards.some((c) => c.card === 1 && c.actor === 'girl')).slice(0, 40)) console.log(JSON.stringify(s.items.map((i) => `${i.type}@${i.x},${i.y}`)), JSON.stringify(s.cards.map((c) => `c${c.card}:${c.actor}@${c.at}`)));
}
