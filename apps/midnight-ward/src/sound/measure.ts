// Measuring and writing audio: 16-bit PCM, WAV, peak and RMS in dBFS. Pure arithmetic, used by `scripts/audio-preview.mjs`.

/** 20 * log10(x), with silence as -Infinity. */
export const toDb = (x: number): number => (x <= 0 ? -Infinity : 20 * Math.log10(x));

/** Float channels (one array each, -1 to 1) to interleaved 16-bit PCM. Values beyond full scale are clipped. */
export function toPcm16(channels: readonly Float32Array[]): Int16Array {
  const frames = channels[0]?.length ?? 0;
  const pcm = new Int16Array(frames * channels.length);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels.length; c++) {
      const v = Math.max(-1, Math.min(1, channels[c]![i]!));
      pcm[i * channels.length + c] = Math.round(v < 0 ? v * 32768 : v * 32767);
    }
  }
  return pcm;
}

/** The peak, in dBFS, of 16-bit samples. */
export function peakDb(pcm: Int16Array): number {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]!));
  return toDb(peak / 32768);
}

/** The RMS, in dBFS, of the frames from `from` to `to` seconds (the whole clip by default), over every channel. */
export function rmsDb(pcm: Int16Array, rate: number, channels: number, from = 0, to = Infinity): number {
  const first = Math.max(0, Math.floor(from * rate)) * channels;
  const last = Math.min(pcm.length, Math.floor(to * rate) * channels);
  if (last <= first) return -Infinity;
  let sum = 0;
  for (let i = first; i < last; i++) {
    const v = pcm[i]! / 32768;
    sum += v * v;
  }
  return toDb(Math.sqrt(sum / (last - first)));
}

/** A WAV file (RIFF, PCM, 16 bit) of interleaved samples. */
export function encodeWav(pcm: Int16Array, rate: number, channels: number): Uint8Array {
  const bytes = pcm.length * 2;
  const out = new Uint8Array(44 + bytes);
  const view = new DataView(out.buffer);
  const text = (offset: number, s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, bytes, true);
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, pcm[i]!, true);
  return out;
}

// ---- what the preview script requires of a render ----

/** No clip may peak above this, in dBFS. */
export const PEAK_LIMIT_DB = -1;
/** A sting under reduced motion must come out at least this much softer, in dB. */
export const STING_SOFTER_DB = 3;

export interface LevelTarget {
  label: string;
  /** True when the RMS is measured over the night's window and not over the whole clip. */
  window: boolean;
  min: number;
  max: number;
}

/** The loudness targets, in dBFS RMS: the planning ambience, and the night with its tolls. */
export const LEVEL_TARGETS: Readonly<Record<string, LevelTarget>> = {
  planning: { label: 'RMS -40..-32', window: false, min: -40, max: -32 },
  'night1-loss': { label: 'night RMS -22..-16', window: true, min: -22, max: -16 },
  'night1-win': { label: 'night RMS -22..-16', window: true, min: -22, max: -16 },
  'night2-clock': { label: 'night RMS -22..-16', window: true, min: -22, max: -16 },
  'night3-snuff': { label: 'night RMS -22..-16', window: true, min: -22, max: -16 },
};

export interface ClipLevels {
  peak: number;
  rms: number;
  windowRms: number;
}

/** What is wrong with a render of a clip: a peak above the limit, a level outside its target, or silence. Empty when it is fine. */
export function judgeClip(name: string, levels: ClipLevels, targets: Readonly<Record<string, LevelTarget>> = LEVEL_TARGETS): string[] {
  const problems: string[] = [];
  const fmt = (x: number): string => (Number.isFinite(x) ? x.toFixed(1) : '-inf');
  if (!(levels.peak <= PEAK_LIMIT_DB)) problems.push(`${name}: peak ${fmt(levels.peak)} dBFS is above ${PEAK_LIMIT_DB} dBFS`);
  const target = targets[name];
  if (target) {
    const measured = target.window ? levels.windowRms : levels.rms;
    if (!(measured >= target.min && measured <= target.max)) problems.push(`${name}: ${target.label} is ${fmt(measured)} dBFS`);
  }
  if (!(levels.rms > -90)) problems.push(`${name}: the clip is silent`);
  return problems;
}

/** What is wrong with the reduced-motion sting: it is not at least 3 dB softer than the normal one, by peak or by RMS. */
export function judgeSting(normal: { peak: number; rms: number }, soft: { peak: number; rms: number }): string[] {
  const peak = soft.peak - normal.peak;
  const rms = soft.rms - normal.rms;
  if (peak <= -STING_SOFTER_DB && rms <= -STING_SOFTER_DB) return [];
  return [`reduced motion: the sting is only ${(-peak).toFixed(1)} dB (peak) and ${(-rms).toFixed(1)} dB (RMS) softer, not ${STING_SOFTER_DB} dB`];
}
