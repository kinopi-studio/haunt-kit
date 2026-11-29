// A fake AudioContext for the sound tests. It records every node, every connection and every parameter automation, and it
// can tell the value a parameter has at a time. It makes no sound and has no dependencies.

interface ParamEvent {
  type: 'set' | 'linear' | 'exp' | 'target';
  time: number;
  value: number;
  k?: number;
}

export class FakeParam {
  events: ParamEvent[] = [];
  private base: number;
  constructor(
    readonly name: string,
    initial = 0,
    readonly owner: FakeNode | null = null,
  ) {
    this.base = initial;
  }

  get value(): number {
    return this.base;
  }
  set value(v: number) {
    this.base = v;
  }

  setValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'set', time, value });
    return this;
  }
  linearRampToValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'linear', time, value });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'exp', time, value });
    return this;
  }
  setTargetAtTime(value: number, time: number, k: number): this {
    this.events.push({ type: 'target', time, value, k });
    return this;
  }
  cancelScheduledValues(time: number): this {
    this.events = this.events.filter((e) => e.time < time);
    return this;
  }

  /** The value at a time, from the automation that was scheduled. */
  valueAt(t: number): number {
    const events = [...this.events].sort((a, b) => a.time - b.time);
    return evaluate(this.base, events, t);
  }

  /** The largest value this parameter is ever scheduled to (its base value when nothing is scheduled). */
  get peak(): number {
    return this.events.length === 0 ? this.base : Math.max(...this.events.map((e) => e.value));
  }
}

function evaluate(base: number, events: ParamEvent[], t: number): number {
  let v = base;
  let tv = -Infinity;
  let target: { start: number; from: number; to: number; k: number } | null = null;
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.time > t) {
      if (e.type === 'linear' && Number.isFinite(tv)) return v + (e.value - v) * ((t - tv) / (e.time - tv));
      if (e.type === 'exp' && Number.isFinite(tv)) {
        const a = Math.max(v, 1e-6);
        const b = Math.max(e.value, 1e-6);
        return a * Math.pow(b / a, (t - tv) / (e.time - tv));
      }
      break;
    }
    if (e.type === 'target') {
      const from: number = target ? target.to + (target.from - target.to) * Math.exp(-(e.time - target.start) / target.k) : v;
      target = { start: e.time, from, to: e.value, k: e.k! };
      v = from;
    } else {
      v = e.value;
      target = null;
    }
    tv = e.time;
  }
  return target ? target.to + (target.from - target.to) * Math.exp(-(t - target.start) / target.k) : v;
}

export class FakeNode {
  outputs: (FakeNode | FakeParam)[] = [];
  started: number | null = null;
  stoppedAt: number | null = null;
  [key: string]: unknown;
  constructor(
    readonly kind: string,
    readonly ctx: FakeContext,
  ) {}
  connect(to: FakeNode | FakeParam): FakeNode | FakeParam {
    this.outputs.push(to);
    return to;
  }
  disconnect(): void {
    this.outputs = [];
    this.ctx.disconnected.push(this);
  }
  start(when?: number, offset?: number, duration?: number): void {
    this.started = when ?? this.ctx.currentTime;
    this.startOffset = offset ?? 0;
    this.duration = duration ?? null;
  }
  stop(when?: number): void {
    this.stoppedAt = when ?? this.ctx.currentTime;
  }
}

export interface FakeAudioOptions {
  state?: AudioContextState;
  sampleRate?: number;
  /** Leave out the stereo panner, as an old browser would. */
  noPanner?: boolean;
}

export class FakeContext {
  currentTime = 10;
  sampleRate: number;
  state: string;
  destination: FakeNode;
  nodes: FakeNode[] = [];
  disconnected: FakeNode[] = [];
  resumed = 0;
  constructor(readonly options: FakeAudioOptions = {}) {
    this.sampleRate = options.sampleRate ?? 48000;
    this.state = options.state ?? 'running';
    this.destination = new FakeNode('destination', this);
    if (options.noPanner) (this as { createStereoPanner?: unknown }).createStereoPanner = undefined;
  }

  resume(): Promise<void> {
    this.resumed++;
    return Promise.resolve();
  }

  private make(kind: string, params: Record<string, number> = {}, extra: Record<string, unknown> = {}): FakeNode {
    const node = new FakeNode(kind, this);
    for (const [name, initial] of Object.entries(params)) node[name] = new FakeParam(name, initial, node);
    Object.assign(node, extra);
    this.nodes.push(node);
    return node;
  }

  createGain() {
    return this.make('gain', { gain: 1 }) as unknown as GainNode;
  }
  createOscillator() {
    return this.make('oscillator', { frequency: 440, detune: 0 }, { type: 'sine' }) as unknown as OscillatorNode;
  }
  createBiquadFilter() {
    return this.make('biquad', { frequency: 350, Q: 1, gain: 0, detune: 0 }, { type: 'lowpass' }) as unknown as BiquadFilterNode;
  }
  createDynamicsCompressor() {
    return this.make('compressor', { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }) as unknown as DynamicsCompressorNode;
  }
  createConvolver() {
    return this.make('convolver', {}, { buffer: null, normalize: true }) as unknown as ConvolverNode;
  }
  createWaveShaper() {
    return this.make('shaper', {}, { curve: null, oversample: 'none' }) as unknown as WaveShaperNode;
  }
  createStereoPanner() {
    return this.make('panner', { pan: 0 }) as unknown as StereoPannerNode;
  }
  createConstantSource() {
    return this.make('constant', { offset: 1 }) as unknown as ConstantSourceNode;
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c: number) => data[c]! } as unknown as AudioBuffer;
  }
  createBufferSource() {
    return this.make('source', { playbackRate: 1, detune: 0 }, { buffer: null, loop: false }) as unknown as AudioBufferSourceNode;
  }

  /** Every node of a kind, in creation order. */
  ofKind(kind: string): FakeNode[] {
    return this.nodes.filter((n) => n.kind === kind);
  }

  /** The nodes that connect directly to a node or a parameter. */
  into(target: FakeNode | FakeParam): FakeNode[] {
    return [this.destination, ...this.nodes].filter((n) => n.outputs.includes(target));
  }

  /** True when `from` reaches `to` through connections (a parameter counts as reaching its node). */
  reaches(from: FakeNode, to: FakeNode): boolean {
    const seen = new Set<unknown>();
    const walk = (n: FakeNode | FakeParam): boolean => {
      if (n === to) return true;
      if (seen.has(n)) return false;
      seen.add(n);
      if (n instanceof FakeParam) return n.owner ? walk(n.owner) : false;
      return n.outputs.some(walk);
    };
    return walk(from);
  }
}

/** A fake context and a factory for it. `created` counts how many contexts the code asked for. */
export function fakeAudio(options: FakeAudioOptions = {}) {
  const ctx = new FakeContext(options);
  const state = { created: 0 };
  return {
    ctx,
    asContext: ctx as unknown as AudioContext,
    state,
    factory: (): AudioContext => {
      state.created++;
      return ctx as unknown as AudioContext;
    },
  };
}

export const param = (node: unknown, name: string): FakeParam => (node as Record<string, FakeParam>)[name]!;
export const node = (n: unknown): FakeNode => n as FakeNode;
