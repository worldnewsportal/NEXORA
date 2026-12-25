/**
 * Tiny deterministic finite-state machine + NPC behaviour helpers (Phase 7).
 * Kept deliberately simple and debuggable; not marketed as advanced AI.
 */
export interface FsmState<TState extends string, TContext> {
  enter?(ctx: TContext): void;
  update?(ctx: TContext, dt: number): TState | void;
  exit?(ctx: TContext): void;
}

export class StateMachine<TState extends string, TContext> {
  private currentState: TState;
  private timeInState = 0;
  private readonly transitions = new Map<TState, TState[]>();

  constructor(
    initial: TState,
    private readonly states: Record<TState, FsmState<TState, TContext>>,
    transitions?: Partial<Record<TState, TState[]>>,
  ) {
    this.currentState = initial;
    if (transitions) {
      for (const [from, to] of Object.entries(transitions) as Array<[TState, TState[]]>) {
        this.transitions.set(from, to);
      }
    }
  }

  get state(): TState {
    return this.currentState;
  }
  get elapsed(): number {
    return this.timeInState;
  }
  get history(): TState[] {
    return [...this.trail];
  }
  private trail: TState[] = [];

  canTransition(to: TState): boolean {
    if (to === this.currentState) return true;
    const allowed = this.transitions.get(this.currentState);
    return !allowed || allowed.includes(to);
  }

  transition(to: TState, ctx: TContext): boolean {
    if (!this.states[to] || !this.canTransition(to)) return false;
    if (to === this.currentState) return true;
    this.states[this.currentState]?.exit?.(ctx);
    this.currentState = to;
    this.timeInState = 0;
    this.trail.push(to);
    if (this.trail.length > 32) this.trail.shift();
    this.states[to]?.enter?.(ctx);
    return true;
  }

  start(ctx: TContext): void {
    this.states[this.currentState]?.enter?.(ctx);
  }

  update(ctx: TContext, dt: number): void {
    this.timeInState += dt;
    const next = this.states[this.currentState]?.update?.(ctx, dt);
    if (next && next !== this.currentState) this.transition(next, ctx);
  }
}

export type SentryState = 'patrol' | 'chase' | 'search';

export interface SentryBrainConfig {
  detectionRadius: number;
  loseRadius: number;
  waypointTolerance: number;
  speedPatrol: number;
  speedChase: number;
}

export interface SentryContext {
  position: { x: number; z: number };
  player: { x: number; z: number };
  waypoint: { x: number; z: number };
  nextWaypointIndex: number;
  waypointCount: number;
  path: Array<{ x: number; z: number }>;
  pathIndex: number;
  pathRefreshTimer: number;
  onRepath: () => void;
  lastSeen: { x: number; z: number } | null;
}

export const DEFAULT_SENTRY_CONFIG: SentryBrainConfig = {
  detectionRadius: 5.5,
  loseRadius: 8.5,
  waypointTolerance: 0.45,
  speedPatrol: 2.0,
  speedChase: 3.4,
};

export interface SentryBrain {
  readonly state: SentryState;
  readonly speed: number;
  update(ctx: SentryContext, dt: number): void;
  reset(ctx: SentryContext): void;
}

/** Patrol → chase → search FSM driven by simple distance perception. */
export function createSentryBrain(config: SentryBrainConfig = DEFAULT_SENTRY_CONFIG): SentryBrain {
  const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const fsm = new StateMachine<SentryState, SentryContext>(
    'patrol',
    {
      patrol: {
        update(ctx) {
          const dPlayer = dist(ctx.position, ctx.player);
          if (dPlayer <= config.detectionRadius) return 'chase';
          if (dist(ctx.position, ctx.waypoint) <= config.waypointTolerance) {
            ctx.nextWaypointIndex = (ctx.nextWaypointIndex + 1) % Math.max(1, ctx.waypointCount);
            ctx.path = [];
          }
        },
      },
      chase: {
        enter(ctx) {
          ctx.path = [];
          ctx.pathRefreshTimer = 0;
        },
        update(ctx) {
          const dPlayer = dist(ctx.position, ctx.player);
          if (dPlayer > config.loseRadius) return 'search';
        },
      },
      search: {
        enter() {
          // lastSeen is captured on exit from chase in runtime.
        },
        update(ctx) {
          const dPlayer = dist(ctx.position, ctx.player);
          if (dPlayer <= config.detectionRadius) return 'chase';
          if (ctx.lastSeen && dist(ctx.position, ctx.lastSeen) <= config.waypointTolerance) return 'patrol';
        },
      },
    },
    {
      patrol: ['chase'],
      chase: ['search'],
      search: ['chase', 'patrol'],
    },
  );

  const brain: SentryBrain = {
    get state() {
      return fsm.state;
    },
    get speed() {
      return fsm.state === 'chase' ? config.speedChase : fsm.state === 'patrol' ? config.speedPatrol : config.speedPatrol * 1.2;
    },
    update(ctx, dt) {
      fsm.update(ctx, dt);
    },
    reset(ctx) {
      ctx.path = [];
      ctx.lastSeen = null;
      ctx.pathIndex = 0;
      if (fsm.state !== 'patrol') fsm.transition('patrol', ctx);
    },
  };
  return brain;
}
