import { describe, it, expect } from 'vitest';
import { EventBus } from '@/engine/core/eventBus';

interface TestEvents extends Record<string, unknown> {
  ping: { n: number };
  pong: string;
}

describe('EventBus', () => {
  it('delivers typed events to subscribers', () => {
    const bus = new EventBus<TestEvents>();
    const got: number[] = [];
    bus.on('ping', (p) => got.push(p.n));
    bus.emit('ping', { n: 1 });
    bus.emit('ping', { n: 2 });
    expect(got).toEqual([1, 2]);
  });

  it('unsubscribes safely and never calls after off', () => {
    const bus = new EventBus<TestEvents>();
    let calls = 0;
    const off = bus.on('ping', () => calls++);
    bus.emit('ping', { n: 1 });
    off();
    bus.emit('ping', { n: 2 });
    expect(calls).toBe(1);
  });

  it('isolates throwing handlers', () => {
    const handlerErrors: unknown[] = [];
    const bus = new EventBus<TestEvents>((error) => handlerErrors.push(error));
    let ok = false;
    bus.on('ping', () => {
      throw new Error('bad handler');
    });
    bus.on('ping', () => (ok = true));
    bus.emit('ping', { n: 1 });
    expect(ok).toBe(true);
    expect(handlerErrors.length).toBe(1);
  });

  it('dispose stops delivery and rejects new subscription', () => {
    const bus = new EventBus<TestEvents>();
    bus.dispose();
    expect(() => bus.on('ping', () => {})).toThrow(/disposed/);
    expect(() => bus.emit('ping', { n: 1 })).toThrow(/disposed/);
  });
});
