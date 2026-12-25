import type { InputManager } from '../input/inputManager';
import type { AudioSystem } from '../audio/audioSystem';

/**
 * NEXORA game scripting API (Phase 7). Game creators write TypeScript against
 * this SDK; scripts are compiled by the project build, never eval'd or executed
 * from downloaded project files at runtime. The context exposes narrow,
 * documented capabilities instead of raw engine internals.
 */
export type Vec3 = [number, number, number];

export interface ScriptEntityHandle {
  readonly id: string;
  readonly name: string;
  getPosition(): Vec3;
  setPosition(position: Vec3): void;
  translate(dx: number, dy: number, dz: number): void;
  setVelocity(velocity: Vec3): void;
  getVelocity(): Vec3;
  applyImpulse(impulse: Vec3): void;
  setRotationY(radians: number): void;
}

export interface ScriptPhysicsApi {
  raycast(origin: Vec3, direction: Vec3, maxDistance: number, excludeSelf?: boolean): { bodyId: string | null; distance: number; point: Vec3 } | null;
}

export interface ScriptUiApi {
  /** Emit a named game event consumed by the game UI (score, health, toast...). */
  emit(type: string, payload?: Record<string, unknown>): void;
}

export interface ScriptContext {
  readonly entity: ScriptEntityHandle;
  readonly input: InputManager;
  readonly audio: AudioSystem;
  readonly physics: ScriptPhysicsApi;
  readonly ui: ScriptUiApi;
  /** Seconds since the simulation started. */
  readonly elapsed: number;
  /** True when this script runs its first fixed update. */
  readonly isFirstUpdate: boolean;
  log(message: string): void;
  /** One-shot timer helper, callbacks are cleared on script destroy. */
  after(seconds: number, callback: () => void): void;
}

export interface NexoraScript {
  readonly name: string;
  onCreate?(ctx: ScriptContext): void;
  onStart?(ctx: ScriptContext): void;
  onUpdate?(ctx: ScriptContext, dt: number): void;
  onFixedUpdate?(ctx: ScriptContext, dt: number): void;
  onCollision?(ctx: ScriptContext, otherEntityId: string | null, started: boolean): void;
  onDestroy?(ctx: ScriptContext): void;
}

export function defineScript(script: NexoraScript): NexoraScript {
  return script;
}

export interface ScriptError {
  script: string;
  entityId: string;
  hook: string;
  message: string;
  at: number;
}

export interface ScriptMetrics {
  updateMs: number;
  fixedUpdateMs: number;
  calls: number;
  errors: number;
}

interface ScriptTimer {
  remaining: number;
  cb: () => void;
}

interface Registration {
  entityId: string;
  script: NexoraScript;
  ctx: ScriptContext;
  firstFixed: boolean;
  errorCount: number;
  disabled: boolean;
}

const MAX_ERRORS_PER_SCRIPT = 5;

export class ScriptSystem {
  private regs: Registration[] = [];
  private started = false;
  /** Timers are kept outside the context object so scripts only see documented fields. */
  private readonly timers = new WeakMap<ScriptContext, ScriptTimer[]>();
  private elapsed = 0;
  readonly errors: ScriptError[] = [];
  metrics: ScriptMetrics = { updateMs: 0, fixedUpdateMs: 0, calls: 0, errors: 0 };

  constructor(private readonly clock: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())) {}

  /** Narrow context factory: only explicit capabilities are visible to scripts. */
  createContext(entity: ScriptEntityHandle, deps: { input: InputManager; audio: AudioSystem; physics: ScriptPhysicsApi; ui: ScriptUiApi; log?: (msg: string) => void; at?: number }): ScriptContext {
    const timers: ScriptTimer[] = [];
    const ctx: ScriptContext = {
      entity,
      input: deps.input,
      audio: deps.audio,
      physics: deps.physics,
      ui: deps.ui,
      elapsed: 0,
      isFirstUpdate: false,
      log: (message: string) => deps.log?.(`[${entity.name}] ${message}`),
      after: (seconds, cb) => {
        timers.push({ remaining: Math.max(0, seconds), cb });
      },
    };
    this.timers.set(ctx, timers);
    return ctx;
  }

  attach(entityId: string, script: NexoraScript, ctx: ScriptContext): void {
    const reg: Registration = { entityId, script, ctx, firstFixed: true, errorCount: 0, disabled: false };
    this.regs.push(reg);
    this.invoke(reg, 'onCreate', () => script.onCreate?.(this.wrapCtx(reg)));
  }

  private wrapCtx(reg: Registration): ScriptContext {
    const base = reg.ctx;
    const getElapsed = () => this.elapsed;
    return new Proxy(base, {
      get(target, prop, receiver) {
        if (prop === 'isFirstUpdate') return reg.firstFixed;
        if (prop === 'elapsed') return getElapsed();
        return Reflect.get(target, prop, receiver);
      },
    });
  }

  private invoke(reg: Registration, hook: string, fn: () => void): void {
    if (reg.disabled) return;
    try {
      fn();
    } catch (err) {
      reg.errorCount++;
      this.metrics.errors++;
      const message = err instanceof Error ? err.message : String(err);
      this.errors.push({ script: reg.script.name, entityId: reg.entityId, hook, message, at: this.clock() });
      if (this.errors.length > 100) this.errors.shift();
      reg.ctx.log?.(`[error:${hook}] ${message}`);
      if (reg.errorCount >= MAX_ERRORS_PER_SCRIPT) {
        reg.disabled = true;
        this.errors.push({ script: reg.script.name, entityId: reg.entityId, hook, message: `disabled after ${MAX_ERRORS_PER_SCRIPT} errors`, at: this.clock() });
      }
    }
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    for (const reg of this.regs) this.invoke(reg, 'onStart', () => reg.script.onStart?.(this.wrapCtx(reg)));
  }

  update(dt: number): void {
    this.elapsed += dt;
    const t0 = this.clock();
    for (const reg of this.regs) {
      this.advanceTimers(reg, dt);
      this.invoke(reg, 'onUpdate', () => reg.script.onUpdate?.(this.wrapCtx(reg), dt));
      this.metrics.calls++;
    }
    this.metrics.updateMs = this.clock() - t0;
  }

  fixedUpdate(dt: number): void {
    const t0 = this.clock();
    for (const reg of this.regs) {
      this.invoke(reg, 'onFixedUpdate', () => reg.script.onFixedUpdate?.(this.wrapCtx(reg), dt));
      reg.firstFixed = false;
      this.metrics.calls++;
    }
    this.metrics.fixedUpdateMs = this.clock() - t0;
  }

  private advanceTimers(reg: Registration, dt: number): void {
    const timers = this.timers.get(reg.ctx);
    if (!timers || timers.length === 0) return;
    const due: Array<() => void> = [];
    for (const t of timers) {
      t.remaining -= dt;
      if (t.remaining <= 0) due.push(t.cb);
    }
    if (due.length > 0) {
      for (let i = timers.length - 1; i >= 0; i--) if (timers[i].remaining <= 0) timers.splice(i, 1);
      for (const cb of due) this.invoke(reg, 'timer', cb);
    }
  }

  dispatchCollision(aId: string, bId: string | null, started: boolean): void {
    for (const reg of this.regs) {
      if (reg.entityId !== aId) continue;
      this.invoke(reg, 'onCollision', () => reg.script.onCollision?.(this.wrapCtx(reg), bId, started));
    }
  }

  destroy(): void {
    for (const reg of this.regs) this.invoke(reg, 'onDestroy', () => reg.script.onDestroy?.(this.wrapCtx(reg)));
    for (const reg of this.regs) this.timers.delete(reg.ctx);
    this.regs = [];
    this.started = false;
  }

  get scriptNames(): string[] {
    return this.regs.map((r) => r.script.name);
  }
}
