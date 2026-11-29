# Design Document: sound-pass

## Overview

All sound is made in the browser with Web Audio from numbers. The pass replaces the six single voices of `src/audio.ts` with a small sound system, and keeps `Sfx` as the one object the screens talk to.

```
 voices ──▶ sfx bus ──┬───────────────▶ master ─▶ compressor ─▶ safety (soft clip, ≤0.85) ─▶ destination
 ambience ▶ amb bus ─ duck ─────────────▶   ▲
 music ───▶ music bus ─ duck ───────────────┤
              │  │                          │
              └──┴─ reverb send ─▶ convolver (2.5 s, generated) ─▶ reverb return
```

Nothing is a file. Noise is generated from a seeded random source into buffers once per context and played from random offsets. The impulse of the reverb is generated the same way.

## Module layout

```
apps/midnight-ward/src/
  audio.ts           Sfx: the façade the screens use (unlock, setMuted, setMusicMuted, effect methods, scene methods), gesture unlock, button clicks
  sound/
    random.ts        seeded source (mulberry32), `Random` type, pick/range helpers
    mixer.ts         Mixer: buses, master, compressor, safety, reverb send, pan, duck, mute and music switches
    noise.ts         cached white / brown / pink buffers, `noiseSource`
    synth.ts         Rig, envelope, tone, burst, defineVoice (a voice is a list of transient, body and tail layers)
    voices.ts        the layered effects (toll, paper, quill, thud, wood, whoosh, ink, muffled, crackle, click, page)
    ambience.ts      room tone, wind, `planEvents` (pure), the event voices
    music.ts         `compose(scene, bell, seed)`, scales, motif, `phraseLength`  (pure, no audio)
    instruments.ts   music box, pad, string, pulse, heart, chime, bird, cluster, boom, swells, ring
    conductor.ts     schedules `compose` on the clock, scene buses, hard stop, bend
    cues.ts          pure: what to play for a bell of a recorded night (sounds, pans, pages)
    clock.ts         Clock, StepClock
apps/midnight-ward/src/preview/clips.ts   the five clips as timelines of cues, and `runTimeline` that steps a clock (an app module, so that the same code is tested)
apps/midnight-ward/src/sound/measure.ts   16-bit PCM, WAV, peak and RMS in dBFS
scripts/audio-preview.mjs        offline render of the five clips, WAV, peak and RMS
scripts/audio-preview/           the page that the script serves with Vite and opens in Chromium
```

`apps/midnight-ward/src/sound/` has no DOM. It depends on an injected `BaseAudioContext`, an injected `Random` and an injected `Clock`.

## The clock and offline rendering (S1.6, S6.1)

`Clock` is `{ now(): number }`. In the page it is the context's `currentTime`. Every voice takes an absolute start time `at`, and a voice never reads the clock itself. The conductor and the ambience have a `pump(until)` that schedules everything that starts before `until` and remembers where they stopped. In the page, `Sfx` calls `pump(now + 0.6)` every 150 ms from a timer. In an offline render, the script uses a `StepClock`: it steps the time in 50 ms ticks, fires the cues that are due at each step, calls `pump(step + 0.6)`, and only then calls `startRendering()`. Because every automation is absolute, the offline graph is the page's graph.

## Mixer (S1)

```
Mixer(ctx, random)
  sfx, music, ambience: GainNode            (the buses)
  musicDuck, ambienceDuck: GainNode         (the buses' duck stages; gain 1 or 0.5)
  master -> compressor -> shaper -> destination
  reverb: ConvolverNode(buffer = impulse(ctx, random, 2.5 s)) -> reverbReturn -> master
  sends: sfxSend (0.30), musicSend (0.22), ambienceSend (0.10) -> reverb
  pan(x01) -> StereoPannerNode (or a plain gain when the context has none)
  duck(at): music and ambience fall to 0.501 (-6 dB) with a 30 ms time constant, hold 1.5 s, return with a 250 ms constant
  setSound(on), setMusic(on): ramp master / music bus to 0 or the working level in 20 ms
```

The impulse: stereo, 2.5 s, `noise * exp(-t / 0.55)` with a one-pole low-pass whose cut-off falls from 6 kHz to 700 Hz along the tail (dark), with 6 ms of pre-delay. The safety stage is a `WaveShaperNode` with `y = 0.85 * tanh(x / 0.85)`: it is bounded, so no sample can pass 0.85 (-1.4 dBFS), and it is close to linear below 0.3. The compressor in front keeps it from working hard. Chrome applies make-up gain in `DynamicsCompressorNode`; the levels in the table were measured with it.

Overlapping ducks: the mixer keeps the time of the pending release. A new duck cancels that release (`cancelScheduledValues`), restarts the hold from its own time, and schedules a new release 1.5 s later. The depth is the same, so ducks do not stack.

## Ambience (S2)

Two beds start when the context is unlocked and the sound is on:

- room tone: looped brown noise, low-pass 180 Hz, level about -57 dBFS at the bus, a 0.03 Hz LFO moves it by ±20 percent;
- wind: looped pink noise, band-pass at 420 Hz (Q 0.9) with a 0.05 Hz LFO on the centre (±200 Hz) and a 0.037 Hz LFO on the level.

`planEvents(random, from, until, last?)` is pure: it draws a gap `10 + 15 * random()`, a kind that is not the last one, and a pan. The ambience keeps `nextAt` and the last kind, and `pump(until)` draws and plays events until `nextAt >= until`. The first event comes 4 to 10 s after the beds start. Event voices: `creak` (a sawtooth through a narrow band-pass whose centre glides, with a noise rub), `knock` (two or three wood taps, low), `drip` (a sine blip with a quick glide and a ring in the reverb), `curtain` (a slow band-passed noise swish), `settle` (a low sine fall and a soft noise thump).

## Music (S3)

`music.ts` is pure data and arithmetic.

```
type Scene = 'title' | 'planning' | 'night' | 'rewrite' | 'dawn' | 'loss'
interface Note { t: number; dur: number; midi: number; vel: number; voice: VoiceName; detune: number; pan: number }
compose(scene, bell, seed, options?: { safe?: boolean }): Note[]
phraseLength(scene): number     // 16 s for title and planning, 1 bell (the night's own clock) for night
```

**Tonal material.** Tonic D. Natural minor `[0,2,3,5,7,8,10]`, major `[0,2,4,5,7,9,11]`. The girl's motif is written as scale degrees of D minor with rhythm in seconds: `[4,2,3,1,0]` at `[0, 1.1, 2.0, 3.4, 5.2]` (A F G E D, in the music box register D4 to A5). At dawn the same degrees play in D major (the third degree is raised) and end on a D major chord. Seeds choose the octave, which notes are dropped from a fragment, the few-cents detune of each note (±9 cents), and the gaps.

**Scenes.**

- `title` (16 s phrase): a pad of two chords (Dm, then Bb) of detuned triangles through a low-pass, 8 s each with long fades; the motif once in full somewhere in the first half; a fragment of two or three notes in the second half; the rest silent. Motif notes cover less than 40 percent of the phrase.
- `planning` (16 s phrase): the pad one step quieter, and with probability from the seed a fragment of at most three notes. Velocities are at least 3 dB under the title's.
- `night` (one phrase per bell, composed when the bell is rung): the pulse (a sine at D1, 55 Hz-ish, a soft thump) at bell 1 and every bell after; strings (two detuned saws a fifth apart through a dark low-pass, slow attack) from bell 4, a note held about 2.4 s that follows a dark progression (Dm, Bb, Gm, A) by bell; a heartbeat (lub-dub, two soft low thumps 0.16 s apart) from bell 8; from bell 10 a high minor second shiver on the strings. Velocity and filter brightness rise with the bell. With `safe` at bell 8 or later the strings and the heartbeat are dropped, and the pulse is soft and on every other bell.
- `rewrite` (bell 6 of Night IV): a reversed swell (filtered noise and a D3 stack whose envelope rises 0.9 s and cuts at the peak, so it reads as reversed) and the detune bend.
- `dawn`: motif in D major on the music box, a D major pad swell, chimes from the old pentatonic run (D5 up), and four to six birds (fast glides between 2.6 and 5 kHz) over about 12 s.
- `loss`: a cluster (D3, Eb3, E3, Bb3 as a minor-second stack in sawtooth-and-triangle) with a low boom (sine fall from 70 to 28 Hz) 0.15 s after the cut, then a reversed swell (0.4 to 1.5 s) that cuts, then a thin ring (a 2.9 kHz and a 4.3 kHz sine, a 4 s decay) over silence.

**Conductor.** `Conductor` owns one gain per scene (a scene bus into the music bus). `setScene('title' | 'planning')` fades the old scene bus out over 1.2 s and starts phrases from the clock. `bell(n, { safe })` starts the night scene if it is not running and schedules `compose('night', n, seed ^ n)` at `now`. `rewrite(leadSeconds)`, `dawn()` and `loss()` are one-shots. `loss()` ramps every scene bus to 0 in 15 ms (dead stop) before it schedules the sting notes. A `pad` note is dropped when a pad of the same scene is still sounding with more than 0.9 s left, so that bells in fast succession do not stack the strings. The detune bend is one `ConstantSourceNode` connected to the `detune` of every music oscillator; `bend(cents, at)` moves its offset.

**Stingers.** The chimes, the birds, the capture's cluster, boom, swell and ring, and the rewrite's swell are not music: they play on the sfx bus (through one gain of the conductor), so the Music setting does not mute them and a capture is never silent. The scenes' own voices (music box, pad, strings, pulse, heartbeat, shiver) play on the music bus. `loss()` also cuts the reverb return for 0.12 s (`Mixer.blackout`), so that what rings in the room stops with the music; it comes back just before the hit. `loss()` silences every recent scene bus, including one that is already fading out.

**Instruments (the layer cake).**

- music box: a sine at f, a sine at 2f (0.35) and a short inharmonic sine at 5.4f (0.12) with a 10 ms click, a decay of 1.8 s, a slow wow LFO (0.5 Hz, ±5 cents) and the note's own detune; sent to the reverb.
- pad: two or three detuned triangles per pitch through a low-pass whose cut-off is 900 Hz, 6 s attack-and-release envelope;
- string: two detuned sawtooths through a low-pass (cut-off by tension, 450 to 1400 Hz) and a slight vibrato;
- pulse and heart: a sine thump (a fall from 2.2x to f in 80 ms) and a short filtered noise click.

## Effects (S4)

All voices take `(rig, at, options)`, where `rig = { ctx, mixer, noise, random }`. A layer is a function that creates its nodes and returns nothing. A voice calls its layers.

- **toll(bell, strength)**: transient: a 6 ms noise click through a band-pass at 3.2 kHz; body: five inharmonic sine partials (`TOLL_PARTIALS`) with partial decays (high partials die first), base `196 * 2^(cents/1200)` where the cents come from a fixed table per bell (-0.25 to +0.25 semitone), decay 2.4 to 3.4 s; tail: a convolver send of 0.45 and a low 98 Hz sine "hum" under the toll. The twelfth: strength 1.2 and a deeper partial.
- **paper (card pick-up)**: three noise bursts (30 to 70 ms) band-passed 1.4 to 5 kHz with a rising then falling envelope.
- **quill + thud (insert)**: a filtered noise scratch with a stuttering envelope for 0.22 s, a 60 ms pause, and a thud (sine 90 to 55 Hz, 120 ms, plus a 20 ms noise at 300 Hz).
- **wood tap (place)**: a 4 ms noise click at 1.8 kHz, a body of a sine fall from 420 to 210 Hz, and a short second resonance at 640 Hz; pan by x; pick-up uses a tap 2 semitones higher.
- **whoosh (ghost move)**: breathy noise through a band-pass whose centre moves 500 to 1400 Hz over 0.45 s, pan by x; the still ghost is 0.35 of the level (about -9 dB).
- **ink tone (line fires)**: a sine and its 2.76x partial, 0.35 s with a 3 ms attack, a tiny shimmer, pitch `INK_HZ[page]` (D minor pentatonic upward: D5, F5, G5, A5, C6, D6), pan by x of the ghost; tail through the reverb.
- **muffled (line shadowed)**: a sine at the page pitch an octave down through a low-pass at 600 Hz, 90 ms, with a quick cut; no send.
- **crackle (dawn burn)**: three to five very short noise ticks at random offsets, high-passed, quiet.
- **click**: a 12 ms noise tick band-passed at 2.4 kHz, a 40 Hz-free tiny body; subtle.
- **page turn**: a longer paper sweep (noise band-passed from 900 to 3500 Hz over 0.28 s) and a soft tick at its end.

## Settings (S5)

`Progress.musicMuted()` and `setMusicMuted()` use the key `mw.music` (`'0'` means off, absent means on, so a first visit has music). `createServices` has `setMusicMuted` and `onMusic`; `screens/dom.ts` has `musicButton`, the twin of `muteButton`. `Sfx` has `setMuted` (all sound) and `setMusicMuted`. The title, the level select and the play screen show the two buttons side by side.

## Wiring (S3.9, S4)

- `mountTitle` and `mountLevels` call `sfx.scene('title')`. The play screen calls `sfx.scene('planning')` and, on `Ring midnight`, `sfx.scene('night')`; `Back to planning` brings `planning` back.
- On each forward bell, the play screen asks `cues.ts` for `nightCues(run, cursor, names)`: the toll for the bell, one ghost sound per ghost (moved or still, pan from its x), one ink tone or muffled tone per fired or shadowed line (page and pan), the rewrite lead when the next bell writes a line, and the sting or dawn at the end. `bell(n, safe)` goes to the conductor. The girl is safe when no ghost is within `NEAR.girl` tiles.
- `Sfx.cue(cue)` plays a cue now. The offline script plays the same cues at its own times.
- Router `show` makes a page turn when it moves from a screen to another. A document-level click listener makes the button click. Card pick-up is the tray card's own button.

## Reduced motion (S4.10)

`Sfx` takes `reduced: () => boolean` from the services. `REDUCED_STING` is `10^(-7/20)` under reduced motion. The compressor flattens a loud sting by about half of what is taken off before it, so 7 dB in front gives about 4.6 dB at the output; the preview script renders the capture alone both ways and fails when the difference is under 3 dB. It scales the capture's cluster and boom and the rewrite's bend. Nothing else changes; sound still plays.

## Measuring (S6)

`scripts/audio-preview.mjs` starts a Vite dev server on `scripts/audio-preview/`, opens it in Chromium, and calls `renderClip(name)` for each clip. The page entry builds an `OfflineAudioContext` (2 channels, 44.1 kHz, `seconds * rate` frames), a `Sfx` on it with a `StepClock` and a fixed seed, runs the scenario by stepping, renders, and returns the interleaved samples as 16-bit PCM plus peak and RMS computed on the float samples. The Node side writes the WAV and prints the table.

| clip | what plays | RMS window |
|---|---|---|
| `title` | title scene for 20 s | the whole clip |
| `planning` | planning scene for 20 s | the whole clip |
| `night1-loss` | planning 2 s, ring, bells at the real replay pace until the girl is caught, sting, silence | `Ring midnight` to one second after the last bell |
| `night1-win` | planning 2 s, ring, twelve bells, dawn, burn, birds | the same window |
| `night4-rewrite` | planning 1 s, ring, the bells of Night IV with the rewrite at bell 6, to the end of the night | the whole clip |

The final table is in `tasks.md`, task 8.2.
