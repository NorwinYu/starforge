export const SIM_HZ = 60;
export const DT = 1 / SIM_HZ;
const MAX_STEPS_PER_FRAME = 4;

export interface LoopHooks {
  step(): void;
  render(alpha: number, frameSeconds: number): void;
}

export interface LoopStats {
  simMs: number;
  renderMs: number;
  frameMs: number;
  steps: number;
  dropped: number;
}

/**
 * Fixed-step simulation with interpolated rendering. `timeScale` slows or freezes the whole simulation
 * (debug); gameplay slow motion is handled inside the simulation, per entity.
 */
export class Loop {
  paused = false;
  timeScale = 1;
  readonly stats: LoopStats = { simMs: 0, renderMs: 0, frameMs: 0, steps: 0, dropped: 0 };
  private acc = 0;
  private last = 0;
  private pendingSteps = 0;

  constructor(private readonly hooks: LoopHooks) {}

  /** Advance exactly n steps on the next frame even while paused (frame stepping). */
  stepOnce(n = 1): void {
    this.pendingSteps += n;
  }

  frame(nowMs: number): void {
    const frameSeconds = this.last === 0 ? DT : Math.min(0.25, (nowMs - this.last) / 1000);
    this.stats.frameMs = frameSeconds * 1000;
    this.last = nowMs;

    let steps = 0;
    if (this.paused) {
      steps = this.pendingSteps;
      this.pendingSteps = 0;
      this.acc = 0;
    } else {
      this.acc += frameSeconds * this.timeScale;
      steps = Math.floor(this.acc / DT);
      this.acc -= steps * DT;
      if (steps > MAX_STEPS_PER_FRAME) {
        this.stats.dropped += steps - MAX_STEPS_PER_FRAME;
        steps = MAX_STEPS_PER_FRAME;
        this.acc = 0;
      }
    }

    const t0 = performance.now();
    for (let i = 0; i < steps; i++) this.hooks.step();
    const t1 = performance.now();
    this.hooks.render(this.paused ? 1 : this.acc / DT, frameSeconds);
    const t2 = performance.now();
    this.stats.steps = steps;
    if (steps > 0) this.stats.simMs = (t1 - t0) / steps;
    this.stats.renderMs = t2 - t1;
  }
}
