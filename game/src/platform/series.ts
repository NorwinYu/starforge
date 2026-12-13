export interface Stat {
  mean: number;
  median: number;
  p95: number;
  p99: number;
  max: number;
}

/** Rolling window of samples with percentile summaries; sorting happens in a reused scratch buffer. */
export class Series {
  private readonly buf: Float64Array;
  private readonly sorted: Float64Array;
  private n = 0;
  private head = 0;
  readonly stat: Stat = { mean: 0, median: 0, p95: 0, p99: 0, max: 0 };

  constructor(readonly window = 4096) {
    this.buf = new Float64Array(window);
    this.sorted = new Float64Array(window);
  }

  get count(): number {
    return this.n;
  }

  push(v: number): void {
    this.buf[this.head] = v;
    this.head = (this.head + 1) % this.window;
    if (this.n < this.window) this.n++;
  }

  clear(): void {
    this.n = 0;
    this.head = 0;
  }

  summarise(): Stat {
    const n = this.n;
    const s = this.stat;
    if (n === 0) return s;
    const view = this.sorted.subarray(0, n);
    view.set(this.buf.subarray(0, n));
    view.sort();
    let sum = 0;
    for (let i = 0; i < n; i++) sum += view[i]!;
    const at = (q: number): number => view[Math.min(n - 1, Math.floor(q * n))]!;
    s.mean = round(sum / n);
    s.median = round(at(0.5));
    s.p95 = round(at(0.95));
    s.p99 = round(at(0.99));
    s.max = round(view[n - 1]!);
    return s;
  }
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}
