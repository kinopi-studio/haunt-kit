// What the game asks the sound system to play. A cue is plain data: the play screen makes cues from a recorded night
// (and an offline render makes the same ones), and `Sfx.play` turns them into sound.

/** Where in a sound's own timeline a cue starts, in seconds after the moment it is played. */
export interface CueTime {
  at: number;
}

export type SoundCue =
  | ({ kind: 'bell'; bell: number; safe: boolean; music?: boolean } & CueTime)
  | ({ kind: 'ghost'; pan: number; moved: boolean } & CueTime)
  | ({ kind: 'ink'; page: number; pan: number } & CueTime)
  | ({ kind: 'shadowed'; page: number; pan: number } & CueTime)
  | ({ kind: 'rewrite'; lead: number } & CueTime)
  | ({ kind: 'sting' } & CueTime)
  | ({ kind: 'dawn' } & CueTime)
  | ({ kind: 'burn'; pan?: number } & CueTime)
  | ({ kind: 'snuff'; pan: number } & CueTime)
  | ({ kind: 'clock' } & CueTime)
  | ({ kind: 'step'; pan: number } & CueTime);
