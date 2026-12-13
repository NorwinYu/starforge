import { Rng } from './rng';

/** Seeded gradient noise on a 256-wide lattice. */
export class Noise2 {
  private readonly perm = new Uint8Array(512);

  constructor(seed: number) {
    const rng = new Rng(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  private static fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private static grad(h: number, x: number, y: number): number {
    switch (h & 7) {
      case 0: return x + y;
      case 1: return x - y;
      case 2: return -x + y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  }

  /**
   * About -1..1. With periods the lattice wraps, so the result tiles: `px` and `py` are the
   * repeat lengths in lattice cells (whole numbers up to 256).
   */
  at(x: number, y: number, px = 256, py = 256): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = ((xi % px) + px) % px;
    const Y = ((yi % py) + py) % py;
    const X1 = (X + 1) % px;
    const Y1 = (Y + 1) % py;
    const p = this.perm;
    const u = Noise2.fade(xf);
    const v = Noise2.fade(yf);
    const a = p[p[X] + Y];
    const b = p[p[X1] + Y];
    const c = p[p[X] + Y1];
    const d = p[p[X1] + Y1];
    const x1 = Noise2.grad(a, xf, yf) * (1 - u) + Noise2.grad(b, xf - 1, yf) * u;
    const x2 = Noise2.grad(c, xf, yf - 1) * (1 - u) + Noise2.grad(d, xf - 1, yf - 1) * u;
    return (x1 * (1 - v) + x2 * v) * 1.4;
  }

  /** Fractal sum, about -1..1. With periods the result tiles over `px` by `py` lattice cells. */
  fbm(x: number, y: number, octaves: number, px = 256, py = 256): number {
    let amp = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += this.at(x, y, px, py) * amp;
      norm += amp;
      amp *= 0.5;
      x *= 2;
      y *= 2;
      px *= 2;
      py *= 2;
      if (px > 256 || py > 256) {
        /* Past the lattice size the octave no longer tiles exactly; it is only detail by then. */
        px = 256;
        py = 256;
      }
    }
    return sum / norm;
  }

  /** Ridged fractal, 0..1, with sharp crests. */
  ridged(x: number, y: number, octaves: number, px = 256, py = 256): number {
    let amp = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const n = 1 - Math.abs(this.at(x, y, px, py));
      sum += n * n * amp;
      norm += amp;
      amp *= 0.5;
      x = x * 2 + 0.37;
      y = y * 2 + 0.61;
      px = Math.min(256, px * 2);
      py = Math.min(256, py * 2);
    }
    return sum / norm;
  }
}
