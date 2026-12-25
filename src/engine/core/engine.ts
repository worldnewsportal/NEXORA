import { EventBus } from './eventBus';
import { Logger } from './logger';
import { resolveConfig, validateConfig } from './config';
import { StateMachine, createRafRunner, type EngineState, type FrameRunner } from './state';
import { Time } from './time';
import { ServiceRegistry } from './serviceRegistry';
import type { EngineConfig } from './config';
import type { EngineEvents } from './state';

export type { EngineConfig, EngineState, EngineEvents };

export interface EngineHooks {
  /** Called once after start, before the first frame. */
  onStart?: () => void;
  /** Called every frame: fixed simulation steps then render delta. */
  onTick?: (delta: number, steps: number, simTime: number, frame: number) => void;
  /** Called on pause/resume (visibility change or explicit). */
  onPauseStateChange?: (paused: boolean) => void;
  /** Called before dispose so systems can release resources. */
  onDispose?: () => void;
}

/**
 * Engine core: explicit lifecycle, single controlled frame loop,
 * delta clamping with fixed-step accumulator, visibility pause,
 * central error reporting, and deterministic disposal.
 */
export class Engine {
  private constructor(
    public readonly config: EngineConfig,
    public readonly bus: EventBus<EngineEvents>,
    public readonly log: Logger,
    private readonly runner: FrameRunner,
    private readonly stateMachine: StateMachine,
    public readonly services: ServiceRegistry,
    private readonly hooks: EngineHooks,
    private time: Time,
  ) {}

  /** Validated, defaulted creation. Throws on invalid config. */
  static create(config?: Partial<EngineConfig>, hooks?: EngineHooks, runner?: FrameRunner): Engine {
    const validation = validateConfig(config);
    if (!validation.valid) {
      throw new Error(`Invalid engine config: ${validation.errors.join('; ')}`);
    }
    const resolved = resolveConfig(config);
    const log = new Logger('engine', resolved.logLevel);
    log.setLevel(resolved.logLevel);
    const bus = new EventBus<EngineEvents>((error, type) => {
      log.error('Event handler threw', { eventType: String(type), error: String(error) });
    });
    const stateMachine = new StateMachine(bus);
    const services = new ServiceRegistry(log, bus as unknown as EventBus<Record<string, unknown>>);
    return new Engine(
      resolved,
      bus,
      log,
      runner ?? createRafRunner(),
      stateMachine,
      services,
      hooks ?? {},
      new Time(resolved.fixedStep, resolved.maxDelta),
    );
  }

  get state(): EngineState {
    return this.stateMachine.current;
  }

  get simulationTime(): number {
    return this.time.simulationTime;
  }

  get frameCount(): number {
    return this.time.frameCount;
  }

  private assertCan(to: EngineState): void {
    if (!this.stateMachine.can(to)) {
      const error = new Error(`Cannot transition engine from ${this.stateMachine.current} to ${to}`);
      this.bus.emit('engine:error', { source: 'lifecycle', error });
      throw error;
    }
  }

  start(): void {
    this.assertCan('running');
    this.stateMachine.transition('running');
    this.time.resetClock();
    this.installVisibilityHandling();
    this.hooks.onStart?.();
    this.log.info('Engine started', { renderer: this.config.renderer });
    this.cancelFrame = this.runner((now) => this.frame(now));
  }

  private cancelFrame: (() => void) | null = null;

  pause(): void {
    this.assertCan('paused');
    this.stateMachine.transition('paused');
    this.cancelFrame?.();
    this.cancelFrame = null;
    this.hooks.onPauseStateChange?.(true);
  }

  resume(): void {
    this.assertCan('running');
    this.stateMachine.transition('running');
    this.time.resetClock();
    this.hooks.onPauseStateChange?.(false);
    this.cancelFrame = this.runner((now) => this.frame(now));
  }

  stop(): void {
    this.assertCan('stopped');
    this.stateMachine.transition('stopped');
    this.cancelFrame?.();
    this.cancelFrame = null;
    this.time.reset();
  }

  dispose(): void {
    if (!this.stateMachine.can('disposed')) return;
    this.stateMachine.transition('disposed');
    this.cancelFrame?.();
    this.cancelFrame = null;
    this.hooks.onDispose?.();
    this.services.dispose();
    this.bus.dispose();
    this.log.info('Engine disposed');
  }

  private installVisibilityHandling(): void {
    if (typeof document === 'undefined' || !this.config.pauseOnHidden) return;
    this.visibilityHandler = () => {
      if (document.hidden) {
        if (this.state === 'running') this.pause();
      } else if (this.state === 'paused') {
        this.resume();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private visibilityHandler: (() => void) | null = null;

  /** Frame callback: never user code directly — hooks are wrapped and errors reported centrally. */
  private frame(now: number): void {
    if (this.state !== 'running') return;
    const result = this.time.tick(now);
    if (result.delta > 0 || result.steps > 0) {
      try {
        this.hooks.onTick?.(result.delta, result.steps, result.simTime, result.frame);
      } catch (error) {
        this.bus.emit('engine:error', { source: 'tick', error });
        this.log.error('Tick hook threw', { error: String(error) });
      }
      this.bus.emit('engine:frame', {
        delta: result.delta,
        steps: result.steps,
        simTime: result.simTime,
        frame: result.frame,
      });
    }
  }

  /** Test/engine utility: simulate one manual frame (used by headless tests and editors). */
  tickManual(nowSeconds: number): void {
    this.frame(nowSeconds);
  }
}
