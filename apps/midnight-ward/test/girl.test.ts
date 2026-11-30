import { describe, expect, it, vi } from 'vitest';
import { LEVELS, buildWorld } from '../src/levels';
import { project } from '../src/render/camera';
import { FloorLayer } from '../src/render/floor';
import { Scene, mapInfo } from '../src/render/scene';
import { GIRL_FLAME, drawChip, drawGirl, drawSalt, drawWisp } from '../src/render/sprites';
import { TAG_INK } from '../src/render/sprites';
import { AMBER, TEAL } from '../src/render/theme';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

const TEAL_RGBA = /127,\s*209,\s*199/;

/** Everything a drawing function set as a colour: fill, stroke and gradient stops. */
const colours = (calls: Call[]): string[] =>
  calls.flatMap((c) => (c[0] === 'set:fillStyle' || c[0] === 'set:strokeStyle' ? [String(c[1])] : c[0] === 'addColorStop' ? [String(c[2])] : []));

function sceneFor(level: (typeof LEVELS)[number], girlLabel: string | null = 'girl') {
  const world = buildWorld(level);
  const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
  const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
  scene.resize(600);
  scene.setWorld(world, { animate: false });
  if (girlLabel !== null) scene.setGirlLabel(girlLabel);
  const record = (at = 100): Call[] => {
    canvas.calls.length = 0;
    scene.draw(at);
    return [...canvas.calls];
  };
  return { scene, world, canvas, record };
}

describe('the girl on the board', () => {
  it('P2.1: on every level she is drawn as an upright figure and nothing lies in the bed of the floor texture', () => {
    const draw = vi.spyOn(FloorLayer.prototype, 'draw');
    try {
      for (const level of LEVELS) {
        const { world, record } = sceneFor(level);
        const girl = world.actors.find((a) => a.kind === 'girl')!;
        expect(girl.pos).toEqual(world.markers.bed![0]);
        draw.mockClear();
        const calls = record();
        expect(draw).toHaveBeenCalledTimes(1);
        // Nothing lies in the bed of the floor texture: the floor has no sleeper at all.
        expect(draw.mock.calls[0]![0], level.id).not.toHaveProperty('sleeper');
        // Her contact shadow and her sprite are drawn on the main canvas.
        expect(calls.some((c) => c[0] === 'ellipse'), level.id).toBe(true);
        expect(colours(calls), level.id).toContain(AMBER);
      }
    } finally {
      draw.mockRestore();
    }
  });

  it('P2.2: she holds a candle with an amber flame and glows amber, and uses no ghost teal', () => {
    const { ctx, calls } = fakeContext();
    drawGirl(ctx, 0.5);
    const used = colours(calls);
    expect(used).toContain(AMBER);
    expect(used.filter((c) => c.includes('rgba(242, 165, 65'))).not.toHaveLength(0);
    expect(used.some((c) => c === TEAL || TEAL_RGBA.test(c))).toBe(false);
    // The flame is an ellipse at the candle, on the right of her, above her waist.
    const flame = calls.filter((c) => c[0] === 'ellipse' && Math.abs((c[1] as number) - GIRL_FLAME.x) < 1e-9);
    expect(flame.length).toBeGreaterThanOrEqual(2);
    expect(GIRL_FLAME.y).toBeLessThan(-0.5);
  });

  it('P2.2: a wisp is teal, a pile of salt is neither, and the girl differs from both in colour and in shape', () => {
    const wisp = fakeContext();
    drawWisp(wisp.ctx, { time: 0, phase: 0, highlight: false });
    const salt = fakeContext();
    drawSalt(salt.ctx);
    const girl = fakeContext();
    drawGirl(girl.ctx, 0);
    expect(colours(wisp.calls).some((c) => TEAL_RGBA.test(c))).toBe(true);
    expect(colours(salt.calls)).not.toContain(AMBER);
    expect(colours(wisp.calls)).not.toContain(AMBER);
    // A person has a head: a full circle, which neither a wisp nor a pile of salt draws.
    const circles = (calls: Call[]) => calls.filter((c) => c[0] === 'arc' && c[4] === 0 && c[5] === Math.PI * 2);
    expect(circles(girl.calls).length).toBeGreaterThanOrEqual(1);
    expect(circles(wisp.calls)).toHaveLength(0);
    expect(circles(salt.calls)).toHaveLength(0);
  });

  it('P2.2: she stands taller than a wisp: the top of her head is higher than the top of a wisp', () => {
    const top = (calls: Call[]) => Math.min(...calls.filter((c) => c[0] === 'arc' || c[0] === 'ellipse').map((c) => (c[2] as number) - (c[0] === 'arc' ? (c[3] as number) : (c[4] as number))));
    const girl = fakeContext();
    drawGirl(girl.ctx, 0);
    // The wisp's body starts at y = -0.88 (its moveTo).
    const wisp = fakeContext();
    drawWisp(wisp.ctx, { time: 0, phase: 0, highlight: false });
    const wispTop = Math.min(...wisp.calls.filter((c) => c[0] === 'moveTo').map((c) => c[2] as number));
    expect(top(girl.calls)).toBeLessThan(wispTop);
  });

  it('P2.3: the label girl is drawn once on every level, and a ghost never gets it', () => {
    for (const level of LEVELS) {
      const { record, world } = sceneFor(level);
      const texts = record().filter((c) => c[0] === 'fillText').map((c) => c[1]);
      expect(texts.filter((t) => t === 'girl'), level.id).toHaveLength(1);
      expect(world.actors.filter((a) => a.kind !== 'girl').length).toBeGreaterThan(0);
    }
  });

  it('P2.3: the label stands under her feet, like the numerals under the ghosts, and sits beside them at every cursor', () => {
    const { scene, world, record } = sceneFor(LEVELS[1]!);
    scene.setNumerals({ girl: '', wisp: 'I', 'wisp-2': 'II' });
    for (const phase of ['plan', 'night', 'dawn', 'caught'] as const) {
      scene.setPhase(phase, 0);
      const text = record(5000).filter((c) => c[0] === 'fillText');
      // At dawn the ghosts have dissolved, and their numerals went with them (A10.2).
      expect(text.map((c) => c[1]).sort(), phase).toEqual(phase === 'dawn' ? ['girl'] : ['I', 'II', 'girl']);
      const girl = world.actors.find((a) => a.kind === 'girl')!;
      const feet = project(scene.camera, girl.pos.x + 0.5, girl.pos.y + 0.62, 0);
      const label = text.find((c) => c[1] === 'girl')!;
      expect(label[3] as number, phase).toBeGreaterThan(feet.Y);
      expect(Math.abs((label[2] as number) - feet.X), phase).toBeLessThan(1);
    }
  });

  it('P2.3: without a label nothing is written, and the name is ink on a paper tag with no outline', () => {
    const { record } = sceneFor(LEVELS[0]!, null);
    expect(record().some((c) => c[0] === 'fillText')).toBe(false);
    const { ctx, calls } = fakeContext();
    drawChip(ctx, { text: 'girl', X: 50, Y: 50, size: 11, tone: 'name' });
    expect(calls.some((c) => c[0] === 'stroke')).toBe(false);
    expect(calls.filter((c) => c[0] === 'set:fillStyle').map((c) => c[1])).toContain(TAG_INK);
    expect(calls.some((c) => c[0] === 'fillText' && c[1] === 'girl')).toBe(true);
  });

  it('P2.4: where there is a bed she stands on its tile, drawn after the floor that holds the bed', () => {
    for (const level of LEVELS) {
      const { world, record, scene } = sceneFor(level);
      const bed = world.markers.bed![0]!;
      const girl = world.actors.find((a) => a.kind === 'girl')!;
      expect(girl.pos, level.id).toEqual(bed);
      const calls = record();
      // A strip of the floor or of the back wall is a drawImage with a source and a destination rectangle (ten values).
      // The candle in her hand is drawn at the bed tile.
      const feet = project(scene.camera, bed.x + 0.5, bed.y + 0.62, 0);
      const move = calls.filter((c) => c[0] === 'translate' && Math.abs((c[1] as number) - feet.X) < 1 && Math.abs((c[2] as number) - feet.Y) < 1);
      // A candle on the map (Night V) draws images of its own after her, so the strips are looked for before her first transform.
      const hers = calls.findIndex((c) => c[0] === 'translate' && Math.abs((c[1] as number) - feet.X) < 1 && Math.abs((c[2] as number) - feet.Y) < 1);
      const lastStrip = calls.map((c, i) => (i < hers && c[0] === 'drawImage' && c.length === 10 ? 1 : 0)).lastIndexOf(1);
      const flame = calls.findIndex((c, i) => c[0] === 'set:fillStyle' && c[1] === AMBER && i > lastStrip);
      expect(lastStrip, level.id).toBeGreaterThan(0);
      expect(flame, level.id).toBeGreaterThan(lastStrip);
      expect(move.length, level.id).toBeGreaterThanOrEqual(1);
    }
  });
});
