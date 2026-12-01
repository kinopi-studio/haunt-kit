// The paper theme of the kit (parchment-everywhere PE1.4): the vellum, the ink, the desk, the ink actions, the wax stamp, the ink words, the ledger and the spec
// book on paper, as one stylesheet that an app installs once and switches on with the class `hk-paper` on its root. Midnight Ward keeps its own stylesheet (its tests pin
// its rules); this one is the same language for Scare Cue and Spec Lint, and a test compares the desk and the drawn marks of the two so that they cannot drift.
// Every selector below starts with `.hk-paper` or is a variable on `:root`, so an app that does not set the class is not changed.
import { DESK_PLANKS } from './desk';
import { installParchment } from './install';
import { PARCHMENT_VARIANTS } from './parchment';
import { UI_GLYPH, glyphMask } from './glyphs';
import { paperMarks } from './quill';

export const PAPER_THEME_STYLE_ID = 'hk-paper-theme';

const variants = Array.from({ length: PARCHMENT_VARIANTS }, (_, n) => `.hk-paper .hk-sheet[data-tex="${n}"] { --tex: var(--parch-wide-${n}); }\n.hk-paper .hk-leaf[data-tex="${n}"] { --tex: var(--parch-page-${n}); }`).join('\n');

let cached = '';

/** The stylesheet. Built once: the drawn marks are made from their seeds when it is first asked for. */
export function paperThemeCss(): string {
  if (cached) return cached;
  const glyphs = (['tick', 'close', 'half'] as const).map((name) => `--glyph-${name}: ${glyphMask(UI_GLYPH[name])};`);
  const marks = `/* marks:begin */\n${paperMarks().map((m) => `  ${m}`).join('\n')}\n  /* marks:end */\n  ${glyphs.join('\n  ')}`;
  cached = String.raw`:root {
  --ink: #0d0b0a;
  --ink-2: #171310;
  --ink-3: #231c17;
  --parchment: #e8d9b5;
  --parchment-dim: #b7a782;
  --parchment-ink: #2a1d12;
  --amber: #f2a541;
  --teal: #7fd1c7;
  --blood: #8c1c13;
  --gold: #e8b85a;
  --line: #3a3027;
  /* The desk: dark oak, four wide planks with soft grain, knots, colour from plank to plank and joints that stagger. A drawing in a data URI, not a file. */
  --desk-planks: ${DESK_PLANKS};
  --desk-wood: #15100c;
  --lamp: rgba(242, 165, 65, .15);
  /* Paper. The text on it is ink; the paper is never darker than --paper-lo, which a test works out from the drawings below. */
  --paper: #e8d9b5;
  --paper-hi: #f1e6c8;
  /* Iron-gall ink (parchment PM3.1): a brown-black, a little stronger for headings. */
  --ink-paper: #2a1d12;
  --ink-head: #1d130a;
  --ink-label: #38281a;
  /* Parchment (parchment P1): the pictures of the paper are painted once at load from seeded noise (render/parchment.ts, screens/parchment.ts) and set
     here as --parch-wide-N and --parch-page-N. Until they are, each is this static fallback: a warm tone with two soft mottles. */
  --parch-fallback: radial-gradient(ellipse 80% 70% at 18% 8%, rgba(250, 240, 210, .55), transparent 65%), radial-gradient(ellipse 70% 80% at 92% 100%, rgba(150, 110, 55, .22), transparent 70%), linear-gradient(#e6d5ab, #e6d5ab);
  --parch-wide-0: var(--parch-fallback); --parch-wide-1: var(--parch-fallback); --parch-wide-2: var(--parch-fallback); --parch-wide-3: var(--parch-fallback); --parch-wide-4: var(--parch-fallback); --parch-wide-5: var(--parch-fallback);
  --parch-page-0: var(--parch-fallback); --parch-page-1: var(--parch-fallback); --parch-page-2: var(--parch-fallback); --parch-page-3: var(--parch-fallback); --parch-page-4: var(--parch-fallback); --parch-page-5: var(--parch-fallback);
  /* The drawn marks (object-ui): the ink line under an ink button, the ink circles, the caret line of an open slot. The same script writes them. */
  ${marks}
  --wash-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 20' preserveAspectRatio='none'%3E%3Cpath d='M0 2.4C18 .6 38 3.2 58 1.1S88 2.6 100 .7L99.2 9.6 100 18.7C76 19.8 52 17.6 30 19.3S7 17.8 0 19.2L.9 10z'/%3E%3C/svg%3E");
  /* The text colours of the marks of a line on paper, and their backgrounds. Checked for contrast by a test. */
  --mk-false: #2a1d12;
  --mk-skipped: #31231a;
  --mk-shadowed: #232b0d;
  --mk-shadowed-bg: rgba(111, 127, 69, .26);
  --wax-thumb: #7a4a14;
  --mk-fault-bg: rgba(200, 130, 40, .24);
  --mk-lit: #2a1d12;
  --mk-lit-bg: rgba(238, 170, 66, .58);
  --mk-lit-glow: rgba(255, 205, 110, .55);
  --mk-gold: #3d2900;
  --mk-gold-bg: rgba(232, 184, 90, .38);
  --mk-ash: #21170e;
  --mk-ash-bg: rgba(60, 50, 40, .12);
  --mk-struck: #7a160e;
  --mk-struck-bg: rgba(238, 226, 192, .8);
  --font-rule: "IM Fell English", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  --font-mono: "IBM Plex Mono", ui-monospace, "SF Mono", Menlo, monospace;
  /* Small caps for the few labels that name a place or a page (a title, a place). Not uppercase letters spread apart. */
  --font-label: "IM Fell English SC", var(--font-rule);
  /* Ink on the dark desk: the heading ink, the quiet ink (captions, states) and the ink of a note in a second voice. */
  --ink-bright: #f3e6c4;
  --ink-quiet: #c9b88f;
  --ink-teal: #9fe0d6;
  --ink-teal-paper: #093631;
  /* The red ink of a loss written on paper: darker than the struck line (--mk-struck) so that the headline has 4.5 to 1 on the darkest paper. */
  --ink-blood-paper: #580d07;
  /* The spacing scale: inside a group, between neighbours, between groups, between regions. */
  --s1: 4px; --s2: 8px; --s3: 16px; --s4: 32px;
  /* The only rounded shapes (object-ui O3.3): irregular ellipses, like the wax of a seal. Nothing has one radius. */
  --blob-a: 40% 60% 55% 45% / 58% 42% 56% 44%; --blob-b: 58% 42% 44% 56% / 44% 56% 60% 40%; --blob-c: 46% 54% 38% 62% / 55% 45% 58% 42%; --blob-d: 60% 40% 52% 48% / 42% 58% 46% 54%;
  color-scheme: dark;
}

/* The caption: the small serif tooltip on paper that names an icon on hover and on keyboard focus. It is drawn from the data-tip attribute
   (so it is not part of the accessible name) and never moves the layout. data-tip-pos puts it under the control (down) or lines it up with
   the left (start) or the right (end) edge of the control, so that it stays inside the window. The toggles' own caption span looks the same. */
[data-tip] { position: relative; }
[data-tip]::after {
  position: absolute; z-index: 30; white-space: nowrap; pointer-events: none; padding: 1px 8px 3px; border-radius: 0; text-align: left; text-indent: 0; text-transform: none;
  font-family: var(--font-rule); font-style: italic; font-weight: 400; font-size: 15px; line-height: 1.3; letter-spacing: 0;
  color: var(--ink-paper); background: var(--parch-wide-4) 0 0 / 100% 100% no-repeat; filter: drop-shadow(0 2px 2px rgba(0, 0, 0, .45)); box-shadow: none;
  opacity: 0; transform: translateY(2px); transition: opacity .18s, transform .18s;
}
[data-tip]::after { content: attr(data-tip); bottom: calc(100% + 4px); left: 50%; translate: -50% 0; }
[data-tip][data-tip-pos~="down"]::after { bottom: auto; top: calc(100% + 4px); transform: translateY(-2px); }
[data-tip][data-tip-pos~="start"]::after { left: 0; translate: 0 0; }
[data-tip][data-tip-pos~="end"]::after { left: auto; right: 0; translate: 0 0; }
/* A caption shows on keyboard focus, and on hover only where there is a pointer that hovers: after a tap on a touch screen the control keeps
   :hover (and a script's focus), and its caption would stay on the page. A tool in hand needs no caption, however it got there. */
[data-tip]:focus-visible::after,  { opacity: 1; transform: none; }
@media (hover: hover) { [data-tip]:hover::after { opacity: 1; transform: none; } }
/* data-tip-fit is set by screens/tips.ts when the caption would leave the window where data-tip-pos puts it: it wins over data-tip-pos. */
[data-tip][data-tip-fit~="up"]::after { top: auto; bottom: calc(100% + 4px); }
[data-tip][data-tip-fit~="down"]::after { bottom: auto; top: calc(100% + 4px); }
[data-tip][data-tip-fit~="center"]::after { left: 50%; right: auto; translate: -50% 0; }
[data-tip][data-tip-fit~="start"]::after { left: 0; right: auto; translate: 0 0; }
[data-tip][data-tip-fit~="end"]::after { left: auto; right: 0; translate: 0 0; }

/* The kit's labels (page badge, slots, notes, the replay bar) are set in the serif here. Scare Cue does not set these variables. */
.hk-paper { --hk-label-font: var(--font-rule); --hk-label-case: none; --hk-label-track: 0; --hk-label-size: 16px; --hk-label-style: italic; --hk-note-font: var(--font-rule); --hk-ui-font: var(--font-rule); --hk-slot-border: 0; --hk-slot-bg: none; --hk-slot-bg-hot: none; }
.hk-paper .hk-head { gap: var(--s2); }
.hk-paper .hk-slot { position: relative; font-size: 15px; color: #47290a; display: flex; align-items: center; justify-content: flex-start; gap: var(--s2); padding: 0 4px; text-align: left; }
/* An open line is a proofreader's mark (object-ui O4.1): a caret in the margin and a short ink line where the card would go. No box, no fill, no dash.
   Its name is Insert at line N; the italic words "insert here" show on hover and focus only, and the caption of the picture gives way to them. */
.hk-paper .hk-slot svg { flex: none; margin-left: -2px; }
.hk-paper .hk-slot::after, .hk-paper .hk-slot[data-tip]::after {
  content: ""; position: static; translate: none; flex: 0 0 110px; height: 6px; margin-top: 12px; padding: 0; z-index: auto; box-shadow: none; border-radius: 0; opacity: 1; pointer-events: none;
  background: currentColor; -webkit-mask: var(--caret-line) 0 0 / 100% 100% no-repeat; mask: var(--caret-line) 0 0 / 100% 100% no-repeat; transform: scaleY(1); transform-origin: left center; transition: transform .15s;
}
.hk-paper .hk-slot.hk-hot::after { transform: scaleY(1.25); }
.hk-paper .hk-slot svg, .hk-paper .hk-rm svg { width: 18px; height: 18px; display: block; }
.hk-paper .hk-slot-text { font-style: italic; margin-left: var(--s1); opacity: 0; transition: opacity .15s; }
.hk-paper .hk-slot:focus-visible .hk-slot-text, .hk-paper .hk-slot.hk-hot .hk-slot-text { opacity: 1; }
@media (hover: hover) { .hk-paper .hk-slot:hover .hk-slot-text { opacity: 1; } }
.hk-paper .hk-term { text-decoration-color: var(--ink-label); }
/* The caption of the remove cross lines up with its right edge: the cross is at the right edge of the page, and a caption centred on it was wider than the window. */
.hk-paper .hk-rm[data-tip]::after { left: auto; right: 0; translate: 0 0; }
.hk-paper .hk-tally svg { display: block; width: auto; height: 14px; }
.hk-paper .hk-note-hint { font-size: 14px; font-style: italic; color: var(--ink-label); }

/* Paper on the desk: the pages of the spec book are cut paper with the same grain, stains, ruled lines and uneven edge as the cards.
   The kit's own styles stay as they are (Scare Cue uses them); these rules are more specific and only change the look. */
.hk-paper .hk-spec {
  color: var(--ink-paper); border-radius: 0; box-shadow: none; background: var(--tex, var(--parch-wide-1)) 0 0 / 100% 100% no-repeat;
  transition: transform .18s ease-out, filter .18s ease-out;
}
.hk-paper .hk-spec:nth-child(3n+2) { --tex: var(--parch-wide-2); }
.hk-paper .hk-spec:nth-child(3n) { --tex: var(--parch-wide-3); }
.hk-paper .hk-spec:hover { transform: translateY(-2px); filter: brightness(1.05); }
/* The page whose line the guide circles has room above and under the line, so that the pen's ellipse lies on the paper (parchment PM5.6). */
.hk-paper .hk-spec[data-aimed] { padding-bottom: 32px; }
.hk-paper .hk-spec[data-aimed] .hk-head { margin-bottom: 14px; }
.hk-paper .hk-spec.hk-focus .hk-head { background: var(--ink-line-teal) 0 100% / 100% 5px no-repeat; padding-bottom: 6px; }
.hk-paper .hk-spec::after { background: linear-gradient(135deg, #d8c690 0 44%, #a58d58 49%, rgba(30, 20, 10, .62) 55%, rgba(30, 20, 10, .4)); filter: drop-shadow(-1px -1px 1px rgba(0, 0, 0, .35)); }
.hk-paper .hk-title { color: var(--ink-paper); }
.hk-paper .hk-head, .hk-paper .hk-ln, .hk-paper .hk-tally { color: var(--ink-label); }
.hk-paper .hk-notes { border-top-color: rgba(42, 33, 24, .3); }
.hk-paper .hk-note { color: var(--ink-label); }
.hk-paper .hk-note-rewrite { color: #7a160e; }
.hk-paper .hk-rm { color: #4e2108; display: inline-grid; place-items: center; }
/* The states of a line on paper. Each keeps its text mark (\2713 \2717 \25D0). They stay readable: ink on paper, never faded below AA. */
.hk-paper .hk-mark-false { opacity: .94; color: var(--mk-false); }
.hk-paper .hk-mark-skipped, .hk-paper .hk-mark-idle.hk-ever { opacity: .95; color: var(--mk-skipped); }
.hk-paper .hk-mark-shadowed { color: var(--mk-shadowed); --hl: var(--mk-shadowed-bg); }
.hk-paper .hk-mark-gold { color: var(--mk-gold); --hl: var(--mk-gold-bg); }
.hk-paper .hk-mark-ash { color: var(--mk-ash); --hl: var(--mk-ash-bg); opacity: .96; }
.hk-paper .hk-mark-ash .hk-txt { text-decoration: line-through; text-decoration-color: rgba(42, 33, 24, .55); }
.hk-paper .hk-animate .hk-mark-ash { animation: art-burn 1.6s ease-in both; animation-delay: var(--hk-delay, 0s); }
.hk-paper .hk-mark-struck { color: var(--mk-struck); --hl: var(--mk-struck-bg); }
/* The line that ran is a warm wash of ink over the page, with its text in iron-gall ink, a soft warm light behind the words and a thin quill mark in the margin
   (parchment-everywhere PE2.1). It is not a dark bar and its text is not amber. */
.hk-paper .hk-mark-lit { --hl: var(--mk-lit-bg); color: var(--mk-lit); background: none; }
.hk-paper .hk-mark-lit .hk-ln, .hk-paper .hk-mark-lit .hk-tally { color: var(--mk-lit); }
.hk-paper .hk-mark-lit .hk-txt::before { content: ""; position: absolute; inset: -3px -10px; z-index: -1; pointer-events: none; background: var(--mk-lit-glow); filter: blur(7px); }
.hk-paper .hk-mark-lit::after { content: ""; position: absolute; left: -12px; top: 9px; width: 17px; height: 5px; pointer-events: none; background: var(--ink-paper); transform: rotate(-62deg); -webkit-mask: var(--ink-line) 0 0 / 100% 100% no-repeat; mask: var(--ink-line) 0 0 / 100% 100% no-repeat; }
/* A marked line is a pen stroke laid under the words, not a box: the wash has a hand-wobbled edge (object-ui O5). */
.hk-paper .hk-mark-lit, .hk-paper .hk-mark-shadowed, .hk-paper .hk-mark-gold, .hk-paper .hk-mark-ash, .hk-paper .hk-mark-struck { isolation: isolate; background: none; }
.hk-paper .hk-mark-lit::before, .hk-paper .hk-mark-shadowed::before, .hk-paper .hk-mark-gold::before, .hk-paper .hk-mark-ash::before, .hk-paper .hk-mark-struck::before {
  content: ""; position: absolute; inset: -1px -3px; z-index: -1; pointer-events: none; background: var(--hl);
  -webkit-mask: var(--wash-mask) 0 0 / 100% 100% no-repeat;
  mask: var(--wash-mask) 0 0 / 100% 100% no-repeat;
}
.hk-paper .hk-origin-card { background: rgba(242, 165, 65, .2); }
.hk-paper .hk-origin-rewrite { background: rgba(140, 28, 19, .1); }
@keyframes art-burn {
  0% { color: var(--ink-paper); opacity: 1; }
  30% { color: var(--amber); opacity: 1; }
  100% { color: var(--mk-ash); opacity: .96; }
}

/* ---- the paper layer of the kit (parchment-everywhere PE1.4) ---- */
html:has(.hk-paper) { background: var(--ink); }
body:has(.hk-paper) {
  margin: 0; min-height: 100vh; color: var(--parchment); background-color: var(--desk-wood);
  background-image: radial-gradient(ellipse 70% 62% at 36% 34%, var(--lamp), rgba(242, 165, 65, .04) 55%, transparent 78%), radial-gradient(ellipse 120% 90% at 50% 40%, transparent 38%, rgba(0, 0, 0, .72) 100%), var(--desk-planks);
  background-size: auto, auto, 1200px 1000px; background-attachment: fixed;
  font-family: var(--font-rule); font-size: 16px; line-height: 1.4; overflow-x: hidden; -webkit-tap-highlight-color: transparent;
}
.hk-paper, .hk-paper * { box-sizing: border-box; }
.hk-paper { font-family: var(--font-rule); color: var(--parchment); }
.hk-paper h1, .hk-paper h2, .hk-paper h3, .hk-paper p { margin: 0; font-weight: 400; }
.hk-paper button, .hk-paper textarea { font: inherit; }
.hk-paper .num { font-family: var(--font-mono); font-size: .86em; letter-spacing: 0; }
.hk-paper .hk-sr, .hk-paper .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.hk-paper button:focus-visible, .hk-paper a:focus-visible, .hk-paper textarea:focus-visible, .hk-paper [tabindex]:focus-visible, .hk-paper .hk-slip:focus-visible { outline: 2px solid var(--amber); outline-offset: 2px; }

/* A sheet is a strip of vellum, a leaf a page of it. The picture carries the wavy edge, so the shadow follows it. */
.hk-paper .hk-sheet, .hk-paper .hk-leaf { --tex: var(--parch-wide-0); position: relative; color: var(--ink-paper); background: var(--tex) 0 0 / 100% 100% no-repeat; filter: drop-shadow(0 4px 4px rgba(0, 0, 0, .5)); transform: rotate(var(--tilt, 0deg)); }
.hk-paper .hk-leaf { --tex: var(--parch-page-0); }
${variants}
:root:not([data-parchment="ready"]) .hk-paper :is(.hk-sheet, .hk-leaf, .hk-spec, .hk-slip, .hk-stamp-label) { border-radius: 3px 2px 4px 2px / 2px 4px 2px 3px; box-shadow: inset 0 0 12px 1px rgba(98, 62, 24, .5); }

/* Ink actions: the word is the control. A quill stroke grows from the left under it on hover and focus; a press darkens it and sets it 1 px down. */
.hk-paper .hk-ink {
  position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin: 0; padding: 4px 8px; min-height: 36px; min-width: 36px;
  font: inherit; font-size: 18px; line-height: 1.2; color: var(--ink-bright); background: none; border: 0; border-radius: 0; cursor: pointer; text-decoration: none;
  transition: color .15s;
}
.hk-paper .hk-ink::before {
  content: ""; position: absolute; left: 8px; right: 8px; bottom: 3px; height: 6px; pointer-events: none; background: currentColor; -webkit-mask: var(--ink-line) 0 0 / 100% 100% no-repeat; mask: var(--ink-line) 0 0 / 100% 100% no-repeat;
  transform: scaleX(0); transform-origin: left center; transition: transform .22s ease-out;
}
.hk-paper .hk-ink:hover:not(:disabled)::before, .hk-paper .hk-ink:focus-visible::before { transform: scaleX(1); }
.hk-paper .hk-ink:hover:not(:disabled), .hk-paper .hk-ink:focus-visible { color: #fff3d2; }
.hk-paper .hk-ink:active:not(:disabled) { color: var(--ink-quiet); transform: translateY(1px); transition-duration: .05s; }
.hk-paper .hk-ink:disabled { cursor: default; }
.hk-paper .hk-ink:disabled > * { opacity: .55; }
.hk-paper .hk-ink svg { width: 20px; height: 20px; flex: none; display: block; }
.hk-paper .hk-ink .hk-manicule { width: 32px; height: 20px; }
.hk-paper :is(.hk-sheet, .hk-leaf) .hk-ink { color: var(--ink-label); }
.hk-paper :is(.hk-sheet, .hk-leaf) .hk-ink:hover:not(:disabled), .hk-paper :is(.hk-sheet, .hk-leaf) .hk-ink:focus-visible { color: var(--ink-head); }
.hk-paper :is(.hk-sheet, .hk-leaf) .hk-ink:active:not(:disabled) { color: #120a04; }
.hk-paper .hk-ink.hk-bad { color: var(--ink-blood-paper); }
.hk-paper :is(.hk-sheet, .hk-leaf) .hk-ink.hk-bad:hover:not(:disabled), .hk-paper :is(.hk-sheet, .hk-leaf) .hk-ink.hk-bad:focus-visible { color: #3d0a05; }
@media (pointer: coarse) { .hk-paper .hk-ink { min-height: 44px; min-width: 44px; } }

/* The wax stamp: the one primary of a screen. A poured seal, and the words on a small label of paper beside it. */
.hk-paper .hk-stamp {
  position: relative; display: inline-flex; align-items: center; margin: 0; padding: 0 4px 0 0; min-height: 56px; border: 0; background: none; font: inherit; color: var(--ink-paper);
  cursor: pointer; filter: drop-shadow(0 3px 2px rgba(0, 0, 0, .55)); -webkit-tap-highlight-color: transparent;
}
.hk-paper .hk-stamp-seal { flex: none; display: block; width: 56px; height: 56px; transform: rotate(-6deg); transition: transform .18s ease-out; color: #3c2008; }
.hk-paper .hk-stamp-seal .wax-art { display: block; width: 100%; height: 100%; overflow: visible; }
.hk-paper .hk-stamp-label { position: relative; margin: 0 0 0 -12px; padding: 7px 16px 8px 18px; font-size: 21px; line-height: 1.1; transform: rotate(-1deg); background: var(--parch-wide-3) 0 0 / 100% 100% no-repeat; }
@media (hover: hover) { .hk-paper .hk-stamp:hover:not(:disabled) .hk-stamp-seal { transform: rotate(4deg) scale(1.06); } }
.hk-paper .hk-stamp:focus-visible .hk-stamp-seal { transform: rotate(4deg) scale(1.06); }
.hk-paper .hk-stamp:active:not(:disabled) { transform: translateY(1px); }
.hk-paper .hk-stamp:disabled { cursor: default; }
.hk-paper .hk-stamp:disabled .hk-stamp-seal { transform: rotate(-6deg) translateY(2px); opacity: .6; }
.hk-paper .hk-stamp:disabled .hk-stamp-label { opacity: .66; }

/* Ink words: a word of a sentence that can be tapped. A quill underline says so; the slip that opens is a strip of vellum with the other words on it. */
.hk-paper .hk-choice { position: relative; display: inline-block; }
.hk-paper .hk-word {
  position: relative; margin: 0; padding: 2px 3px 6px; min-height: 36px; font: inherit; color: var(--ink-label); background: var(--ink-line-label) 0 100% / 100% 5px no-repeat; border: 0; border-radius: 0; cursor: pointer;
  -webkit-tap-highlight-color: transparent; text-align: left; transition: color .15s;
}
.hk-paper .hk-word:hover:not(:disabled), .hk-paper .hk-word[aria-expanded="true"] { color: var(--ink-head); }
.hk-paper .hk-word:active:not(:disabled) { transform: translateY(1px); }
.hk-paper .hk-word:disabled { cursor: default; background: none; color: #5a4630; }
.hk-paper .hk-word[aria-expanded="true"]::after { content: ""; position: absolute; inset: -2px -6px; pointer-events: none; background: var(--ink-paper); -webkit-mask: var(--ink-ring-wide) 0 0 / 100% 100% no-repeat; mask: var(--ink-ring-wide) 0 0 / 100% 100% no-repeat; }
.hk-paper .hk-slip {
  --tex: var(--parch-wide-3); position: absolute; z-index: 40; left: -8px; top: calc(100% + 4px); margin: 0; padding: 8px 6px 10px; list-style: none; min-width: max(100%, 11rem); max-width: min(26rem, 86vw); max-height: min(60vh, 22rem); overflow-y: auto;
  font-size: 17px; line-height: 1.25; color: var(--ink-paper); background: var(--tex) 0 0 / 100% 100% no-repeat; filter: drop-shadow(0 6px 6px rgba(0, 0, 0, .55)); transform: rotate(-.4deg);
}
.hk-paper .hk-slip[hidden] { display: none; }
.hk-paper .hk-choice[data-flip="up"] .hk-slip { top: auto; bottom: calc(100% + 4px); }
.hk-paper .hk-option { position: relative; display: flex; align-items: center; min-height: 36px; padding: 4px 16px; cursor: pointer; text-wrap: pretty; }
.hk-paper .hk-option:hover, .hk-paper .hk-option.hk-active { background: rgba(42, 29, 18, .12); }
.hk-paper .hk-option[aria-selected="true"]::after { content: ""; position: absolute; inset: 1px 4px; pointer-events: none; background: var(--ink-paper); -webkit-mask: var(--ink-ring-wide) 0 0 / 100% 100% no-repeat; mask: var(--ink-ring-wide) 0 0 / 100% 100% no-repeat; }
@media (pointer: coarse) { .hk-paper .hk-word, .hk-paper .hk-option { min-height: 44px; } }

/* A ledger entry: a result written on a page of vellum, with drypoint under each line and one margin line. Blood-red ink is for a failure only. */
.hk-paper .hk-ledger { position: relative; isolation: isolate; padding: 22px 22px 14px 26px; font-size: 16px; line-height: 23px; }
.hk-paper .hk-ledger::before { content: ""; position: absolute; inset: 7px 8px 7px 6px; z-index: -1; pointer-events: none; background: var(--margin-line) 6px 0 / 3px 256px repeat-y; }
.hk-paper .hk-ledger p, .hk-paper .hk-ledger li { margin: 0; margin-inline: -14px; padding-inline: 14px; text-wrap: pretty; background: var(--drypoint) 0 100% / 256px 92px repeat; }
.hk-paper .hk-ledger ul { margin: 0; padding: 0; list-style: none; }
.hk-paper .hk-ledger .hk-entry { margin-inline: -14px; padding-inline: 14px; font-size: 26px; line-height: 46px; color: var(--ink-head); -webkit-text-stroke: .25px currentColor; background: var(--drypoint-one) 0 100% / 256px 23px repeat-x; text-wrap: balance; }
.hk-paper .hk-ledger.hk-bad .hk-entry { color: var(--ink-blood-paper); }
.hk-paper .hk-ledger .hk-figure { font-family: var(--font-mono); font-size: 13px; color: var(--ink-label); }

/* A book that marks the lines it finds fault with (hk-wash): a line that is false gets the same hand-wobbled wash, in an amber ink. */
.hk-paper .hk-wash .hk-mark-false { isolation: isolate; background: none; --hl: var(--mk-fault-bg); }
.hk-paper .hk-wash .hk-mark-false::before { content: ""; position: absolute; inset: -1px -3px; z-index: -1; pointer-events: none; background: var(--hl); -webkit-mask: var(--wash-mask) 0 0 / 100% 100% no-repeat; mask: var(--wash-mask) 0 0 / 100% 100% no-repeat; }

/* The pen circle round the thing the tutorial points at: one thin loop that overlaps itself once, in ink on paper and chalk on the desk. */
.hk-paper [data-guide-aim] { position: relative; }
.hk-paper [data-guide-aim]::after { content: ""; position: absolute; inset: -8px -10px; pointer-events: none; z-index: 2; background: var(--aim-ink, #e9dfc4); -webkit-mask: var(--ink-ring-wide) 0 0 / 100% 100% no-repeat; mask: var(--ink-ring-wide) 0 0 / 100% 100% no-repeat; animation: hk-aim-in .4s ease-out both; }
.hk-paper :is(.hk-sheet, .hk-leaf) [data-guide-aim]::after { --aim-ink: var(--ink-paper); }
.hk-paper .hk-word[data-guide-aim]::after { inset: -4px -8px; }
@keyframes hk-aim-in { from { opacity: 0; } to { opacity: 1; } }
.hk-paper .hk-arrow { position: fixed; z-index: 45; width: 72px; pointer-events: none; transform-origin: 50% 50%; }
.hk-paper .hk-arrow[hidden] { display: none; }
.hk-paper .hk-arrow svg { display: block; width: 100%; height: 100%; overflow: visible; fill: none; stroke-linecap: round; }
.hk-paper .hk-arrow .shaft { fill: var(--aim-ink, #e9dfc4); stroke: none; }
.hk-paper .hk-arrow .head-ink { stroke: var(--aim-ink, #e9dfc4); stroke-width: 1.8; }
.hk-paper .hk-arrow[data-surface="paper"] { --aim-ink: var(--ink-paper); }

/* The spec pages on paper: the heading has the prop's name and a few words in italic after it. */
.hk-paper .hk-subtitle { font-style: italic; font-size: 16px; color: var(--ink-label); }
.hk-paper .hk-head { align-items: baseline; flex-wrap: wrap; }

/* The replay bar on paper: engraved glyphs in ink, a brass rule engraved with twelve ticks and a wax thumb. A native range input, so the pointer and the keys work as they do everywhere. */
.hk-paper .hk-replay { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; color: var(--ink-bright); font-family: var(--font-rule); }
.hk-paper .hk-replay button {
  position: relative; margin: 0; min-width: 36px; min-height: 36px; padding: 4px 6px; font: inherit; font-size: 20px; color: var(--ink-bright); background-color: transparent; border: 0; border-radius: 0; box-shadow: none; cursor: pointer;
  transition: color .15s, background-color .15s;
}
.hk-paper .hk-replay button::before {
  content: ""; position: absolute; left: 6px; right: 6px; bottom: 4px; height: 6px; pointer-events: none; background: currentColor; -webkit-mask: var(--ink-line) 0 0 / 100% 100% no-repeat; mask: var(--ink-line) 0 0 / 100% 100% no-repeat;
  transform: scaleX(0); transform-origin: left center; transition: transform .22s ease-out;
}
.hk-paper .hk-replay button:hover:not(:disabled)::before, .hk-paper .hk-replay button:focus-visible::before { transform: scaleX(1); }
.hk-paper .hk-replay button:hover:not(:disabled), .hk-paper .hk-replay button:focus-visible { color: #fff3d2; }
.hk-paper .hk-replay button:active:not(:disabled) { color: var(--ink-quiet); transform: translateY(1px); transition-duration: .05s; }
.hk-paper .hk-replay button:disabled { opacity: 1; cursor: default; }
.hk-paper .hk-replay button:disabled > * { opacity: .4; }
.hk-paper .hk-replay .hk-play { padding-inline: 10px; color: #fff3d2; }
.hk-paper .hk-replay .hk-play::before { background: currentColor; transform: scaleX(1); }
.hk-paper .hk-replay .hk-speed { font-family: var(--font-mono); font-size: 13px; }
.hk-paper .hk-replay .hk-speed[aria-pressed="true"] { color: #fff3d2; }
.hk-paper .hk-replay button svg { width: 20px; height: 20px; display: block; }
.hk-paper .hk-scrub {
  -webkit-appearance: none; appearance: none; flex: 1 1 140px; min-width: 90px; height: 36px; margin: 0; padding: 0; cursor: pointer; background-color: transparent;
  background-image: var(--replay-ticks), var(--replay-bar); background-repeat: no-repeat; background-position: 7px 50%, 0 50%; background-size: calc(100% - 14px) 20px, 100% 12px;
}
.hk-paper .hk-scrub::-webkit-slider-runnable-track { height: 36px; background: transparent; border-radius: 0; }
.hk-paper .hk-scrub::-moz-range-track { height: 36px; background: transparent; border-radius: 0; }
.hk-paper .hk-scrub::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 20px; margin-top: 8px; border-radius: 50% 50% 50% 50% / 36% 36% 64% 64%; background: var(--wax-thumb); border: 1.5px solid #3a1f08; border-top-color: #c4883a; border-left-color: #b07a34; box-shadow: none; }
.hk-paper .hk-scrub::-moz-range-thumb { width: 11px; height: 17px; border-radius: 50% 50% 50% 50% / 36% 36% 64% 64%; background: var(--wax-thumb); border: 1.5px solid #3a1f08; border-top-color: #c4883a; border-left-color: #b07a34; box-shadow: none; }
@media (pointer: coarse) { .hk-paper .hk-replay button { min-width: 44px; min-height: 44px; } }

@media (prefers-reduced-motion: reduce) {
  .hk-paper .hk-replay button, .hk-paper .hk-replay button::before,
  .hk-paper .hk-ink, .hk-paper .hk-ink::before, .hk-paper .hk-stamp-seal, .hk-paper .hk-word { transition: none; }
  .hk-paper [data-guide-aim]::after { animation: none; }
  .hk-paper .hk-slot::after { transition: none; }
}
`;
  return cached;
}

/** Adds the paper theme to `doc.head` once and paints the vellum. Calling it again changes nothing. Returns the promise of the paint. */
export function installPaperTheme(doc: Document): Promise<void> {
  if (!doc.getElementById(PAPER_THEME_STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = PAPER_THEME_STYLE_ID;
    style.textContent = paperThemeCss();
    doc.head.appendChild(style);
  }
  return installParchment(doc);
}
