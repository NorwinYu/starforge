import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from 'three';
import { Noise2 } from '../sim/terrain';

/**
 * Tileable detail textures for the ground, generated when the game loads: no image is downloaded and
 * nothing is stored on disk. Each texture carries a height in the red channel; the shaders turn that
 * into colour and into bumps.
 */
export interface GroundTextures {
  /** Wind-packed snow: long soft drifts. */
  snow: DataTexture;
  /** Broken rock: ridges and cracks. */
  rock: DataTexture;
  /** Blue ice: smooth plates with thin cracks. */
  ice: DataTexture;
  /** Fine grain, for sparkle and to break up the tiling. */
  grain: DataTexture;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function make(size: number, fill: (u: number, v: number) => number, fill2?: (u: number, v: number) => number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size;
      const v = (j + 0.5) / size;
      const value = Math.round(clamp01(fill(u, v)) * 255);
      const o = (j * size + i) * 4;
      data[o] = value;
      data[o + 1] = fill2 ? Math.round(clamp01(fill2(u, v)) * 255) : value;
      data[o + 2] = value;
      data[o + 3] = 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  /* Without this the ground blurs into a flat sheet the moment the eye is near the surface: seen along the ground, a texel is many times longer than it is wide. */
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Build the set for one battlefield. Takes a few hundredths of a second. */
export function createGroundTextures(seed: number): GroundTextures {
  const a = new Noise2(seed ^ 0x1b873593);
  const b = new Noise2(seed ^ 0x85ebca6b);
  const c = new Noise2(seed ^ 0xc2b2ae35);
  const size = 512;
  return {
    snow: make(size, (u, v) => {
      /* Drifts are stretched along the wind and bent by a slow warp, so they never line up into stripes. */
      const bend = b.fbm(u * 3, v * 3, 3, 3, 3);
      const drifts = a.fbm((u + bend * 0.11) * 4, (v + bend * 0.07) * 8, 5, 4, 8);
      const fine = c.fbm(u * 48, v * 48, 2, 48, 48);
      return 0.5 + drifts * 0.42 + fine * 0.08;
    }),
    /* Red is the surface with its cracks, green the same ridges without them. */
    rock: make(
      size,
      (u, v) => {
        const ridges = c.ridged(u * 4, v * 4, 5, 4, 4);
        const crack = 1 - smooth(0, 0.07, Math.abs(a.at(u * 8, v * 8, 8, 8)));
        return 0.22 + ridges * 0.72 - crack * 0.35;
      },
      (u, v) => 0.22 + c.ridged(u * 4, v * 4, 5, 4, 4) * 0.72,
    ),
    /* Red is the surface with its cracks, green the same plates without them. */
    ice: make(
      size,
      (u, v) => {
        const plates = b.fbm(u * 3, v * 3, 3, 3, 3);
        const crack = 1 - smooth(0, 0.05, Math.abs(c.at(u * 6, v * 6, 6, 6)));
        return 0.55 + plates * 0.28 - crack * 0.5;
      },
      (u, v) => 0.55 + b.fbm(u * 3, v * 3, 3, 3, 3) * 0.28,
    ),
    grain: make(256, (u, v) => 0.5 + c.at(u * 128, v * 128, 128, 128) * 0.5 + a.at(u * 64, v * 64, 64, 64) * 0.25),
  };
}
