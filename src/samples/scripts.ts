import {
  createSentryBrain,
  defineScript,
  NavigationGrid,
  type NexoraScript,
  type ScriptContext,
  type Vec2,
  type Vec3,
} from '@/engine';

/**
 * Game scripts written directly in TypeScript against the NEXORA SDK.
 * These are compiled with the app bundle — project data never injects code.
 */

export function createPlayerScript(): NexoraScript {
  let grounded = false;
  let jumpCooldown = 0;
  return defineScript({
    name: 'PlayerController',
    onFixedUpdate(ctx: ScriptContext, dt: number) {
      jumpCooldown = Math.max(0, jumpCooldown - dt);
      const axis = ctx.input.axis();
      const pos = ctx.entity.getPosition();
      const vel = ctx.entity.getVelocity();
      const hit = ctx.physics.raycast([pos[0], pos[1], pos[2]], [0, -1, 0], 0.72, true);
      grounded = !!hit && hit.distance <= 0.62;
      const speed = ctx.input.isDown('sprint') ? 6.4 : 4.4;
      const targetVx = axis.x * speed;
      const targetVz = axis.y * speed;
      // Smooth acceleration on the horizontal plane.
      const vx = vel[0] + (targetVx - vel[0]) * Math.min(1, dt * 12);
      const vz = vel[2] + (targetVz - vel[2]) * Math.min(1, dt * 12);
      let vy = vel[1];
      if (ctx.input.wasPressed('jump') && grounded && jumpCooldown <= 0) {
        vy = 8.6;
        jumpCooldown = 0.28;
        ctx.audio.playTone({ frequency: 300, endFrequency: 640, duration: 0.16, type: 'triangle', volume: 0.16 });
        ctx.ui.emit('jump');
      }
      ctx.entity.setVelocity([vx, vy, vz]);
      if (Math.hypot(axis.x, axis.y) > 0.05) {
        ctx.entity.setRotationY(Math.atan2(axis.x, axis.y));
      }
      // Fell out of the arena (should not happen with walls, but recover safely).
      if (pos[1] < -6) {
        ctx.entity.setPosition([0, 0.8, 3.6]);
        ctx.entity.setVelocity([0, 0, 0]);
      }
    },
  });
}

export interface SentryScriptDeps {
  grid: NavigationGrid;
  waypoints: Vec2[];
  getPlayerPosition: () => Vec3;
  onCaught: (sentryPosition: Vec3) => void;
  /** Reports state changes (patrol/chase/search) for HUD diagnostics. */
  onState?: (state: string) => void;
}

/** Patrol → chase → search sentry using the navigation grid + FSM. */
export function createSentryScript(deps: SentryScriptDeps): NexoraScript {
  const brain = createSentryBrain();
  const state = {
    position: { x: 0, z: -4.2 },
    waypointIndex: 0,
    path: [] as Vec2[],
    pathIndex: 0,
    pathTimer: 0,
    lastSeen: null as Vec2 | null,
    waypoint: { x: 0, z: 0 },
    pathArray: [] as Vec2[],
  };

  const playerXZ = () => {
    const p = deps.getPlayerPosition();
    return { x: p[0], z: p[2] };
  };

  return defineScript({
    name: 'SentryAI',
    onCreate(ctx) {
      const p = ctx.entity.getPosition();
      state.position = { x: p[0], z: p[2] };
      state.waypoint = deps.waypoints[0] ?? { x: 0, z: 0 };
    },
    onUpdate(ctx, dt) {
      const player = playerXZ();
      const prevBrainState = brain.state;
      const target =
        brain.state === 'patrol'
          ? deps.waypoints[state.waypointIndex] ?? { x: 0, z: 0 }
          : brain.state === 'search'
            ? state.lastSeen ?? deps.waypoints[state.waypointIndex] ?? { x: 0, z: 0 }
            : player;
      state.waypoint = deps.waypoints[state.waypointIndex] ?? { x: 0, z: 0 };

      const brainCtx = {
        position: state.position,
        player,
        waypoint: state.waypoint,
        nextWaypointIndex: state.waypointIndex,
        waypointCount: deps.waypoints.length,
        path: state.path,
        pathIndex: 0,
        pathRefreshTimer: state.pathTimer,
        onRepath: () => {},
        lastSeen: state.lastSeen,
      };
      brain.update(brainCtx, dt);
      if (prevBrainState !== brain.state) deps.onState?.(brain.state);
      // Sync waypoint index advanced by the patrol state.
      state.waypointIndex = brainCtx.nextWaypointIndex;
      // Capture last seen location when losing the player.
      if (prevBrainState === 'chase' && brain.state === 'search') {
        state.lastSeen = { ...player };
        state.path = [];
        state.pathTimer = 0;
      }
      if (brain.state === 'patrol') {
        state.lastSeen = null;
      }

      state.pathTimer -= dt;
      if (state.path.length === 0 || state.pathTimer <= 0) {
        const goal = brain.state === 'search' ? state.lastSeen ?? state.waypoint : target;
        const result = deps.grid.findPath(state.position, goal);
        state.path = result.points;
        state.pathIndex = 0;
        state.pathTimer = brain.state === 'chase' ? 0.15 : 0.5;
      }

      // Follow the current path.
      while (state.pathIndex < state.path.length) {
        const next = state.path[state.pathIndex];
        const dx = next.x - state.position.x;
        const dz = next.z - state.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.12) {
          state.pathIndex++;
          continue;
        }
        const step = Math.min(d, brain.speed * dt);
        state.position.x += (dx / d) * step;
        state.position.z += (dz / d) * step;
        ctx.entity.setPosition([state.position.x, ctx.entity.getPosition()[1], state.position.z]);
        ctx.entity.setRotationY(Math.atan2(dx, dz));
        break;
      }

      const dPlayer = Math.hypot(player.x - state.position.x, player.z - state.position.z);
      if (dPlayer < 0.85) {
        deps.onCaught([state.position.x, ctx.entity.getPosition()[1], state.position.z]);
      }
    },
    onDestroy() {
      /* nothing to release */
    },
  });
}

/** Read-only source shown in the editor's Scripts panel (kept in sync manually with the factories above). */
export const SCRIPT_LIBRARY: Array<{ name: string; description: string; source: string }> = [
  {
    name: 'PlayerController',
    description: 'Movement from action-mapped input, grounded raycast, jump + sprint, arena respawn guard.',
    source: `export function createPlayerScript(): NexoraScript {
  let grounded = false;
  let jumpCooldown = 0;
  return defineScript({
    name: 'PlayerController',
    onFixedUpdate(ctx, dt) {
      jumpCooldown = Math.max(0, jumpCooldown - dt);
      const axis = ctx.input.axis();
      const pos = ctx.entity.getPosition();
      const vel = ctx.entity.getVelocity();
      const hit = ctx.physics.raycast(pos, [0, -1, 0], 0.72, true);
      grounded = !!hit && hit.distance <= 0.62;
      const speed = ctx.input.isDown('sprint') ? 6.4 : 4.4;
      const targetVx = axis.x * speed;
      const targetVz = axis.y * speed;
      const vx = vel[0] + (targetVx - vel[0]) * Math.min(1, dt * 12);
      const vz = vel[2] + (targetVz - vel[2]) * Math.min(1, dt * 12);
      let vy = vel[1];
      if (ctx.input.wasPressed('jump') && grounded && jumpCooldown <= 0) {
        vy = 8.6;
        jumpCooldown = 0.28;
        ctx.audio.playTone({ frequency: 300, endFrequency: 640, duration: 0.16, type: 'triangle' });
        ctx.ui.emit('jump');
      }
      ctx.entity.setVelocity([vx, vy, vz]);
      if (Math.hypot(axis.x, axis.y) > 0.05) ctx.entity.setRotationY(Math.atan2(axis.x, axis.y));
    },
  });
}`,
  },
  {
    name: 'SentryAI',
    description: 'Navigation-grid path following with a patrol → chase → search finite-state machine.',
    source: `export function createSentryScript(deps: SentryScriptDeps): NexoraScript {
  const brain = createSentryBrain();
  // state: waypointIndex, path, pathIndex, pathTimer, lastSeen
  return defineScript({
    name: 'SentryAI',
    onCreate(ctx) { /* read spawn position */ },
    onUpdate(ctx, dt) {
      const player = { x: playerPos()[0], z: playerPos()[2] };
      brain.update(brainCtx, dt);           // patrol → chase → search
      if (pathEmpty || pathTimer <= 0) {
        path = deps.grid.findPath(state.position, goal);
      }
      followPath(state, brain.speed, dt);
      ctx.entity.setPosition([state.position.x, y, state.position.z]);
      if (distance(player, state.position) < 0.85) deps.onCaught(state.position);
    },
  });
}`,
  },
];
