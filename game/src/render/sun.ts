import { uniform } from 'three/tsl';
import { Vector3 } from 'three/webgpu';

/*
 * Where the star stands. The world turns it round the sky as the day goes (sim/weather.ts), so every
 * shader that is lit by the star reads one uniform instead of a constant, and the code that is not a
 * shader reads the same direction from `sunDir`.
 */

/** The direction of the star in the sets flown out of the air, and where the day starts from. */
export const SUN_DIR = new Vector3(0.62, 0.19, -0.69).normalize();
/** The star's direction in the picture, for shaders. */
export const SUN = uniform(SUN_DIR.clone());
/** The same direction, for code. */
export const sunDir = SUN_DIR.clone();
/** How much of the night the picture shows, 0 to 1: lamps and beacons burn brighter under it. */
export const NIGHT = uniform(0);
