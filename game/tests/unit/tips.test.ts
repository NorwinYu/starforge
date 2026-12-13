import { describe, expect, it } from 'vitest';
import {
  BUILDING_MINE,
  BUILDING_REFINERY,
  BUILDING_SILO,
  GRID,
  MAX_BUILDINGS,
  TECH_ALLOY,
  TECH_COUNT,
  TECH_GRID,
  TECH_MARKSMAN,
  TECH_SILO,
  UNIT_DEFS,
  UNIT_SNIPER,
  UNIT_TANK,
} from '../../src/sim/defs';
import { L_ORE, Links, ORE_BONUS, SILO_CHARGE } from '../../src/sim/links';
import { Sim } from '../../src/sim/sim';
import { TECH_INFO, techEffect } from '../../src/sim/tech';
import { tipCard } from '../../src/ui/tips';

function step(sim: Sim, n = 1): void {
  for (let i = 0; i < n; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
}

/** The top left cell of an open stretch of ground, w by h cells, away from both bases. */
function open(sim: Sim, w: number, h: number): [number, number] {
  for (let cz = 90; cz < GRID - 90; cz += 3) {
    for (let cx = 90; cx < GRID - 90; cx += 3) {
      let clear = true;
      for (let z = cz; z < cz + h && clear; z++) for (let x = cx; x < cx + w && clear; x++) if (sim.grid.isBlockedCell(x, z)) clear = false;
      if (clear) return [cx, cz];
    }
  }
  throw new Error('no open ground');
}

/** A finished building put down where the test says. */
function put(sim: Sim, kind: number, cx: number, cz: number, team = 0): number {
  const k = (sim as unknown as { addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number }).addBuilding(kind, team, cx, cz, true);
  expect(k).toBeGreaterThanOrEqual(0);
  return k;
}

/** Buildings for the Links class alone. */
function source(list: [kind: number, team: number, cx: number, cz: number][]) {
  const s = {
    bHigh: list.length,
    bAlive: new Uint8Array(MAX_BUILDINGS),
    bKind: new Uint8Array(MAX_BUILDINGS),
    bTeam: new Uint8Array(MAX_BUILDINGS),
    bCx: new Int16Array(MAX_BUILDINGS),
    bCz: new Int16Array(MAX_BUILDINGS),
    bProgress: new Float32Array(MAX_BUILDINGS),
  };
  list.forEach(([kind, team, cx, cz], k) => {
    s.bAlive[k] = 1;
    s.bKind[k] = kind;
    s.bTeam[k] = team;
    s.bCx[k] = cx;
    s.bCz[k] = cz;
    s.bProgress[k] = 1;
  });
  return s;
}

describe('the card under the pointer', () => {
  it('forecasts the links of a building not yet placed, and is what the building then gets', () => {
    const links = new Links();
    const s = source([
      [BUILDING_MINE, 0, 100, 100],
      [BUILDING_REFINERY, 0, 105, 100],
    ]);
    links.ensure(s);
    const forecast = links.preview(s, BUILDING_MINE, 0, 108, 100);
    expect(forecast & L_ORE).toBe(L_ORE);
    expect(links.preview(s, BUILDING_MINE, 0, 130, 100)).toBe(0);
    expect(links.preview(s, BUILDING_MINE, 1, 108, 100)).toBe(0);
    expect(links.preview(s, BUILDING_REFINERY, 0, 100, 100) & L_ORE).toBe(0);
    /* Nothing was added to the field. */
    expect(s.bHigh).toBe(2);
    expect(links.flags[0]).toBe(L_ORE);
    /* Put the mine down there: it gains what the forecast said. */
    s.bHigh = 3;
    s.bAlive[2] = 1;
    s.bKind[2] = BUILDING_MINE;
    s.bTeam[2] = 0;
    s.bCx[2] = 108;
    s.bCz[2] = 100;
    s.bProgress[2] = 1;
    links.reset();
    links.ensure(s);
    expect(links.flags[2]).toBe(forecast);
  });

  it('tells what every technology does on the field, out of the numbers the simulation uses', () => {
    for (let id = 0; id < TECH_COUNT; id++) expect(techEffect(id).length, TECH_INFO[id].label).toBeGreaterThan(0);
    expect(techEffect(TECH_GRID)).toContain('15%');
    expect(techEffect(TECH_ALLOY)).toContain('50%');
    expect(techEffect(TECH_SILO)).toContain(String(SILO_CHARGE));
  });

  it('reads a building on the field as it is now', () => {
    const sim = new Sim(41, false);
    const [cx, cz] = open(sim, 30, 6);
    put(sim, BUILDING_REFINERY, cx + 5, cz);
    const mine = put(sim, BUILDING_MINE, cx, cz);
    step(sim, 2);
    const card = tipCard({ what: 'field', k: mine }, sim);
    expect(card).not.toBeNull();
    expect(card!.title).toBe('矿井');
    expect(card!.notes.some((n) => n.startsWith('已联动'))).toBe(true);
    const income = card!.rows.find((r) => r[0] === '收入');
    expect(income).toBeDefined();
    const plain = tipCard({ what: 'building', kind: BUILDING_MINE }, sim)!.rows.find((r) => r[0] === '收入')![1];
    expect(Number(income![1].replace('+', '').split(' ')[0])).toBeCloseTo(Number(plain.replace('+', '').split(' ')[0]) * (1 + ORE_BONUS), 5);
    /* The same card before the mine is finished, and after it is gone. */
    const going = put(sim, BUILDING_MINE, cx + 14, cz);
    sim.bProgress[going] = 0.4;
    expect(tipCard({ what: 'field', k: going }, sim)!.notes.some((n) => n.startsWith('建造中'))).toBe(true);
    sim.bAlive[going] = 0;
    expect(tipCard({ what: 'field', k: going }, sim)).toBeNull();
  });

  it('says what stands in the way of a building, a unit and a technology', () => {
    const sim = new Sim(42, false);
    expect(tipCard({ what: 'building', kind: BUILDING_SILO }, sim)!.locked).toContain(TECH_INFO[TECH_SILO].label);
    expect(tipCard({ what: 'unit', kind: UNIT_SNIPER }, sim)!.locked).toContain(TECH_INFO[TECH_MARKSMAN].label);
    const tank = tipCard({ what: 'unit', kind: UNIT_TANK }, sim)!;
    expect(tank.locked).toBe('');
    expect(tank.rows.find((r) => r[0] === '射程')![1]).toContain(String(UNIT_DEFS[UNIT_TANK].range));
    const grid = tipCard({ what: 'tech', id: TECH_GRID }, sim)!;
    expect(grid.locked).toContain('研习所');
    sim.tech[0][TECH_GRID] = 1;
    expect(tipCard({ what: 'tech', id: TECH_GRID }, sim)!.notes).toContain('已掌握');
  });
});
