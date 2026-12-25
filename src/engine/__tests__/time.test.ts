import { describe, it, expect } from 'vitest';
import { Time } from '@/engine/core/time';

describe('Time (fixed-step accumulator)', () => {
  it('clamps huge deltas (background stall)', () => {
    const t = new Time(1 / 60, 0.25);
    t.tick(0);
    const r = t.tick(10); // 10 s stall
    expect(r.delta).toBe(0.25);
    expect(r.steps).toBe(Math.floor(0.25 / (1 / 60)));
  });

  it('accumulates fixed steps and leaves remainder', () => {
    const t = new Time(1 / 60, 1);
    t.tick(0);
    t.tick(1 / 60);
    const r = t.tick(3 / 60);
    expect(r.steps).toBe(2);
    expect(r.simTime).toBeCloseTo(3 / 60);
  });

  it('is deterministic for the same input sequence', () => {
    const run = () => {
      const t = new Time(1 / 60, 0.25);
      t.tick(0);
      for (let i = 1; i <= 600; i++) t.tick(i * 0.0167);
      return t.simulationTime;
    };
    expect(run()).toBe(run());
  });

  it('resetClock avoids catch-up spike after pause', () => {
    const t = new Time(1 / 60, 0.25);
    t.tick(0);
    t.tick(0.1);
    t.resetClock();
    const r = t.tick(50);
    expect(r.delta).toBe(0);
    expect(r.steps).toBe(0);
  });

  it('caps runaway step count', () => {
    const t = new Time(1 / 60, 1);
    t.tick(0);
    const r = t.tick(1);
    expect(r.steps).toBeLessThanOrEqual(240);
  });
});
