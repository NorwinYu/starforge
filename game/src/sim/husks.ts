/**
 * What a beast leaves behind when it dies: a husk, and now and then a relic. Plain typed arrays, like
 * everything else in the simulation, so that nothing is allocated while the battle runs.
 */
export const MAX_HUSKS = 96;

export class Husks {
  high = 0;
  readonly alive = new Uint8Array(MAX_HUSKS);
  readonly x = new Float32Array(MAX_HUSKS);
  readonly z = new Float32Array(MAX_HUSKS);
  /** 1 … 6, the tier of the beast it came from. */
  readonly tier = new Uint8Array(MAX_HUSKS);
  /** 1 when this is a relic of the old world rather than the remains of a beast. */
  readonly relic = new Uint8Array(MAX_HUSKS);
  private readonly free: number[] = [];

  add(x: number, z: number, tier: number, relic = 0): number {
    let i: number;
    if (this.free.length > 0) i = this.free.pop()!;
    else if (this.high < MAX_HUSKS) i = this.high++;
    else return -1;
    this.alive[i] = 1;
    this.x[i] = x;
    this.z[i] = z;
    this.tier[i] = tier;
    this.relic[i] = relic;
    return i;
  }

  remove(i: number): void {
    if (i < 0 || i >= this.high || this.alive[i] === 0) return;
    this.alive[i] = 0;
    this.free.push(i);
  }

  clear(): void {
    this.alive.fill(0);
    this.high = 0;
    this.free.length = 0;
  }

  pack(): number[][] {
    const rows: number[][] = [];
    for (let i = 0; i < this.high; i++) rows.push([this.alive[i], this.x[i], this.z[i], this.tier[i], this.relic[i]]);
    return rows;
  }

  unpack(rows: readonly number[][]): void {
    this.clear();
    if (rows.length > MAX_HUSKS) throw new Error('too many husks in the snapshot');
    this.high = rows.length;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      this.alive[i] = r[0];
      this.x[i] = r[1];
      this.z[i] = r[2];
      this.tier[i] = r[3];
      this.relic[i] = r[4];
      if (r[0] === 0) this.free.push(i);
    }
  }
}
