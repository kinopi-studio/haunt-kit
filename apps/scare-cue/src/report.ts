import { printRule } from 'haunt-kit';
import type { Outcome, PropertyState } from './check';
import { PROPS, registry } from './level';
import { HORIZON } from './vocab';

const fmt = (n: number): string => n.toLocaleString('en-US');

function stateText(p: PropertyState): string {
  if (p.state === 'violated') return `violated at bell ${p.bell}`;
  return p.state === 'holds' ? 'holds' : 'no failure found';
}

/**
 * The plain-text safety report of a check. Built from the outcome only: the numbers are the kit's result,
 * the sentences are the ones the kit prints from the loaded specs. No markup, and the same text for the same outcome.
 */
export function reportText(outcome: Outcome): string {
  const { result } = outcome;
  const lines: string[] = ['SCARE CUE SAFETY REPORT', `Garage haunt, ${HORIZON} bells per visit`, ''];

  if (result.verdict === 'safe') {
    lines.push('Result: SAFE');
    lines.push(`Paths checked: ${fmt(result.paths)} (every move or stand-still of the visitor at every bell)`);
    lines.push(`Scare coverage: ${outcome.coveragePct}% of paths get at least one jump-scare`);
  } else {
    lines.push('Result: UNSAFE');
    lines.push(`States searched: ${fmt(result.states)} (the search stops a walk where it breaks a rule)`);
    lines.push(`Shortest failing walk: ${result.shortest.property} at bell ${result.shortest.tick}`);
  }

  lines.push('', 'Safety rules');
  const width = Math.max(...outcome.properties.map((p) => stateText(p).length));
  for (const p of outcome.properties) lines.push(`  ${p.id}  ${stateText(p).padEnd(width)}  ${p.text}`);

  lines.push('', 'Rules as checked');
  for (const prop of PROPS) {
    lines.push(`  ${prop.title} (${prop.file})`);
    const actor = outcome.world.actors.find((a) => a.id === prop.id);
    actor?.lines.forEach((line, i) => {
      const mark = line.origin === 'card' ? '   (added)' : '';
      lines.push(`    ${i + 1}  ${printRule(actor.kind, line.rule, registry)}${mark}`);
    });
  }
  return lines.join('\n');
}
