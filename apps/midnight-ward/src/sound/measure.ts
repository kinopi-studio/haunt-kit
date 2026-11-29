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
