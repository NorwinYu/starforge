import { UNIT_CRUISER, UNIT_DESTROYER, UNIT_FRIGATE } from '../sim/defs';

/**
 * Where each warship's engines are, in the model's own space: x to port, y up, z towards the bow, in
 * metres, and the radius of the nozzle's mouth. Read off the built models (tools/blender/units); the
 * unit test checks the table against the files, so a model that is rebuilt cannot leave the fire
 * hanging in the air.
 */
export const NOZZLES: Partial<Record<number, readonly (readonly [number, number, number, number])[]>> = {
  [UNIT_FRIGATE]: [
    [-2.6, 5.8, -44.8, 1.6],
    [0, 5.8, -44.8, 1.6],
    [2.6, 5.8, -44.8, 1.6],
  ],
  [UNIT_DESTROYER]: [
    [-6.6, 11.5, -90, 2.7],
    [-2.2, 11.5, -90, 2.7],
    [2.2, 11.5, -90, 2.7],
    [6.6, 11.5, -90, 2.7],
  ],
  [UNIT_CRUISER]: [
    [-9, 11, -205, 3.6],
    [0, 11, -205, 3.6],
    [9, 11, -205, 3.6],
    [-9, 21, -205, 3.6],
    [0, 21, -205, 3.6],
    [9, 21, -205, 3.6],
  ],
};

/** How long a plume burns, in radii of its nozzle. */
export const PLUME_LENGTH = 20;

/** How many plumes are drawn at once. */
export const FLAME_CAP = 512;
