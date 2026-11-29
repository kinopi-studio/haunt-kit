// The page that `node scripts/audio-preview.mjs` opens in Chromium. It renders a clip with an OfflineAudioContext and
// hands the samples back as 16-bit PCM in base64.
import { Sfx } from '../../apps/midnight-ward/src/audio';
import { StepClock } from '../../apps/midnight-ward/src/sound/clock';
import { toPcm16 } from '../../apps/midnight-ward/src/sound/measure';
import { SAMPLE_RATE, SEED, buildClip, runTimeline } from '../../apps/midnight-ward/src/preview/clips';
import type { ClipName } from '../../apps/midnight-ward/src/preview/clips';

export interface Rendered {
  name: ClipName;
  seconds: number;
  rate: number;
  channels: number;
  window: [number, number];
  bells: number | null;
  outcome: string | null;
  pcm: string;
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function renderClip(name: ClipName, options: { musicMuted?: boolean; reduced?: boolean } = {}): Promise<Rendered> {
  const clip = buildClip(name);
  const ctx = new OfflineAudioContext(2, Math.ceil(clip.seconds * SAMPLE_RATE), SAMPLE_RATE);
  const clock = new StepClock();
  const sfx = new Sfx(() => ctx, false, { timers: null, seed: SEED, clock, reduced: () => options.reduced === true, musicMuted: options.musicMuted === true });
  runTimeline(sfx, clock, clip);
  const buffer = await ctx.startRendering();
  const pcm = toPcm16([buffer.getChannelData(0), buffer.getChannelData(1)]);
  return {
    name,
    seconds: clip.seconds,
    rate: SAMPLE_RATE,
    channels: 2,
    window: clip.window,
    bells: clip.run?.bells ?? null,
    outcome: clip.run?.outcome ?? null,
    pcm: toBase64(new Uint8Array(pcm.buffer)),
  };
}

(window as unknown as { renderClip: typeof renderClip; ready: boolean }).renderClip = renderClip;
(window as unknown as { ready: boolean }).ready = true;
