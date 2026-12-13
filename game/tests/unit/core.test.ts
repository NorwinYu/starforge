import { describe, expect, it } from 'vitest';
import { ButtonEdges, EMPTY_INPUT, quantizeInput } from '../../src/engine/input';
import { Rng } from '../../src/engine/rng';
import { Recording, StateHasher } from '../../src/engine/replay';
import { DEFAULT_BINDINGS, bitsFor, rebind } from '../../src/engine/bindings';

describe('input', () => {
  it('quantizes the analogue parts and leaves the bits alone', () => {
    const q = quantizeInput({ ...EMPTY_INPUT, moveX: 0.123456, lookY: -1.00049, buttons: 5, mode: 'ship' });
    expect(q.moveX).toBe(0.123);
    expect(q.lookY).toBe(-1);
    expect(q.buttons).toBe(5);
    expect(q.mode).toBe('ship');
  });

  it('reports pressed, held and released', () => {
    const e = new ButtonEdges();
    e.update(0);
    e.update(1);
    expect(e.pressed(1)).toBe(true);
    e.update(1);
    expect(e.held(1)).toBe(true);
    expect(e.pressed(1)).toBe(false);
    e.update(0);
    expect(e.released(1)).toBe(true);
  });
});

describe('bindings', () => {
  it('gives a key to one action only within a mode', () => {
    const b = rebind(DEFAULT_BINDINGS, 'foot', 'scan', 'KeyE');
    expect(b.foot.scan).toBe('KeyE');
    expect(b.foot.interact).toBe('KeyR');
    /* The other modes are untouched. */
    expect(b.vehicle.exit).toBe('KeyE');
    expect(DEFAULT_BINDINGS.foot.interact).toBe('KeyE');
  });

  it('maps a code to the bits of one mode', () => {
    expect(bitsFor('foot', 'Mouse0')).toBe(1);
    expect(bitsFor('command', 'Mouse0')).toBe(1);
    expect(bitsFor('ship', 'KeyG')).toBe(128);
  });
});

describe('determinism', () => {
  it('gives the same sequence for the same seed', () => {
    const a = new Rng(7);
    const b = new Rng(7);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('records and replays frames exactly', () => {
    const rec = new Recording(4);
    const frames = [
      { ...EMPTY_INPUT, moveX: 0.5, buttons: 3 },
      { ...EMPTY_INPUT, lookY: -0.25, wheel: 2 },
      { ...EMPTY_INPUT, buttons: 1 },
    ];
    for (const f of frames) rec.push(quantizeInput(f));
    const back = Recording.fromJSON(JSON.parse(JSON.stringify(rec.toJSON())));
    expect(back.length).toBe(3);
    for (let i = 0; i < 3; i++) {
      const f = back.get(i);
      expect(f.moveX).toBe(frames[i]!.moveX);
      expect(f.lookY).toBe(frames[i]!.lookY);
      expect(f.wheel).toBe(frames[i]!.wheel);
      expect(f.buttons).toBe(frames[i]!.buttons);
    }
  });

  it('hashes equal states equally and different states differently', () => {
    const h1 = new StateHasher().num(1.234).vec({ x: 1, y: 2, z: 3 }).str('ok').value;
    const h2 = new StateHasher().num(1.234).vec({ x: 1, y: 2, z: 3 }).str('ok').value;
    /* The hash rounds to 1/1000, so the two inputs must differ by more than that. */
    const h3 = new StateHasher().num(1.235).vec({ x: 1, y: 2, z: 3 }).str('ok').value;
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});
