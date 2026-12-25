import type { EngineConfig } from './config';
import type { EventBus } from './eventBus';

/** Engine lifecycle state machine. */
export type EngineState = 'created' | 'running' | 'paused' | 'stopped' | 'disposed';

/** Events emitted by the engine core (typed on the engine bus). */
export interface EngineEvents extends Record<string, unknown> {
  'engine:state': { from: EngineState; to: EngineState };
  'engine:error': { source: string; error: unknown };
  'engine:frame': { delta: number; steps: number; simTime: number; frame: number };
}

export class StateMachine {
  private state: EngineState = 'created';
  private readonly allowed: Record<EngineState, EngineState[]> = {
    created: ['running', 'disposed'],
    running: ['paused', 'stopped', 'disposed'],
    paused: ['running', 'stopped', 'disposed'],
    stopped: ['running', 'disposed'],
    disposed: [],
  };

  constructor(private readonly bus?: EventBus<EngineEvents>) {}

  get current(): EngineState {
    return this.state;
  }

  can(to: EngineState): boolean {
    return this.allowed[this.state].includes(to);
  }

  transition(to: EngineState): EngineState {
    if (!this.can(to)) {
      throw new Error(`Invalid engine state transition: ${this.state} -> ${to}`);
    }
    const from = this.state;
    this.state = to;
    this.bus?.emit('engine:state', { from, to });
    return from;
  }
}

export type FrameRunner = (callback: (nowSeconds: number) => void) => () => void;

/** rAF-based frame runner (Web). Returns a cancel function. */
export function createRafRunner(): FrameRunner {
  return (callback) => {
    let handle = 0;
    let running = true;
    const loop = (ms: number) => {
      if (!running) return;
      callback(ms / 1000);
      handle = requestAnimationFrame(loop);
    };
    handle = requestAnimationFrame(loop);
    return () => {
      running = false;
      cancelAnimationFrame(handle);
    };
  };
}

export type { EngineConfig };
