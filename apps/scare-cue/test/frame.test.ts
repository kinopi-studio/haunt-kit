import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { runCheck } from '../src/check';
import { CARDS } from '../src/level';
import { monitorFrame, timecode } from '../src/monitor/frame';
import { freshRules, insertRule } from '../src/rules';
import type { Rules } from '../src/rules';
import { statusLine } from '../src/wording';

const rule = (id: string) => CARDS.find((c) => c.id === id)!.rule;
const withRules = (...entries: [string, number, string][]): Rules => {
  let rules = freshRules();
  for (const [actor, at, id] of entries) rules = insertRule(rules, actor, at, rule(id))!;
  return rules;
};
const unsafe = () => runCheck(freshRules()).footage.recording;
const safe = () => runCheck(withRules(['exit light', 0, 'exit-light-fix'], ['jump-scare', 0, 'jump-scare-fix'])).footage.recording;
const s1Only = () => runCheck(withRules(['jump-scare', 0, 'jump-scare-fix'])).footage.recording;

describe('monitor frame', () => {
  it('C5.1: the timecode is 20:00:00 plus 5 seconds per bell', () => {
    expect([0, 1, 2, 11, 12].map(timecode)).toEqual(['20:00:00', '20:00:05', '20:00:10', '20:00:55', '20:01:00']);
  });

  it('C5.1: the bell counter and the horizon are the recording\'s', () => {
    const frame = monitorFrame(safe(), 7, 'clear');
    expect([frame.bell, frame.horizon]).toEqual([7, 12]);
  });

  it('C5.2: the visitor, the previous tile and the trail follow the recording', () => {
    const rec = unsafe();
    const f0 = monitorFrame(rec, 0, 'footage');
    expect(f0.visitor).toEqual({ x: 1, y: 1 });
    expect(f0.previous).toEqual({ x: 1, y: 1 });
    expect(f0.trail).toEqual([{ x: 1, y: 1 }]);
    const last = monitorFrame(rec, rec.frames.length - 1, 'footage');
    const walk = rec.frames.map((f) => f.actors.find((a) => a.id === 'visitor')!.pos);
    expect(last.trail).toEqual(walk);
    expect(last.visitor).toEqual(walk.at(-1));
    expect(last.previous).toEqual(walk.at(-2));
  });

  it('C5.2: the props stand on their tiles of the map', () => {
    const f = monitorFrame(unsafe(), 0, 'standby');
    expect(f.jumpScare).toEqual({ x: 4, y: 1 });
    expect(f.fogMachine).toEqual({ x: 4, y: 5 });
    expect(f.exitLight).toEqual({ x: 6, y: 5 });
    expect([f.map.w, f.map.h]).toEqual([9, 7]);
  });

  it('C5.2: the jump-scare triggers on bell 2 of the default rules, with the visitor one step away', () => {
    const rec = unsafe();
    const f = monitorFrame(rec, 2, 'footage');
    expect(f.trigger).toBe(true);
    expect(f.jumpDistance).toBe(1);
    expect(f.violation).toEqual({ property: 'S2', short: 'no scare within reach' });
    expect(monitorFrame(rec, 1, 'footage').violation).toBeNull();
  });

  it('C5.2: fog and the exit light follow the items, and the S1 walk ends with fog on and the light off', () => {
    const rec = s1Only();
    const last = monitorFrame(rec, rec.frames.length - 1, 'footage');
    expect(last.fogOn).toBe(true);
    expect(last.lightOn).toBe(false);
    expect(last.violation?.property).toBe('S1');
    const first = monitorFrame(rec, 0, 'footage');
    expect([first.fogOn, first.lightOn]).toEqual([false, true]);
  });

  it('C5.2: a scare lands only when a visitor is within reach, and a sample walk of a safe check still scares', () => {
    const rec = safe();
    const frames = rec.frames.map((_, i) => monitorFrame(rec, i, 'clear'));
    expect(frames.some((f) => f.scared)).toBe(true);
    for (const f of frames) if (f.scared) expect(f.trigger && f.jumpDistance <= 2).toBe(true);
    expect(frames.every((f) => f.violation === null)).toBe(true);
  });

  it('C5.4: a cursor outside the recording is a RangeError', () => {
    const rec = unsafe();
    expect(() => monitorFrame(rec, -1, 'footage')).toThrow(RangeError);
    expect(() => monitorFrame(rec, rec.frames.length, 'footage')).toThrow(RangeError);
    expect(() => monitorFrame(rec, 0.5, 'footage')).toThrow(RangeError);
  });

  it('C5.4: a frame is a pure function of the recording and the cursor', () => {
    const rec = safe();
    const snapshot = JSON.stringify(rec);
    fc.assert(
      fc.property(fc.nat({ max: rec.frames.length - 1 }), (cursor) => {
        const a = monitorFrame(rec, cursor, 'clear');
        const b = monitorFrame(rec, cursor, 'clear');
        expect(a).toEqual(b);
        expect(a.trail).toHaveLength(cursor + 1);
        expect(JSON.stringify(rec)).toBe(snapshot);
      }),
    );
  });
});

describe('status line', () => {
  it('C5.7: bell 2 of the default rules says the jump-scare triggered with the visitor one step away and that S2 is broken', () => {
    const f = monitorFrame(unsafe(), 2, 'footage');
    expect(statusLine(f)).toBe('Bell 2 of 12. The jump-scare triggered with the visitor one step away. S2 is broken: no scare within reach.');
  });

  it('C5.7: the fog and the exit light are named when they change the picture', () => {
    const rec = s1Only();
    const text = statusLine(monitorFrame(rec, rec.frames.length - 1, 'footage'));
    expect(text).toContain('Bell 5 of 12.');
    expect(text).toContain('The fog is on.');
    expect(text).toContain('The exit light is off.');
    expect(text).toContain('S1 is broken: no fog in the dark.');
  });

  it('C5.7: standby, searching and the end of a safe sample walk have their own sentences', () => {
    const rec = safe();
    expect(statusLine(monitorFrame(rec, 0, 'standby'))).toBe('Standby. Press Check all visitor paths to watch the walks.');
    expect(statusLine(monitorFrame(rec, 0, 'searching'))).toBe('Checking every walk a visitor could take through the house.');
    expect(statusLine(monitorFrame(rec, 0, 'clear'))).toBe('Bell 0 of 12. The visitor stands at the entrance.');
    expect(statusLine(monitorFrame(rec, 12, 'clear'))).toContain('All paths clear. This was one of the walks that were checked.');
    expect(statusLine(monitorFrame(rec, 11, 'clear'))).not.toContain('All paths clear');
  });
});
