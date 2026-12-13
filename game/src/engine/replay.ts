import type { InputFrame } from './input';

const STRIDE = 6;

/** A recording is the seed-independent list of per-step inputs. Replaying it must reproduce the same simulation. */
export class Recording {
  private data: Float32Array;
  length = 0;

  constructor(capacity = 60 * 60) {
    this.data = new Float32Array(capacity * STRIDE);
  }

  push(f: InputFrame): void {
    if ((this.length + 1) * STRIDE > this.data.length) {
      const grown = new Float32Array(this.data.length * 2);
      grown.set(this.data);
      this.data = grown;
    }
    const o = this.length * STRIDE;
    this.data[o] = f.moveX;
    this.data[o + 1] = f.moveY;
    this.data[o + 2] = f.lookX;
    this.data[o + 3] = f.lookY;
    this.data[o + 4] = f.wheel;
    this.data[o + 5] = f.buttons;
    this.length++;
  }

  get(i: number): InputFrame {
    const o = i * STRIDE;
    const d = this.data;
    return { moveX: d[o]!, moveY: d[o + 1]!, lookX: d[o + 2]!, lookY: d[o + 3]!, wheel: d[o + 4]!, buttons: d[o + 5]! | 0, mode: 'foot' };
  }

  clear(): void {
    this.length = 0;
  }

  toJSON(): { version: 2; frames: number[] } {
    return { version: 2, frames: Array.from(this.data.subarray(0, this.length * STRIDE)) };
  }

  static fromJSON(j: { version: number; frames: number[] }): Recording {
    if (j.version !== 2) throw new Error('unsupported recording version ' + j.version);
    const r = new Recording(Math.max(1, j.frames.length / STRIDE));
    r.data.set(j.frames);
    r.length = j.frames.length / STRIDE;
    return r;
  }
}

/** FNV-1a over values rounded to 1/1000, so the hash is stable against print formatting but not against real divergence. */
export class StateHasher {
  private h = 0x811c9dc5;
  num(v: number): this {
    let x = Math.round(v * 1000) | 0;
    for (let i = 0; i < 4; i++) {
      this.h ^= x & 0xff;
      this.h = Math.imul(this.h, 0x01000193);
      x >>= 8;
    }
    return this;
  }
  vec(v: { x: number; y: number; z: number }): this {
    return this.num(v.x).num(v.y).num(v.z);
  }
  str(s: string): this {
    for (let i = 0; i < s.length; i++) {
      this.h ^= s.charCodeAt(i) & 0xff;
      this.h = Math.imul(this.h, 0x01000193);
    }
    return this;
  }
  get value(): number {
    return this.h >>> 0;
  }
}
