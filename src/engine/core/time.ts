/**
 * Deterministic frame/time simulation core.
 *
 * Pure logic, no DOM: the engine loop feeds it wall-clock time and gets
 * (a) clamped delta for visual interpolation-free rendering and (b) zero
 * or more fixed steps for simulation. Unit-testable without rAF.
 */
export interface TickResult {
  /** Real clamped delta for this frame, in seconds. */
  delta: number;
  /** Number of fixed simulation steps to run this frame. */
  steps: number;
  /** Simulated time, advanced by fixed steps only. */
  simTime: number;
  /** Monotonic frame counter. */
  frame: number;
}

export class Time {
  private accumulator = 0;
  private lastTime: number | null = null;
  private simTime = 0;
  private frame = 0;
  private readonly fixedStep: number;
  private readonly maxDelta: number;

  constructor(fixedStep = 1 / 60, maxDelta = 0.25) {
    this.fixedStep = fixedStep;
    this.maxDelta = maxDelta;
  }

  /** Feed the current wall-clock timestamp (seconds, any monotonic base). */
  tick(nowSeconds: number): TickResult {
    if (this.lastTime === null) {
      this.lastTime = nowSeconds;
      return { delta: 0, steps: 0, simTime: this.simTime, frame: this.frame++ };
    }
    const rawDelta = nowSeconds - this.lastTime;
    this.lastTime = nowSeconds;
    const delta = Math.min(Math.max(rawDelta, 0), this.maxDelta);
    this.accumulator += delta;
    let steps = 0;
    while (this.accumulator >= this.fixedStep && steps < 240) {
      this.accumulator -= this.fixedStep;
      this.simTime += this.fixedStep;
      steps++;
    }
    return { delta, steps, simTime: this.simTime, frame: this.frame++ };
  }

  /** Call on pause/resume boundaries to avoid a huge catch-up delta. */
  resetClock(): void {
    this.lastTime = null;
  }

  reset(): void {
    this.accumulator = 0;
    this.lastTime = null;
    this.simTime = 0;
    this.frame = 0;
  }

  get simulationTime(): number {
    return this.simTime;
  }

  get frameCount(): number {
    return this.frame;
  }

  get step(): number {
    return this.fixedStep;
  }
}
