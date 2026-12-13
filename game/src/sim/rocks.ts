import { GRID, WELL_CX, WELL_CZ } from './defs';
import { Rng } from '../engine/rng';

/** A rock outcrop: a disc of blocked cells, in cells. */
export interface Rock {
  cx: number;
  cz: number;
  r: number;
}

/**
 * Rocks and wrecks: the same seed always gives the same map. The map has a generator of its own, so
 * rebuilding it while loading a save does not consume the battle's random numbers. The renderer draws
 * these as rock meshes and the terrain raises the ground under them, so one list serves all three.
 */
export function scatterRocks(seed: number): Rock[] {
  const rng = new Rng(seed ^ 0x9e3779b9);
  const out: Rock[] = [];
  for (let n = 0; n < 140; n++) {
    const cx = 8 + Math.floor(rng.next() * (GRID - 16));
    const cz = 8 + Math.floor(rng.next() * (GRID - 16));
    /* Keep the two bases and the ground between them clear enough to march across. */
    if (Math.hypot(cx - 60, cz - 60) < 46 || Math.hypot(cx - (GRID - 60), cz - (GRID - 60)) < 46) continue;
    /* And the ground around the main well, where the master of the first act stands. */
    if (Math.hypot(cx - WELL_CX, cz - WELL_CZ) < 14) continue;
    const r = 1 + Math.floor(rng.next() * 3);
    out.push({ cx, cz, r });
  }
  return out;
}
