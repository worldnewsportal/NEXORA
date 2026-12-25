import { describe, expect, it } from 'vitest';
import {
  AudioSystem,
  createSentryBrain,
  createRapierWorld,
  DEFAULT_INPUT_BINDINGS,
  defineScript,
  InputManager,
  NavigationGrid,
  ScriptSystem,
  StateMachine,
  type NexoraScript,
  type ScriptEntityHandle,
  type Vec3,
} from '@/engine';
import { createPlayerScript, createSentryScript } from '@/samples/scripts';

// ---------------------------------------------------------------------------
// Physics (Rapier 3D WASM)
// ---------------------------------------------------------------------------

describe('RapierPhysicsWorld', () => {
  it('simulates gravity, resolves a box resting on static ground, and raycasts', async () => {
    const world = await createRapierWorld([0, -19.6, 0]);
    try {
      expect(world.ready).toBe(true);
      world.addBody({ id: 'ground', type: 'static', collider: 'box', halfExtents: [10, 0.25, 10], position: [0, 0, 0] });
      world.addBody({ id: 'crate', type: 'dynamic', collider: 'box', halfExtents: [0.5, 0.5, 0.5], position: [1, 4, 0], friction: 0.7, restitution: 0.05 });
      const start = world.getTransform('crate')!;
      expect(start.position[1]).toBeCloseTo(4, 3);
      expect(world.getLinearVelocity('crate')[1]).toBe(0);

      for (let i = 0; i < 240; i++) world.step(1 / 60);
      const settled = world.getTransform('crate')!;
      // Ground top = 0.25, half height = 0.5 => resting centre ~0.75.
      expect(settled.position[1]).toBeLessThan(1.2);
      expect(settled.position[1]).toBeGreaterThan(0.55);
      // Velocity should be nearly zero after settling.
      expect(Math.abs(world.getLinearVelocity('crate')[1])).toBeLessThan(0.5);

      const hit = world.raycast([1, 5, 0], [0, -1, 0], 20);
      expect(hit).not.toBeNull();
      expect(hit!.bodyId).toBe('crate');
      expect(hit!.distance).toBeGreaterThan(3);
      const groundHit = world.raycast([5, 5, 5], [0, -1, 0], 20);
      expect(groundHit?.bodyId).toBe('ground');
      expect(groundHit!.distance).toBeCloseTo(4.75, 1);

      // Excluding self lets an entity raycast downward from inside itself.
      const excluded = world.raycast([1, settled.position[1], 0], [0, -1, 0], 5, 'crate');
      expect(excluded?.bodyId ?? null).not.toBe('crate');
    } finally {
      world.dispose();
    }
    expect(world.ready).toBe(false);
  });

  it('reports sensor overlap collision events once and supports removal/impulse', async () => {
    const world = await createRapierWorld([0, -9.8, 0]);
    try {
      const events: Array<{ a: string | null; b: string | null; started: boolean }> = [];
      const off = world.onCollision((e) => events.push(e));
      world.addBody({ id: 'coin', type: 'static', collider: 'sphere', radius: 0.6, position: [0, 1, 0], sensor: true });
      world.addBody({ id: 'player', type: 'dynamic', collider: 'sphere', radius: 0.4, position: [0, 1.2, 0], friction: 0.2, restitution: 0 });
      world.addBody({ id: 'floor', type: 'static', collider: 'box', halfExtents: [5, 0.1, 5], position: [0, -1, 0] });
      let sawStart = false;
      for (let i = 0; i < 40 && !sawStart; i++) {
        world.step(1 / 60);
        sawStart = events.some((e) => e.started && ((e.a === 'coin' && e.b === 'player') || (e.a === 'player' && e.b === 'coin')));
      }
      expect(sawStart).toBe(true);
      off();
      const before = events.length;
      world.step(1 / 60);
      expect(events.length).toBe(before);

      world.setLinearVelocity('player', [0, 0, 0]);
      world.applyImpulse('player', [4, 0, 0]);
      world.step(1 / 60);
      expect(world.getLinearVelocity('player')[0]).toBeGreaterThan(0.5);

      expect(world.hasBody('coin')).toBe(true);
      world.removeBody('coin');
      expect(world.hasBody('coin')).toBe(false);
      expect(world.getTransform('coin')).toBeNull();
      expect(world.raycast([0, 10, 0], [0, -1, 0], 30)?.bodyId).toBe('player');
    } finally {
      world.dispose();
    }
  });
});

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

describe('NavigationGrid', () => {
  it('finds a path around an obstacle without cutting blocked corners', () => {
    // 7x7 grid; vertical wall at x=3 with a gap only at y=5.
    const blocked: Array<[number, number]> = [];
    for (let y = 0; y < 7; y++) if (y !== 5) blocked.push([3, y]);
    const grid = new NavigationGrid(7, 7, blocked, { cellSize: 1, originX: 0, originZ: 0, diagonals: true });
    expect(grid.isBlocked(3, 0)).toBe(true);
    expect(grid.isBlocked(7, 0)).toBe(true); // out of bounds counts as blocked

    const result = grid.findPath({ x: 0.5, z: 0.5 }, { x: 6.5, z: 0.5 });
    expect(result.reached).toBe(true);
    expect(result.points.length).toBeGreaterThan(0);
    expect(result.expanded).toBeGreaterThan(0);
    const last = result.points[result.points.length - 1];
    expect(last.x).toBeCloseTo(6.5, 5);
    expect(last.z).toBeCloseTo(0.5, 5);
    for (const p of result.points) {
      const [cx, cy] = grid.worldToCell(p.x, p.z);
      expect(grid.isBlocked(cx, cy)).toBe(false);
    }
    // The path must pass through the gap at y=5 (world z around 5.5).
    expect(result.points.some((p) => Math.abs(p.z - 5.5) < 0.001)).toBe(true);
    // No straight segment may pass through a blocked cell (corner cutting guard).
    for (let i = 1; i < result.points.length; i++) {
      const a = result.points[i - 1];
      const b = result.points[i];
      for (let k = 0; k <= 32; k++) {
        const t = k / 32;
        const [cx, cz] = grid.worldToCell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
        expect(grid.isBlocked(cx, cz)).toBe(false);
      }
    }
  });

  it('returns unreachable when fully walled off and supports nearestWalkable', () => {
    const blocked: Array<[number, number]> = [];
    for (let y = 0; y < 5; y++) blocked.push([2, y]);
    const grid = new NavigationGrid(5, 5, blocked);
    const res = grid.findPath({ x: 0.5, z: 0.5 }, { x: 4.5, z: 0.5 });
    expect(res.reached).toBe(false);
    expect(res.points).toEqual([]);

    expect(grid.nearestWalkable(2.5, 0.5)).toEqual([1, 0]);
    expect(grid.nearestWalkable(-10, -10, 2)).toBeNull();
    expect(grid.findPath({ x: 0.5, z: 0.5 }, { x: 0.5, z: 0.5 }).points).toHaveLength(1);
  });

  it('rejects invalid grid dimensions', () => {
    expect(() => new NavigationGrid(0, 5)).toThrow(/positive integers/);
    expect(() => new NavigationGrid(2.5, 5)).toThrow();
  });
});

// ---------------------------------------------------------------------------
// Behaviour FSM
// ---------------------------------------------------------------------------

describe('Sentry AI finite-state machine', () => {
  const makeCtx = (px: number, pz: number) => ({
    position: { x: 0, z: 0 },
    player: { x: px, z: pz },
    waypoint: { x: 4, z: 0 },
    nextWaypointIndex: 0,
    waypointCount: 4,
    path: [] as Array<{ x: number; z: number }>,
    pathIndex: 0,
    pathRefreshTimer: 0,
    onRepath: () => {},
    lastSeen: null as { x: number; z: number } | null,
  });

  it('patrol → chase → search → patrol with configured radii', () => {
    const brain = createSentryBrain();
    const ctx = makeCtx(20, 20);
    expect(brain.state).toBe('patrol');
    expect(brain.speed).toBe(2.0);

    // Reaching a waypoint advances the patrol index.
    ctx.waypoint = { x: 0.2, z: 0 };
    brain.update(ctx, 0.016);
    expect(ctx.nextWaypointIndex).toBe(1);
    expect(ctx.path).toEqual([]);

    // Player enters detection radius (5.5).
    ctx.player = { x: 3, z: 0 };
    brain.update(ctx, 0.016);
    expect(brain.state).toBe('chase');
    expect(brain.speed).toBe(3.4);

    // Player escapes lose radius (8.5) => search.
    ctx.player = { x: 20, z: 20 };
    brain.update(ctx, 0.016);
    expect(brain.state).toBe('search');

    // In search, reaching lastSeen returns to patrol.
    ctx.position = { x: 1, z: 1 };
    ctx.lastSeen = { x: 1, z: 1 };
    brain.update(ctx, 0.016);
    expect(brain.state).toBe('patrol');

    // Search can re-acquire the player.
    ctx.player = { x: 20, z: 20 };
    ctx.position = { x: 0, z: 0 };
    brain.update(ctx, 0.016); // patrol -> (player far) stays patrol
    ctx.player = { x: 1, z: 0 };
    brain.update(ctx, 0.016);
    expect(brain.state).toBe('chase');
    ctx.position = { x: 0, z: 0 };
    ctx.player = { x: 20, z: 20 };
    brain.update(ctx, 0.016);
    expect(brain.state).toBe('search');
    ctx.player = { x: 0.5, z: 0 };
    brain.update(ctx, 0.016);
    expect(brain.state).toBe('chase');
  });

  it('StateMachine enforces allowed transitions and tracks history', () => {
    interface C {
      log: string[];
    }
    type S = 'a' | 'b' | 'c';
    const fsm = new StateMachine<S, C>(
      'a',
      {
        a: {
          enter: (c) => c.log.push('enter a'),
          update: () => (Math.random() > 2 ? 'b' : undefined),
          exit: (c) => c.log.push('exit a'),
        },
        b: { enter: (c) => c.log.push('enter b') },
        c: { enter: (c) => c.log.push('enter c') },
      },
      { a: ['b'], b: ['c'], c: ['a'] },
    );
    const ctx = { log: [] as string[] };
    fsm.start(ctx);
    expect(fsm.state).toBe('a');
    expect(fsm.canTransition('c')).toBe(false);
    expect(fsm.transition('c', ctx)).toBe(false);
    expect(fsm.state).toBe('a');
    expect(fsm.transition('b', ctx)).toBe(true);
    expect(fsm.state).toBe('b');
    expect(fsm.elapsed).toBe(0);
    fsm.update(ctx, 0.5);
    expect(fsm.elapsed).toBeCloseTo(0.5, 6);
    expect(fsm.history).toEqual(['b']);
    expect(ctx.log).toEqual(['enter a', 'exit a', 'enter b']);
    expect(fsm.transition('b', ctx)).toBe(true); // self no-op
  });

  it('Sentry script follows the navigation path and reports states', () => {
    const grid = new NavigationGrid(16, 16, [], { cellSize: 1, originX: -8, originZ: -8 });
    let playerPos: Vec3 = [20, 0, 20];
    const states: string[] = [];
    let caught = 0;
    const script = createSentryScript({
      grid,
      waypoints: [
        { x: -4.5, z: -4.2 },
        { x: 4.4, z: -4.4 },
      ],
      getPlayerPosition: () => playerPos,
      onCaught: () => {
        caught++;
      },
      onState: (s) => states.push(s),
    });
    let sentryPos: Vec3 = [-4.5, 0, -4.2];
    const handle: ScriptEntityHandle = {
      id: 'sentry',
      name: 'Sentry',
      getPosition: () => [...sentryPos],
      setPosition: (p) => {
        sentryPos = [...p];
      },
      translate: () => {},
      setVelocity: () => {},
      getVelocity: () => [0, 0, 0],
      applyImpulse: () => {},
      setRotationY: () => {},
    };
    const scripts = new ScriptSystem(() => 0);
    const input = new InputManager({ bindings: DEFAULT_INPUT_BINDINGS });
    const ctx = scripts.createContext(handle, {
      input,
      audio: new AudioSystem(),
      physics: { raycast: () => null },
      ui: { emit: () => {} },
    });
    scripts.attach('sentry', script, ctx);
    scripts.start();
    for (let i = 0; i < 30; i++) scripts.update(0.1);
    expect(sentryPos[0]).not.toBeCloseTo(-4.5, 3); // moved from spawn along patrol path
    // Player appears close to the sentry => transition to chase, then catching fires.
    playerPos = [sentryPos[0] + 0.5, 0, sentryPos[2]];
    scripts.update(0.05);
    expect(states).toContain('chase');
    expect(caught).toBeGreaterThan(0);
    scripts.destroy();
  });
});

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

describe('InputManager', () => {
  it('maps keyboard actions, virtual buttons and touch axis with dead zone', () => {
    const input = new InputManager({ bindings: DEFAULT_INPUT_BINDINGS, deadZone: 0.2 });
    expect(input.axis()).toEqual({ x: 0, y: 0 });

    input.handleKeyDown('KeyW');
    expect(input.isDown('move.forward')).toBe(true);
    expect(input.wasPressed('move.forward')).toBe(true);
    expect(input.axis().y).toBeCloseTo(-1, 6);
    input.handleKeyDown('KeyW'); // repeat must not re-trigger wasPressed
    input.handleKeyUp('KeyW');
    input.handleKeyDown('KeyW');
    expect(input.wasPressed('move.forward')).toBe(true);
    input.endFrame();
    expect(input.wasPressed('move.forward')).toBe(false);
    expect(input.isDown('move.forward')).toBe(true);
    input.handleKeyUp('KeyW');
    expect(input.isDown('move.forward')).toBe(false);

    // Dead zone: 0.1 inside 0.2 => 0; 0.6 => (0.6 - 0.2) / 0.8 = 0.5.
    input.setVirtualAxis(0.1, 0.1);
    expect(input.axis()).toEqual({ x: 0, y: 0 });
    input.setVirtualAxis(0.6, -0.2);
    const a = input.axis();
    expect(a.x).toBeCloseTo(0.5, 6);
    expect(a.y).toBeCloseTo(0, 6);

    // Keyboard + touch combine and normalize to unit length.
    input.handleKeyDown('KeyD');
    input.handleKeyDown('ArrowDown');
    const diag = input.axis();
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 6);
    input.reset();

    // Virtual action buttons.
    input.pressVirtual('jump');
    expect(input.isDown('jump')).toBe(true);
    expect(input.wasPressed('jump')).toBe(true);
    input.endFrame();
    expect(input.wasPressed('jump')).toBe(false);
    expect(input.isDown('jump')).toBe(true);
    input.releaseVirtual('jump');
    expect(input.isDown('jump')).toBe(false);

    input.setVirtualLook(2, -2);
    expect(input.look()).toEqual({ x: 1, y: -1 });
    const snap = input.snapshot();
    expect(snap.actions.jump).toBe(false);
    input.dispose();
  });

  it('attaches DOM listeners and detaches via disposer', () => {
    const handlers = new Map<string, Set<(e: Event) => void>>();
    const target = {
      addEventListener(type: string, fn: (e: Event) => void) {
        if (!handlers.has(type)) handlers.set(type, new Set());
        handlers.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: (e: Event) => void) {
        handlers.get(type)?.delete(fn);
      },
    };
    const input = new InputManager({ bindings: DEFAULT_INPUT_BINDINGS });
    const detach = input.attach(target);
    expect(handlers.get('keydown')?.size).toBe(1);
    for (const fn of handlers.get('keydown') ?? []) fn({ code: 'Space', repeat: false } as unknown as Event);
    expect(input.isDown('jump')).toBe(true);
    for (const fn of handlers.get('keyup') ?? []) fn({ code: 'Space' } as unknown as Event);
    expect(input.isDown('jump')).toBe(false);
    detach();
    expect(handlers.get('keydown')?.size).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------

describe('AudioSystem', () => {
  it('is safe without Web Audio and clamps mixer values', async () => {
    const audio = new AudioSystem();
    expect(audio.status.available).toBe(false);
    expect(audio.status.unlocked).toBe(false);
    expect(await audio.unlock()).toBe(false);
    expect(() => audio.playTone({ frequency: 440 })).not.toThrow();
    expect(await audio.playBuffer(new ArrayBuffer(8))).toBeNull();
    audio.setVolume('master', 5);
    audio.setVolume('sfx', -2);
    audio.setMuted(true);
    expect(audio.status.masterVolume).toBe(1);
    expect(audio.status.sfxVolume).toBe(0);
    expect(audio.status.muted).toBe(true);
    audio.setListenerPosition([1, 2, 3]);
    audio.suspend();
    audio.resume();
    audio.dispose();
  });

  it('unlocks against a minimal injected AudioContext and tracks active sources', async () => {
    const targetCalls: number[] = [];
    const param = () => ({
      value: 0,
      setValueAtTime: (v: number) => targetCalls.push(v),
      exponentialRampToValueAtTime: () => {},
      setTargetAtTime: () => {},
    });
    const endedRef: { fn: (() => void) | null } = { fn: null };
    const gain = () => ({ gain: param(), connect: () => {}, disconnect: () => {} });
    const ctx = {
      state: 'suspended',
      currentTime: 0,
      destination: {},
      listener: { positionX: param(), positionY: param(), positionZ: param() },
      createGain: gain,
      createOscillator: () => ({
        type: 'sine',
        frequency: param(),
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: () => {},
        get onended() {
          return endedRef.fn;
        },
        set onended(fn: (() => void) | null) {
          endedRef.fn = fn;
        },
      }),
      resume: async () => {
        ctx.state = 'running';
      },
      suspend: async () => {
        ctx.state = 'suspended';
      },
      createBufferSource: () => ({
        buffer: null,
        loop: false,
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: () => {},
        onended: null,
      }),
      close: async () => {},
      decodeAudioData: async () => ({ duration: 0 }),
    };
    const audio = new AudioSystem(() => ctx as unknown as AudioContext);
    expect(audio.status.available).toBe(true);
    expect(await audio.unlock()).toBe(true);
    expect(audio.status.unlocked).toBe(true);
    audio.playTone({ frequency: 440, endFrequency: 880, duration: 0.1, volume: 0.3 });
    expect(audio.status.activeSources).toBe(1);
    endedRef.fn?.();
    expect(audio.status.activeSources).toBe(0);
    const src = await audio.playBuffer(new ArrayBuffer(8));
    expect(src).not.toBeNull();
    audio.suspend();
    expect(ctx.state).toBe('suspended');
    audio.resume();
    expect(ctx.state).toBe('running');
    audio.dispose();
  });
});

// ---------------------------------------------------------------------------
// Scripting (TypeScript SDK, compiled scripts only — no eval)
// ---------------------------------------------------------------------------

function makeEntityHandle(initial: Vec3 = [0, 0, 0]): ScriptEntityHandle & { pos: Vec3; vel: Vec3; yaw: number; impulses: Vec3[] } {
  const handle = {
    id: 'e1',
    name: 'Player',
    pos: initial,
    vel: [0, 0, 0] as Vec3,
    yaw: 0,
    impulses: [] as Vec3[],
    getPosition(): Vec3 {
      return [...handle.pos];
    },
    setPosition(p: Vec3) {
      handle.pos = [...p];
    },
    translate(dx: number, dy: number, dz: number) {
      handle.pos = [handle.pos[0] + dx, handle.pos[1] + dy, handle.pos[2] + dz];
    },
    setVelocity(v: Vec3) {
      handle.vel = [...v];
    },
    getVelocity(): Vec3 {
      return [...handle.vel];
    },
    applyImpulse(i: Vec3) {
      handle.impulses.push(i);
    },
    setRotationY(r: number) {
      handle.yaw = r;
    },
  };
  return handle;
}

function scriptHarness() {
  const scripts = new ScriptSystem(() => 0);
  const input = new InputManager({ bindings: DEFAULT_INPUT_BINDINGS });
  const audio = new AudioSystem();
  const log: string[] = [];
  const makeCtx = (handle: ScriptEntityHandle, rayHit = null as null | { bodyId: string | null; distance: number; point: Vec3 }) =>
    scripts.createContext(handle, {
      input,
      audio,
      physics: { raycast: () => rayHit },
      ui: { emit: (type) => log.push(`ui:${type}`) },
      log: (m) => log.push(m),
    });
  return { scripts, input, audio, log, makeCtx };
}

describe('ScriptSystem', () => {
  it('runs lifecycle hooks, exposes narrow context, timers and elapsed time', () => {
    const h = scriptHarness();
    const handle = makeEntityHandle();
    const calls: string[] = [];
    let seenKeys: string[] = [];
    const firstFixedFlags: boolean[] = [];
    const script: NexoraScript = defineScript({
      name: 'Demo',
      onCreate(ctx) {
        calls.push('create');
        seenKeys = Object.keys(ctx).sort();
        ctx.after(0.25, () => calls.push('timer'));
      },
      onStart: () => calls.push('start'),
      onUpdate(ctx) {
        calls.push(`update:${ctx.elapsed.toFixed(2)}`);
      },
      onFixedUpdate(ctx) {
        calls.push('fixed');
        firstFixedFlags.push(ctx.isFirstUpdate);
      },
      onCollision(_ctx, other, started) {
        calls.push(`collision:${other}:${started}`);
      },
      onDestroy: () => calls.push('destroy'),
    });
    const ctx = h.makeCtx(handle);
    h.scripts.attach('e1', script, ctx);
    expect(seenKeys).toEqual(['after', 'audio', 'elapsed', 'entity', 'input', 'isFirstUpdate', 'log', 'physics', 'ui']);
    expect(calls).toEqual(['create']);
    h.scripts.start();
    h.scripts.update(0.1);
    h.scripts.update(0.1);
    h.scripts.update(0.1);
    expect(calls).toContain('timer');
    h.scripts.fixedUpdate(1 / 60);
    h.scripts.fixedUpdate(1 / 60);
    expect(firstFixedFlags).toEqual([true, false]);
    h.scripts.dispatchCollision('e1', 'coin-0', true);
    h.scripts.dispatchCollision('other', 'e1', true);
    expect(calls.filter((c) => c.startsWith('collision'))).toEqual(['collision:coin-0:true']);
    expect(h.scripts.metrics.calls).toBe(5); // 3 update() + 2 fixedUpdate() passes
    expect(h.scripts.scriptNames).toEqual(['Demo']);
    h.scripts.destroy();
    expect(calls).toContain('destroy');
    expect(h.scripts.scriptNames).toEqual([]);
  });

  it('isolates errors and disables a script after five failures without stopping others', () => {
    const h = scriptHarness();
    const handle = makeEntityHandle();
    let healthy = 0;
    let badRuns = 0;
    const bad = defineScript({
      name: 'Bad',
      onUpdate() {
        badRuns++;
        throw new Error('boom');
      },
    });
    const good = defineScript({
      name: 'Good',
      onUpdate() {
        healthy++;
      },
    });
    h.scripts.attach('e1', bad, h.makeCtx(handle));
    h.scripts.attach('e2', good, h.makeCtx(makeEntityHandle()));
    h.scripts.start();
    for (let i = 0; i < 10; i++) h.scripts.update(0.1);
    expect(badRuns).toBe(5);
    expect(healthy).toBe(10);
    expect(h.scripts.errors.filter((e) => e.message === 'boom')).toHaveLength(5);
    expect(h.scripts.errors.some((e) => /disabled after 5 errors/.test(e.message))).toBe(true);
    const err = h.scripts.errors.find((e) => e.message === 'boom')!;
    expect(err.script).toBe('Bad');
    expect(err.entityId).toBe('e1');
    expect(err.hook).toBe('onUpdate');
  });

  it('PlayerController moves via mapped input, jumps only when grounded, and rotates to movement direction', () => {
    const h = scriptHarness();
    const handle = makeEntityHandle([0, 0.5, 0]);
    // Ground raycast hits 0.4 below.
    const ctx = h.makeCtx(handle, { bodyId: 'ground', distance: 0.4, point: [0, 0.1, 0] });
    h.scripts.attach('player', createPlayerScript(), ctx);
    h.scripts.start();
    h.input.handleKeyDown('KeyD');
    h.scripts.fixedUpdate(1 / 60);
    expect(handle.vel[0]).toBeGreaterThan(0);
    expect(handle.vel[0]).toBeLessThanOrEqual(4.4);
    expect(handle.yaw).toBeCloseTo(Math.PI / 2, 5);

    // Jump uses grounded state and a rising velocity; second press on cooldown is ignored.
    const vyBefore = handle.vel[1];
    void vyBefore;
    h.input.handleKeyDown('Space');
    h.scripts.fixedUpdate(1 / 60);
    expect(handle.vel[1]).toBeGreaterThan(5);
    const jumpVy = handle.vel[1];
    h.input.handleKeyUp('Space');
    h.input.handleKeyDown('Space');
    h.scripts.fixedUpdate(1 / 60);
    expect(handle.vel[1]).toBeLessThanOrEqual(jumpVy);

    // Sprint increases speed.
    h.input.reset();
    h.input.pressVirtual('sprint');
    h.input.handleKeyDown('KeyW');
    for (let i = 0; i < 120; i++) h.scripts.fixedUpdate(1 / 60);
    expect(handle.vel[2]).toBeLessThan(-5); // forward is -Z
    expect(handle.vel[2]).toBeGreaterThanOrEqual(-6.4 - 1e-6);

    // Fell out of the world => recovered to spawn.
    handle.pos = [0, -10, 0];
    h.scripts.fixedUpdate(1 / 60);
    expect(handle.pos).toEqual([0, 0.8, 3.6]);
    expect(handle.vel).toEqual([0, 0, 0]);
    h.scripts.destroy();
  });

  it('logs errors through the context logger and clears timers on destroy', () => {
    const h = scriptHarness();
    let fired = 0;
    const script = defineScript({
      name: 'Timer',
      onStart(ctx) {
        ctx.after(1, () => {
          fired++;
        });
      },
      onUpdate() {
        throw new Error('update failed');
      },
    });
    const ctx = h.makeCtx(makeEntityHandle());
    h.scripts.attach('e1', script, ctx);
    h.scripts.start();
    h.scripts.update(0.5);
    expect(fired).toBe(0);
    expect(h.log.some((l) => l.includes('[error:onUpdate] update failed'))).toBe(true);
    h.scripts.destroy();
    h.scripts.update(2);
    expect(fired).toBe(0);
  });
});
