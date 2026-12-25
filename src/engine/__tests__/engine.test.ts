import { describe, it, expect } from 'vitest';
import { Engine } from '@/engine/core/engine';

function makeRunner() {
  const callbacks: Array<(now: number) => void> = [];
  return {
    runner: (cb: (now: number) => void) => {
      callbacks.push(cb);
      return () => {
        callbacks.length = 0;
      };
    },
    fire: (now: number) => callbacks.forEach((cb) => cb(now)),
  };
}

describe('Engine lifecycle', () => {
  it('follows created -> running -> paused -> running -> stopped -> disposed', () => {
    const { runner } = makeRunner();
    const engine = Engine.create({}, {}, runner);
    expect(engine.state).toBe('created');
    engine.start();
    expect(engine.state).toBe('running');
    engine.pause();
    expect(engine.state).toBe('paused');
    engine.resume();
    expect(engine.state).toBe('running');
    engine.stop();
    expect(engine.state).toBe('stopped');
    engine.dispose();
    expect(engine.state).toBe('disposed');
  });

  it('rejects invalid transitions', () => {
    const { runner } = makeRunner();
    const engine = Engine.create({}, {}, runner);
    expect(() => engine.stop()).toThrow(/created/);
    engine.start();
    expect(() => engine.start()).toThrow(/running/);
    engine.dispose();
  });

  it('rejects invalid config at create', () => {
    expect(() => Engine.create({ maxDelta: 999 }, {}, makeRunner().runner)).toThrow(/maxDelta/);
    expect(() => Engine.create({ renderer: 'bogus' as never }, {}, makeRunner().runner)).toThrow(/renderer/);
  });

  it('does not tick while paused', () => {
    const { runner, fire } = makeRunner();
    let ticks = 0;
    const engine = Engine.create({}, { onTick: () => ticks++ }, runner);
    engine.start();
    fire(0);
    fire(0.5);
    expect(ticks).toBeGreaterThan(0);
    engine.pause();
    const before = ticks;
    fire(1);
    expect(ticks).toBe(before);
    engine.resume();
    fire(1.1); // anchor frame after resume carries no delta
    fire(1.5);
    expect(ticks).toBe(before + 1);
  });

  it('reports hook errors on the event bus without stopping the loop', () => {
    const { runner, fire } = makeRunner();
    const errors: unknown[] = [];
    const engine = Engine.create(
      {},
      {
        onTick: () => {
          throw new Error('tick boom');
        },
      },
      runner,
    );
    engine.bus.on('engine:error', ({ error }) => errors.push(error));
    engine.start();
    fire(0);
    fire(0.1);
    expect(errors.length).toBeGreaterThan(0);
    expect(engine.state).toBe('running');
  });

  it('is deterministic: same frame sequence gives same simulation time', () => {
    const run = () => {
      const { runner, fire } = makeRunner();
      let sim = 0;
      const engine = Engine.create({}, { onTick: (_d, _s, t) => (sim = t) }, runner);
      engine.start();
      for (let i = 1; i <= 120; i++) fire(i / 60);
      return sim;
    };
    expect(run()).toBe(run());
  });
});
