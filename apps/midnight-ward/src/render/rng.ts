// The seeded generator moved to the kit's paper layer (parchment-everywhere PE1), where Scare Cue and Spec Lint use it too. Nothing under `render/`
// may call `Math.random` or read the clock: this is the only source of "randomness" in the renderer.
export { hash2, mulberry32, seedOf } from 'haunt-kit';
