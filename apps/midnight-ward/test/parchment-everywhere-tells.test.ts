import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { paperThemeCss } from 'haunt-kit';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const walk = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []));

/** The only place where monospace labels and scanlines belong: the inside of Scare Cue's CCTV monitor (parchment-everywhere PE6.2). */
const MONITOR_RULE = /\.sc-monitor|\.sc-status|\.sc-screen/;
const MONITOR_SOURCE = /^apps\/scare-cue\/src\/monitor\//;

const rulesOf = (css: string): { selector: string; body: string }[] => [...strip(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));

/** What a stylesheet does that looks generated, as a list of `tell: selector`. Rules of the monitor are left alone. */
export function cssTells(css: string): string[] {
  const out: string[] = [];
  for (const { selector, body } of rulesOf(css)) {
    if (MONITOR_RULE.test(selector)) continue;
    const at = (tell: string): number => out.push(`${tell}: ${selector}`);
    if (/repeating-(?:linear|radial)-gradient/.test(body)) at('notebook ruling');
    // A torn edge is a polygon of many teeth; a pen nib or a caret drawn with a clip is a few points.
    const polygon = /clip-path:\s*polygon\(([^)]*)\)/.exec(body);
    if (polygon && polygon[1]!.split(',').length >= 6) at('zig-zag edge');
    if (/seal|stamp|wax/i.test(selector) && (/radial-gradient/.test(body) || /inset\s+[^;]*rgba\(\s*255/.test(body))) at('glossy seal');
    if (/linear-gradient\(/.test(body) && /border-radius:\s*(?!0\b)/.test(body) && /box-shadow:\s*(?!none)/.test(body)) at('gradient pill');
    if (/(?:^|[\s,>+~(])select(?![\w-])/.test(selector)) at('native select box');
    if (/text-transform:\s*uppercase/.test(body)) at('uppercase label');
    const spacing = /letter-spacing:\s*([^;]+)/.exec(body)?.[1]?.trim();
    if (spacing && !/^(?:0|0px|normal)$/.test(spacing) && /font-mono|monospace|"IBM Plex Mono"/.test(body)) at('letter-spaced mono label');
    if (/(?:border|outline)(?:-style)?:[^;]*\b(?:dashed|dotted)\b/.test(body)) at('dashed drop box');
  }
  return out;
}

/** The same for a source file: a native select created or written as markup, an uppercase style, a dashed border written inline. */
export function sourceTells(text: string): string[] {
  const code = text.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  if (/createElement\(\s*['"]select['"]|\bel\(\s*\w+,\s*['"]select['"]|<select\b/.test(code)) out.push('native select box');
  if (/textTransform\s*=\s*['"]uppercase|text-transform:\s*uppercase/.test(code)) out.push('uppercase label');
  if (/border[^;\n]*\b(?:dashed|dotted)\b/.test(code)) out.push('dashed drop box');
  if (/repeating-linear-gradient/.test(code)) out.push('notebook ruling');
  return out;
}

const STYLESHEETS = ['apps/midnight-ward/src/styles.css', 'apps/scare-cue/src/styles.css', 'apps/spec-lint/src/styles.css'];
const SOURCES = ['apps/midnight-ward/src', 'apps/scare-cue/src', 'apps/spec-lint/src', 'packages/haunt-kit/src/ui/paper'].flatMap(walk).filter((f) => !MONITOR_SOURCE.test(f));

describe('parchment-everywhere: the tells cannot come back in any of the three apps', () => {
  it('PE6.1: no stylesheet of Midnight Ward, Scare Cue or Spec Lint, and not the kit\'s paper theme, has notebook ruling, a zig-zag edge, a glossy seal, a gradient pill, a native select box, an uppercase mono label or a dashed drop box', () => {
    for (const file of STYLESHEETS) expect(cssTells(read(file)), file).toEqual([]);
    expect(cssTells(paperThemeCss()), 'the kit\'s paper theme').toEqual([]);
  });

  it('PE6.1: no source of the three apps or of the paper layer creates a native select or writes a tell inline', () => {
    expect(SOURCES.length).toBeGreaterThan(60);
    for (const file of SOURCES) expect(sourceTells(read(file)), file).toEqual([]);
  });

  it('PE6.2: the monitor is the only exemption: its rules and its sources keep their mono labels and scanlines, and nothing else of Scare Cue has them', () => {
    const sc = read('apps/scare-cue/src/styles.css');
    expect(rulesOf(sc).some((r) => MONITOR_RULE.test(r.selector) && /font-family: var\(--font-mono\)/.test(r.body))).toBe(true);
    const monitor = walk('apps/scare-cue/src/monitor').map(read).join('\n');
    expect(monitor).toMatch(/SCARE AT ARM|CAM 02|toUpperCase/);
    for (const file of walk('apps/scare-cue/src').filter((f) => !MONITOR_SOURCE.test(f))) expect(read(file), file).not.toMatch(/scanline/i);
    // Outside the monitor's rules there is no mono label at all.
    for (const r of rulesOf(sc)) if (!MONITOR_RULE.test(r.selector) && /font-mono/.test(r.body)) expect(r.selector, r.selector).toMatch(/\.sc-id|\.sc-report pre|\.num|:root/);
  });

  it('PE6.3: the test bites: a fixture of each tell fails it, and the monitor\'s own rules do not', () => {
    const fixtures: [string, string][] = [
      ['notebook ruling', '.paper { background: repeating-linear-gradient(#fff 0 22px, #9fb4c8 22px 23px); }'],
      ['zig-zag edge', '.slip { clip-path: polygon(0 0, 5% 3%, 10% 0, 100% 0, 100% 100%, 0 100%); }'],
      ['glossy seal', '.wax-seal { background: radial-gradient(circle at 30% 30%, #f6c, #a30); }'],
      ['gradient pill', '.btn { background: linear-gradient(#fc6, #c80); border-radius: 12px; box-shadow: 0 2px 0 #630; }'],
      ['native select box', 'select.pick { color: red; }'],
      ['uppercase label', '.eyebrow { text-transform: uppercase; }'],
      ['letter-spaced mono label', '.eyebrow { font-family: var(--font-mono); letter-spacing: .14em; }'],
      ['dashed drop box', '.slot { border: 1px dashed #a0703a; }'],
    ];
    for (const [tell, css] of fixtures) expect(cssTells(css).map((t) => t.split(':')[0]), tell).toContain(tell);
    expect(cssTells('.sc-monitor .label { text-transform: uppercase; font-family: var(--font-mono); letter-spacing: .1em; border: 1px dashed red; }')).toEqual([]);
    expect(sourceTells("const s = doc.createElement('select');")).toContain('native select box');
    expect(sourceTells("el(doc, 'select', 'sc-select')")).toContain('native select box');
    expect(sourceTells('host.innerHTML = `<select><option>a</option></select>`;')).toContain('native select box');
    expect(sourceTells("label.style.textTransform = 'uppercase';")).toContain('uppercase label');
    expect(sourceTells("box.style.border = '1px dashed red';")).toContain('dashed drop box');
    expect(sourceTells("const ok = el(doc, 'span', 'x', 'select a card');")).toEqual([]);
  });
});
