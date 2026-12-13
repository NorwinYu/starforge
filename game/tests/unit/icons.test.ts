import { describe, expect, it } from 'vitest';
import { BUILDING_DEFS, UNIT_DEFS } from '../../src/sim/defs';
import {
  KNOWLEDGE,
  RES_CITY,
  RES_KNOWLEDGE,
  RES_MINERAL,
  RES_POP,
  RES_POWER,
  RES_RARE,
  RES_SILO,
  RES_SKY,
  buildingIcon,
  unitIcon,
} from '../../src/ui/icons';

const PARAMS: Record<string, number> = { M: 2, L: 2, C: 6, Q: 4, A: 7, a: 7, h: 1, v: 1 };

/** Every point a drawing puts down, in the coordinates of the square it is drawn on. */
function pointsOf(d: string): number[] {
  const tokens = d.match(/[A-Za-z]|-?\d+(\.\d+)?/g) ?? [];
  const out: number[] = [];
  let cmd = '';
  for (let i = 0; i < tokens.length; ) {
    if (/[A-Za-z]/.test(tokens[i])) {
      cmd = tokens[i++];
      continue;
    }
    const p = tokens.slice(i, i + PARAMS[cmd]).map(Number);
    i += PARAMS[cmd];
    if (cmd === 'a' || cmd === 'h' || cmd === 'v') continue;
    out.push(...(cmd === 'A' ? [p[0], p[1], p[5], p[6]] : p));
  }
  return out;
}

describe('the drawings of the interface', () => {
  it('give every kind of building a drawing of its own', () => {
    const seen = new Set<string>();
    for (let kind = 0; kind < BUILDING_DEFS.length; kind++) {
      const ic = buildingIcon(kind);
      expect(ic.d.length).toBeGreaterThan(0);
      seen.add(ic.d + ic.f);
    }
    expect(seen.size).toBe(BUILDING_DEFS.length);
  });

  it('stay inside the square they are drawn on', () => {
    const all = [KNOWLEDGE, RES_CITY, RES_KNOWLEDGE, RES_MINERAL, RES_POP, RES_POWER, RES_RARE, RES_SILO, RES_SKY];
    for (let kind = 0; kind < BUILDING_DEFS.length; kind++) all.push(buildingIcon(kind));
    for (let kind = 0; kind < UNIT_DEFS.length; kind++) all.push(unitIcon(kind));
    for (const ic of all) {
      for (const v of pointsOf(ic.d).concat(pointsOf(ic.f))) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(24);
      }
    }
  });

  it('tell the classes of unit apart', () => {
    const classes = new Set<string>();
    for (let kind = 0; kind < UNIT_DEFS.length; kind++) classes.add(unitIcon(kind).d);
    /* Foot soldiers, vehicles, mechs, aircraft, ships in orbit and beasts. */
    expect(classes.size).toBe(6);
  });
});
