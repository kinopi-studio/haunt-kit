// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Sfx, TOLL_BASE_HZ, TOLL_PARTIALS, UNLOCK_EVENTS, installGestureUnlock } from '../src/audio';
import { MIX } from '../src/sound/mixer';
import { Progress, safeStorage } from '../src/storage';
import { FakeNode, fakeAudio, param } from './fixtures/fake-audio';

/** An Sfx on a fake context, with no timer. */
const rig = (options: Parameters<typeof fakeAudio>[0] = {}, muted = false) => {
  const made = fakeAudio(options);
  const sfx = new Sfx(made.factory, muted, { timers: null, seed: 1 });
  return { ...made, sfx };
};
/** The oscillators and sources made after `from` nodes (the beds of the ambience are made at unlock). */
const oscillators = (ctx: ReturnType<typeof fakeAudio>['ctx'], from = 0) => ctx.nodes.slice(from).filter((n) => n.kind === 'oscillator');
const sourcesOf = (ctx: ReturnType<typeof fakeAudio>['ctx'], from = 0) => ctx.nodes.slice(from).filter((n) => n.kind === 'source');
const hzOf = (ctx: ReturnType<typeof fakeAudio>['ctx'], from = 0) => oscillators(ctx, from).map((o) => param(o, 'frequency').value);
/** Everything a call schedules: the number of nodes made and the sources and oscillators started. */
const scheduled = (ctx: ReturnType<typeof fakeAudio>['ctx']) => ({ nodes: ctx.nodes.length, started: ctx.nodes.filter((n) => n.started !== null).length });

describe('Sfx', () => {
  it('M10.1: a bell tolls with the bell partials at the bell ratios, and the twelfth is louder', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    const before = ctx.nodes.length;
    sfx.toll(1, 1);
    const body = oscillators(ctx, before);
    const hz = body.map((o) => param(o, 'frequency').value);
    for (const [ratio] of TOLL_PARTIALS) expect(hz).toContain(TOLL_BASE_HZ * ratio);
    expect(body.every((o) => o.type === 'sine')).toBe(true);
    // Each partial is scheduled to start now and to stop, and the bell rings for seconds.
    expect(body.every((o) => o.started! >= 10.005 && o.stoppedAt! > o.started!)).toBe(true);
    expect(Math.max(...body.map((o) => o.stoppedAt!))).toBeGreaterThan(13);
    expect(() => sfx.toll(1.2, 12)).not.toThrow();
  });

  it('M10.1: the ink scratch is several bursts of noise, one after another', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    const before = ctx.nodes.length;
    sfx.scratch();
    const starts = sourcesOf(ctx, before).map((s) => s.started!);
    expect(starts.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...starts) - Math.min(...starts)).toBeGreaterThan(0.1);
  });

  it('M10.1: a button makes a click: a tick of noise and a short body', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    const before = ctx.nodes.length;
    sfx.click();
    expect(sourcesOf(ctx, before)).toHaveLength(1);
    expect(oscillators(ctx, before)).toHaveLength(1);
  });

  it('M10.1: the capture is a low boom that falls, a cluster with a minor second, and a high ring', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    const before = ctx.nodes.length;
    sfx.sting();
    const fall = ctx.nodes.slice(before).filter((n) => n.kind === 'oscillator' && param(n, 'frequency').events.some((e) => e.type === 'exp' && e.value < param(n, 'frequency').value));
    expect(fall.length).toBeGreaterThanOrEqual(1);
    const hz = hzOf(ctx, before);
    expect(hz.some((a) => hz.some((b) => Math.abs(b / a - Math.pow(2, 1 / 12)) < 0.002))).toBe(true);
    expect(Math.max(...hz)).toBeGreaterThan(2000);
  });

  it('M10.1: the dawn is the chimes of a pentatonic run, one after another, in D major', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    const before = ctx.nodes.length;
    sfx.chime();
    const notes = [587.33, 739.99, 880, 987.77, 1174.66];
    const hz = hzOf(ctx, before);
    for (const note of notes) expect(hz.some((h) => Math.abs(h - note) < 0.5), String(note)).toBe(true);
    const run = oscillators(ctx, before)
      .filter((o) => notes.some((n) => Math.abs(param(o, 'frequency').value - n) < 0.5))
      .map((o) => o.started!);
    expect(new Set(run).size).toBeGreaterThanOrEqual(5);
  });

  it('M10.1: every pitch is far below the limit of the sample rate, and the bell is not a melody from a song', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    sfx.toll(1, 12);
    sfx.sting();
    sfx.chime();
    sfx.insert();
    sfx.ink(5, 0);
    sfx.scene('title');
    sfx.pump(40);
    for (const f of hzOf(ctx)) expect(f).toBeLessThan(44100 / 2);
    for (const [r] of TOLL_PARTIALS) expect(TOLL_BASE_HZ * r).toBeGreaterThan(20);
  });

  it('M10.3: nothing is created or scheduled before unlock has been called from a gesture', () => {
    const { ctx, state, sfx } = rig();
    sfx.toll();
    sfx.scratch();
    sfx.click();
    sfx.sting();
    sfx.chime();
    sfx.place(0);
    sfx.ghost(0, true);
    sfx.ink(0, 0);
    sfx.page();
    expect(state.created).toBe(0);
    expect(ctx.nodes).toHaveLength(0);
    expect(sfx.ready).toBe(false);
  });

  it('M10.3: unlock creates the context once and wakes a suspended one', () => {
    const { ctx, state, sfx } = rig({ state: 'suspended' });
    sfx.unlock();
    sfx.unlock();
    expect(state.created).toBe(1);
    expect(ctx.resumed).toBe(2);
    expect(sfx.ready).toBe(true);
  });

  it('M10.3: without Web Audio, or when creating the context throws, every method does nothing and does not throw', () => {
    for (const factory of [() => null, () => { throw new Error('NotAllowedError'); }]) {
      const sfx = new Sfx(factory, false, { timers: null });
      expect(() => {
        sfx.unlock();
        sfx.toll();
        sfx.scratch();
        sfx.click();
        sfx.sting();
        sfx.chime();
        sfx.nightFalls();
        sfx.pickCard();
        sfx.insert();
        sfx.place(0.5, true);
        sfx.ghost(-0.5, false);
        sfx.ink(2, 0.2);
        sfx.shadowed(1, 0);
        sfx.burn();
        sfx.page();
        sfx.pump(5);
        sfx.setMuted(true);
        sfx.setMuted(false);
        sfx.setMusicMuted(true);
      }).not.toThrow();
      expect(sfx.ready).toBe(false);
    }
  });

  it('S5.4 - without Web Audio the music, the ambience, the cues and the pump do nothing and do not throw', () => {
    for (const factory of [() => null, () => { throw new Error('NotAllowedError'); }]) {
      const sfx = new Sfx(factory, false, { timers: null });
      expect(() => {
        sfx.scene('title');
        sfx.unlock();
        sfx.scene('planning');
        sfx.scene('night');
        sfx.bell(4, false);
        sfx.bell(12, true, 3, false);
        sfx.rewrite(0.5);
        sfx.dawn();
        sfx.sting();
        sfx.play({ kind: 'ink', at: 0, page: 1, pan: 0 });
        sfx.play({ kind: 'burn', at: 0 });
        sfx.play({ kind: 'rewrite', at: 0, lead: 0.5 });
        sfx.pump();
        sfx.pump(10);
        sfx.nightFalls();
        sfx.dispose();
      }).not.toThrow();
      expect(sfx.ready).toBe(false);
      expect(sfx.mixer).toBeNull();
      expect(sfx.conductor).toBeNull();
    }
  });

  it('M10.3: a failed attempt is not repeated on every click', () => {
    let tries = 0;
    const sfx = new Sfx(() => {
      tries++;
      return null;
    });
    sfx.unlock();
    sfx.unlock();
    expect(tries).toBe(1);
  });

  it('M10.2: while muted nothing is scheduled and the master is 0, and unmuting brings the sound back', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    sfx.setMuted(true);
    expect(sfx.muted).toBe(true);
    const master = sfx.mixer!.master as unknown as FakeNode;
    expect(param(master, 'gain').valueAt(ctx.currentTime + 0.2)).toBeLessThan(0.001);
    const before = scheduled(ctx);
    sfx.toll();
    sfx.scratch();
    sfx.click();
    sfx.sting();
    sfx.chime();
    sfx.insert();
    expect(scheduled(ctx)).toEqual(before);
    sfx.setMuted(false);
    expect(param(master, 'gain').valueAt(ctx.currentTime + 0.2)).toBeCloseTo(MIX.master, 3);
    sfx.toll();
    expect(scheduled(ctx).started).toBeGreaterThan(before.started + 4);
  });

  it('M10.2: muted from the start, unlock creates the context but plays nothing', () => {
    const { ctx, state, sfx } = rig({}, true);
    sfx.unlock();
    const before = scheduled(ctx);
    sfx.toll();
    expect(state.created).toBe(1);
    expect(scheduled(ctx)).toEqual(before);
  });

  it('M10.2: the mute setting is kept in storage and read by the next visit', () => {
    const data = new Map<string, string>();
    const backing = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const first = new Progress(safeStorage(() => backing));
    const sfx = new Sfx(() => null, first.muted());
    expect(sfx.muted).toBe(false);
    sfx.setMuted(true);
    first.setMuted(sfx.muted);
    const later = new Sfx(() => null, new Progress(safeStorage(() => backing)).muted());
    expect(later.muted).toBe(true);
  });
});

describe('the audio graph', () => {
  it('P4.4: the master feeds a compressor, which feeds the safety stage, which feeds the destination', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    const mixer = sfx.mixer!;
    expect(ctx.ofKind('compressor')).toHaveLength(1);
    expect((mixer.master as unknown as FakeNode).outputs).toEqual([mixer.compressor]);
    expect((mixer.compressor as unknown as FakeNode).outputs).toEqual([mixer.safetyStage]);
    expect(ctx.into(ctx.destination)).toEqual([mixer.safetyStage as unknown as FakeNode]);
    expect(MIX.master).toBeLessThan(1);
  });

  it('P4.4: every voice reaches the destination, and only the safety stage connects to it', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    sfx.toll();
    sfx.toll(1.2, 12);
    sfx.scratch();
    sfx.click();
    sfx.sting();
    sfx.chime();
    sfx.insert();
    sfx.pickCard();
    sfx.place(-0.4);
    sfx.ghost(0.4, true);
    sfx.ink(1, 0);
    sfx.shadowed(1, 0);
    sfx.burn();
    sfx.page();
    expect(ctx.nodes.length).toBeGreaterThan(150);
    expect(ctx.into(ctx.destination)).toHaveLength(1);
    for (const node of ctx.nodes) {
      // The constant source of the detune bend feeds oscillator parameters, and has none to feed yet.
      if (node.kind === 'constant') continue;
      expect(ctx.reaches(node, ctx.destination), node.kind).toBe(true);
    }
  });
});

describe('the first gesture', () => {
  const gestureRig = () => {
    const made = fakeAudio({ state: 'suspended' });
    const sfx = new Sfx(made.factory, false, { timers: null });
    const stop = installGestureUnlock(document, sfx);
    return { ...made, sfx, stop };
  };

  it('P4.3: nothing is created before a gesture', () => {
    const { state, stop } = gestureRig();
    expect(state.created).toBe(0);
    stop();
  });

  it('P4.3: a press, a release, a click and a key press on the page each create the context, and it is made once', () => {
    for (const type of UNLOCK_EVENTS) {
      const { ctx, state, sfx, stop } = gestureRig();
      document.body.dispatchEvent(new Event(type, { bubbles: true }));
      expect(state.created, type).toBe(1);
      expect(sfx.ready, type).toBe(true);
      expect(ctx.resumed, type).toBe(1);
      stop();
    }
    expect([...UNLOCK_EVENTS].sort()).toEqual(['click', 'keydown', 'pointerdown', 'pointerup']);
  });

  it('P4.3: a later gesture resumes a context that the browser suspended again', () => {
    const { ctx, state, stop } = gestureRig();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(state.created).toBe(1);
    (ctx as unknown as { state: string }).state = 'running';
    document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
    expect(ctx.resumed).toBe(1);
    (ctx as unknown as { state: string }).state = 'suspended';
    document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
    expect(ctx.resumed).toBe(2);
    (ctx as unknown as { state: string }).state = 'interrupted';
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(ctx.resumed).toBe(3);
    expect(state.created).toBe(1);
    stop();
  });

  it('P4.3: a click on any element counts, even one that stops the event from bubbling', () => {
    const { state, stop } = gestureRig();
    const button = document.createElement('button');
    button.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.append(button);
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(state.created).toBe(1);
    button.remove();
    stop();
  });

  it('P4.3: after stop, a gesture does nothing, and a page without Web Audio does not throw', () => {
    const { state, stop } = gestureRig();
    stop();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(state.created).toBe(0);
    const none = new Sfx(() => null);
    const off = installGestureUnlock(document, none);
    expect(() => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))).not.toThrow();
    off();
  });
});
