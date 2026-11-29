# Requirements Document: sound-pass

## Introduction

Midnight Ward makes sound, but every sound is one synth voice: a bell toll of five sine partials, a chime, a hum, a sting, a noise scratch and a click. It has no music, no room, no reverb, and no sound for the cards, the items or the ghosts.

This spec is a sound and music pass. It changes how Midnight Ward sounds. It does not change a rule, a level, a solve count, the solver, the engine or `packages/haunt-kit`, and it adds no feature other than a Music toggle. Scare Cue is not part of it.

The sound follows five principles taken from well-reviewed indie horror and puzzle games. Only the principles are used. The music is original: no theme, melody or sample of an existing game is imitated.

1. **Quiet, shifting ambience.** While the player is idle the background is almost inaudible and changes only slightly. Sparse off-screen sounds (a floorboard creak, wind at the window, the house settling, a distant drip) hint at a presence without confirming it. They come at random times but rarely: one every 10 to 25 seconds.
2. **A layer cake.** Every important sound is built from layers: a transient, a body and a tail. The bell is a strike click, inharmonic partials and a long reverb tail.
3. **An uncanny mood, not jump scares.** A small, slightly detuned music-box motif tied to the girl, low drones, a microtonal wobble. Tension builds with the bells and resolves at dawn.
4. **A tactile interface sounds tactile.** Picking up a card rustles paper, inserting it scratches a quill and lands with a soft thud, placing an item taps wood, turning a page sounds like paper.
5. **Mix for clarity.** The bell and the line that fires are always heard. Ambience and music duck under important events. Nothing clips.

Everything stays procedural Web Audio: no audio file is loaded, so licensing stays clean. It builds on the `midnight-ward` (M10) and `ui-polish` (P4) specs. Where a requirement here replaces one there (the five-partial toll, the hum, the sting made of three oscillators, the click for every placement), the older tests are changed to match.

Terms:

- **Bus**: a gain node that a group of voices connects to. There are three: `sfx`, `music` and `ambience`.
- **Duck**: lower the music and ambience buses for a moment so that an important sound is clear.
- **Scene** (of the music): `title` (the title screen and the level select), `planning`, `night`, `rewrite`, `dawn` or `loss`.
- **Sequencer**: the pure function `compose(scene, bell, seed)` that returns the notes of one phrase. The **conductor** schedules those notes on the audio clock.
- **Clock**: where the sound system reads the time. In the page it is `AudioContext.currentTime`. In an offline render it is a clock that the render script steps by hand.
- **Spec page**: one character's page of the spec book. A page has an index, from 0 in reading order.
- **dBFS**: decibels relative to full scale of the final output. **Peak** is the largest absolute sample. **RMS** is the root mean square of the clip (or of a named window of it).
- **Reduced motion**: the player's setting `prefers-reduced-motion: reduce`.

Requirement ids (`S1.1`, `S1.2`, ...) start a test name, for example `S1.4 - a toll ducks the music by 6 dB`. The `solver` spec also has ids that start with `S`, and a test in `packages/haunt-kit` (`solver-coverage`) owns every test name of the form `S<n>.<n>:` with a colon. To keep the two spec's tests apart without touching the kit, the tests of this spec put ` - ` after the id and no colon. Many requirements describe what a person hears. Their tests check the graph, the numbers and the pure functions that decide it, and the last task records a measured render (`node scripts/audio-preview.mjs`) of every scene.

## Requirements

### Requirement 1: The mixer

**User Story:** As a player, I want the sounds to sit together in one room and never clip, so that the bell and the rules stay clear.

#### Acceptance Criteria

- **S1.1** THE sound system SHALL have three buses (`sfx`, `music`, `ambience`). EVERY voice SHALL connect to one of them, directly or through a reverb send. THE buses SHALL go to a master gain, then a compressor, then a limiter-like safety stage (a soft clipper whose output never exceeds 0.85 of full scale), then the destination. NO other node SHALL connect to the destination.
- **S1.2** THE mixer SHALL have a reverb send: a `ConvolverNode` whose impulse is generated in code from a seeded random source (dark decaying noise, 2.5 s long, darker as it decays). THE `sfx` and `music` buses SHALL each have a send level into it, and the reverb SHALL return to the master.
- **S1.3** WHEN a ghost sound or an item sound is made, IT SHALL be panned with a `StereoPannerNode` by the board x position of what made it: -0.8 at the left column, +0.8 at the right column, 0 at the middle.
- **S1.4** WHEN a bell tolls, a capture happens or dawn comes, THE music and ambience SHALL duck by 6 dB (to within half a dB) for 1.5 s and then return. A second duck inside the first SHALL extend the duck and SHALL NOT lower it further.
- **S1.5** WHILE the Sound setting is off, NOTHING SHALL be scheduled and the master gain SHALL be 0. WHILE the Music setting is off, no music SHALL be scheduled and the music bus SHALL be 0; ambience and effects SHALL go on.
- **S1.6** THE mixer SHALL be built on an injected audio context (a real one, an `OfflineAudioContext` or a fake), so that the same graph can be rendered offline.

### Requirement 2: Ambience

**User Story:** As a player, I want the house to be quietly alive when nothing happens, so that I feel watched without being told so.

#### Acceptance Criteria

- **S2.1** WHILE the sound is on and a screen is shown, THE ambience SHALL play a room tone: brown noise through a low-pass filter, very quiet, with its level drifting slowly.
- **S2.2** THE ambience SHALL play wind at the window: noise through a band-pass filter whose centre and level follow slow low-frequency oscillators.
- **S2.3** THE ambience SHALL schedule off-screen events at random times. THE gap between two events SHALL be between 10 and 25 seconds. EACH event SHALL be one of `creak`, `knock`, `drip`, `curtain` or `settle`, SHALL NOT repeat the kind before it, and SHALL have a pan from -0.8 to 0.8.
- **S2.4** THE random source SHALL be seeded and injectable. WITH the same seed, THE events SHALL be the same. AT runtime, the seed SHALL come from the time. The sound code SHALL NOT call `Math.random` or read the clock (only the one place that makes the runtime seed does).
- **S2.5** EACH event SHALL be layered (a transient, a body and a tail) and SHALL be quieter than a toll by at least 12 dB.

### Requirement 3: Music

**User Story:** As a judge watching the video, I want the music to build with the bells and let go at dawn, so that the night has a shape.

#### Acceptance Criteria

- **S3.1** THE sequencer `compose(scene, bell, seed)` SHALL be a pure function that returns a list of notes. IT SHALL return the same list for the same arguments, and SHALL NOT read the clock, a random source other than `seed`, or the page.
- **S3.2** EVERY pitched note of the `title`, `planning` and `night` scenes SHALL belong to D natural minor. EVERY pitched note of the `dawn` scene SHALL belong to D major. THE motif SHALL be original (it is written in the source as scale degrees) and SHALL belong to the girl: it is played on the music box, and the pad under it is the only other voice that carries it.
- **S3.3** IN the `title` scene THE music SHALL be a slow, sparse music-box motif over a soft pad, with long silences: no more than 40 percent of a phrase's length SHALL be covered by motif notes. EACH music-box note SHALL be slightly detuned (a few cents, from the seed), and the voice SHALL wobble slowly in pitch (wow).
- **S3.4** IN the `planning` scene THE music SHALL be the pad and an occasional fragment of the motif (at most three notes), and SHALL be quieter than the `title` scene by at least 3 dB in its loudest note velocity.
- **S3.5** IN the `night` scene EACH bell SHALL add tension: a low pulse from bell 1, a dark filtered string-like pad from bell 4, and a heartbeat thump from bell 8. THE number of notes of `compose('night', bell, seed)` SHALL NOT fall as `bell` rises from 1 to 12 (unless the girl is safe). WHERE the girl is safe at bell 8 or later, THE sequencer SHALL thin the music out: no heartbeat and no string note.
- **S3.6** WHEN the wisp of Night IV writes its new first line (the red ink appears), THE music SHALL play a reversed swell that reaches its peak at that moment and a detune bend (every music oscillator flat by about 40 cents, then back over two seconds).
- **S3.7** AT dawn THE tension SHALL cut (the night's music fades out in under 0.2 s), THE motif SHALL resolve to major, soft high chimes SHALL play, and a few synthetic birds SHALL chirp.
- **S3.8** ON a capture THE music SHALL stop dead (silent within 30 ms), then play a dissonant cluster (at least two notes a semitone apart), a low boom and a reversed swell, and then fall silent except for a high ringing tail of at least 3 s.
- **S3.9** THE scene SHALL follow the screen: `title` on the title and the level select, `planning` while the player plans, `night` from `Ring midnight` to the end, then `dawn` or `loss`. Returning to planning SHALL bring `planning` back.

### Requirement 4: Effects

**User Story:** As a player, I want every touch to have a sound that fits it, so that the interface feels like objects on a desk.

#### Acceptance Criteria

- **S4.1** THE bell toll SHALL be at least three layers: a strike click (transient), the inharmonic partials (body), and a long tail through the reverb. EACH of the twelve bells SHALL be slightly different (the pitch and the decay), and the twelfth SHALL be the loudest.
- **S4.2** WHEN a card is picked up, THE sound SHALL be a paper rustle (band-passed noise bursts).
- **S4.3** WHEN a card is inserted, THE sound SHALL be a quill scratch followed by a soft thud.
- **S4.4** WHEN an item is placed, THE sound SHALL be a wood tap (a short noise click and a low resonant body), panned by the item's x position.
- **S4.5** WHEN a ghost moves, THE sound SHALL be a soft breathy whoosh, panned by its x position. A ghost that stays still SHALL be at least 6 dB quieter.
- **S4.6** WHEN a line fires, THE sound SHALL be a short glassy ink tone with one pitch for each spec page (pages in reading order, a pitch each), panned to the ghost that ran it. WHEN a line is shadowed, THE sound SHALL be a muffled, choked tone, lower and shorter, with no tail.
- **S4.7** WHEN a line burns at dawn, THE sound SHALL be a quiet crackle.
- **S4.8** EVERY button press SHALL make a subtle click, and a move to another screen SHALL make a page turn (paper).
- **S4.9** THE tolls and the line tones SHALL be at least 6 dB louder than the music at the same moment: the music and the ambience duck under them (S1.4).
- **S4.10** WHILE reduced motion is set, THE sudden loud stings (the capture's cluster and boom, and the rewrite's bend) SHALL be at least 3 dB softer. Sound itself SHALL still play.

### Requirement 5: Settings

**User Story:** As a player, I want to turn the music off and keep the sound, and have the game remember it.

#### Acceptance Criteria

- **S5.1** THE `Sound` toggle SHALL stay (text `Sound: on` / `Sound: off`, `aria-pressed` true while on, kept in `localStorage`).
- **S5.2** NEXT TO it, on every screen that has it, THERE SHALL be a `Music` toggle (text `Music: on` / `Music: off`, `aria-pressed` true while on), kept in `localStorage` under its own key. IT SHALL work while the sound is on, and WHILE the sound is off it SHALL still change and remember its setting.
- **S5.3** THE audio context SHALL be created or resumed only after the first click, tap or key press.
- **S5.4** IF the browser has no Web Audio, THEN every sound function SHALL do nothing and SHALL NOT throw.

### Requirement 6: Levels, and measuring

**User Story:** As the author, I want measured numbers, so that I do not have to trust my ears.

#### Acceptance Criteria

- **S6.1** `scripts/audio-preview.mjs` SHALL render these clips offline from the same code the page uses and write each as 16-bit WAV to `out/audio-preview/` (ignored by git): `title` (20 s), `planning` (20 s), `night1-loss` (25 s, a Night I replay to a loss), `night1-win` (25 s, a Night I win through dawn) and `night4-rewrite` (10 s). IT SHALL print the peak dBFS and RMS dBFS of each clip, and SHALL exit with an error when any peak is above -1 dBFS.
- **S6.2** THE peak of every clip SHALL be below -1 dBFS.
- **S6.3** THE RMS of the `planning` clip SHALL be from -40 to -32 dBFS.
- **S6.4** THE RMS of the night window (from `Ring midnight` to one second after the last bell) of the two Night I clips SHALL be from -22 to -16 dBFS.
- **S6.5** THE sound code SHALL load no audio file and SHALL read nothing from the network. THE `render/` and `sound/` sources SHALL NOT call `Math.random`.
- **S6.6** `pnpm build`, `pnpm test`, `pnpm verify` and the audio preview SHALL pass, and `pnpm verify` SHALL print the same lines and counts as before. `packages/haunt-kit` and the solver SHALL be unchanged.
