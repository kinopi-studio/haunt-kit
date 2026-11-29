# Implementation Plan: sound-pass

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not touch `packages/haunt-kit`, the solver, the levels or `apps/scare-cue`. `pnpm verify` must print the same lines and counts as before. Where a requirement replaces older test text (the five-partial toll, the hum, the three-oscillator sting, the click for every placement), change the old test to match and say so in the commit body.

- [x] 1.1 Spec and steering
  - `.kiro/specs/sound-pass/{requirements,design,tasks}.md`; `.kiro/steering/game-feel.md` gets a short Sound section with the five principles.
  - Test: the steering file has a Sound section that names the five principles; every requirement id of this spec has a test (checked at the last task).
  - _Requirements: S6.6_

- [x] 2.1 The mixer
  - `sound/random.ts`, `sound/noise.ts`, `sound/clock.ts`, `sound/mixer.ts`; a shared fake `AudioContext` in `test/fixtures/fake-audio.ts` that records nodes, links and parameter automation.
  - Tests: three buses, master, compressor, safety, destination and nothing else reaches the destination; the reverb is a convolver with a generated 2.5 s impulse that is the same for the same seed and darker at its end; pan by board x; a duck of 6 dB for 1.5 s that does not stack; Sound off and Music off.
  - _Requirements: S1.1, S1.2, S1.3, S1.4, S1.5, S1.6_

- [x] 3.1 Layered effects
  - `sound/voices.ts` with the toll, paper, quill and thud, wood tap, whoosh, ink tone, muffled tone, crackle, click and page turn; `audio.ts` rebuilt on the mixer with the same surface (`unlock`, `setMuted`, `toll`, `scratch`, `click`, `sting`, `chime`, `nightFalls`) and the new methods. The old audio tests are changed where the voices changed.
  - Tests: every voice has a transient, a body and a tail layer; the twelve bells differ and the twelfth is loudest; the ink pitches are one per page; the shadowed tone is lower and has no send; a still ghost is at least 6 dB quieter; pans follow x; nothing is scheduled before unlock or while muted; without Web Audio nothing throws.
  - _Requirements: S4.1, S4.2, S4.3, S4.4, S4.5, S4.6, S4.7, S4.8, S5.3, S5.4_

- [x] 4.1 Ambience
  - `sound/ambience.ts`: the room tone, the wind, `planEvents` and the five event voices, pumped on the clock; `Sfx` starts it at unlock.
  - Tests: the beds exist, their parameters move; a property test that gaps are 10 to 25 s, kinds do not repeat and pans are within 0.8; the same seed gives the same events and another seed does not; the scheduler is driven by an injected random source; no `Math.random` or `Date` under `sound/`.
  - _Requirements: S2.1, S2.2, S2.3, S2.4, S2.5_

- [x] 5.1 The sequencer
  - `sound/music.ts`: scales, the motif, `compose`, `phraseLength`. Pure.
  - Tests: the same arguments give the same notes; no use of the clock or `Math.random`; pitches are in D minor (D major at dawn); the title has long silences and a detuned box; planning is a pad and at most three motif notes, quieter; the night's pulse, strings from bell 4, heartbeat from bell 8, a property test that the number of notes does not fall with the bell; thinning when safe; the loss has a minor second.
  - _Requirements: S3.1, S3.2, S3.3, S3.4, S3.5, S3.7, S3.8_

- [x] 5.2 Instruments and the conductor
  - `sound/instruments.ts`, `sound/conductor.ts`: scene buses, `setScene`, `bell`, `rewrite`, `dawn`, `loss`, the bend, the pump; `Sfx` has `scene`, `bell`, `rewrite`, `dawn`, `sting` (the loss) and `setMusicMuted`.
  - Tests with the fake context: phrases are scheduled up to the pump's horizon and not twice; a scene change fades the old bus; a loss silences the bus within 30 ms and the cluster comes after; dawn cuts the night in under 0.2 s; the pad is not stacked; the bend reaches every music oscillator; Music off schedules nothing.
  - _Requirements: S3.6, S3.7, S3.8, S3.9, S1.5_

- [x] 6.1 Music toggle and reduced motion
  - `Progress.musicMuted`, `createServices` (`setMusicMuted`, `onMusic`), `musicButton` next to the sound button on title, level select and play; styles; `Sfx` takes `reduced`.
  - Tests: text and `aria-pressed` follow the setting from every button, it survives a new `Progress`, it works while the sound is off, a throwing storage does not break it; under reduced motion the sting and the bend are at least 3 dB lower and sound still plays.
  - _Requirements: S5.1, S5.2, S4.10_

- [x] 7.1 Wire the sound into the game
  - `sound/cues.ts` (pure), the play screen (scene, bells, ghost moves, fired and shadowed lines, rewrite lead, dawn burn, card pick-up, card insert, item place and pick-up), title and level select scene, Router page turn, button clicks.
  - Tests: cues for a recorded Night I and Night IV (a toll for each bell, one ghost sound per ghost, an ink tone per fired line with the page's pitch, a muffled tone for a shadowed line, the rewrite lead before bell 6 of Night IV, nothing on a jump); the play screen calls them on a forward bell and not on a scrub; the older play-night tests are changed where the scratch moved.
  - _Requirements: S3.9, S4.1, S4.2, S4.3, S4.4, S4.5, S4.6, S4.7, S4.8, S4.9, S1.3_

- [x] 8.1 Offline render and the preview script
  - `scripts/audio-preview.mjs` and `scripts/audio-preview/`; `out/` in `.gitignore`.
  - Tests: the clip scenarios are built from the real levels (a unit test that the loss clip loses and the win clip wins); the WAV writer writes a valid 16-bit header; the peak and RMS helpers on known signals.
  - _Requirements: S6.1, S1.6_

- [x] 8.2 Level the mix
  - Run the preview, read the numbers, change levels until every peak is under -1 dBFS, the planning RMS is -40 to -32 and the night RMS is -22 to -16. The final table is written here.
  - What was changed, from the measurements: the first render had the title at -22 and the planning clip at -25 dBFS RMS (the pad was 16 dB too loud: two oscillators into one gain) and the night at -15 (the tolls ringing over each other; the music was 15 dB under them). The pad, the box, the toll partials and the dawn voices came down, the night's pulse, heartbeat and strings went up 7 dB, the toll's decay was shortened to about 2 s (the twelfth 4.2 s), the master went from 0.85 to 0.75, and the reduced-motion sting went from -4 to -7 dB in front of the compressor (it came out 1.7 dB softer; now 4.6 dB).
  - Final render (`node scripts/audio-preview.mjs`, seed 20260, 44.1 kHz): see the table in task 9.1.
  - _Requirements: S6.2, S6.3, S6.4_

- [x] 9.1 Close the spec
  - A test that every requirement id has a test whose name starts with it (`sound-spec.test.ts`), that every task is ticked and names requirements that exist; the README has a sound paragraph and the command; the judging rules of the preview (`judgeClip`, `judgeSting`) are in `sound/measure.ts` and tested; `pnpm build`, `test`, `verify` and `node scripts/audio-preview.mjs` pass on a clean tree.
  - The devlog is written by hand and is not touched.
  - Final render of `node scripts/audio-preview.mjs` (seed 20260, 44.1 kHz, Chromium headless, an OfflineAudioContext stepped by hand), peak and RMS in dBFS:

    | clip | length | peak | RMS | night RMS (window) | target | what plays |
    |---|---|---|---|---|---|---|
    | title | 20 s | -16.0 | -33.8 | | peak under -1 | the title scene |
    | planning | 20 s | -22.0 | -36.5 | | RMS -40 to -32 | the planning scene |
    | night1-loss | 25 s | -4.0 | -26.6 | -19.0 (2.0 to 6.1 s) | night RMS -22 to -16 | a Night I replay, caught at bell 6 |
    | night1-win | 25 s | -4.4 | -23.5 | -18.8 (2.0 to 9.8 s) | night RMS -22 to -16 | a Night I replay, twelve bells, dawn |
    | night4-rewrite | 10 s | -4.8 | -20.2 | | peak under -1 | Night IV with the rewrite at bell 6 |

    The capture alone with reduced motion: peak -4.9 to -9.5 dBFS (4.6 dB softer), RMS -20.5 to -25.4 dBFS (4.9 dB softer); required: at least 3 dB. The worst case (`--stress`: the fast replay, twelve tolls, a sting, a dawn and a rewrite at once) peaks at -2.7 dBFS.
  - _Requirements: S6.5, S6.6_
