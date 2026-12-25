import type {
  Collider,
  EventQueue,
  RigidBody,
  World,
} from '@dimforge/rapier3d-compat';

export type PhysicsBodyType = 'static' | 'dynamic' | 'kinematic';
export type PhysicsCollider = 'box' | 'sphere' | 'capsule';

export interface PhysicsBodyDesc {
  id: string;
  type: PhysicsBodyType;
  collider: PhysicsCollider;
  /** Box half extents. */
  halfExtents?: [number, number, number];
  /** Sphere/capsule radius. */
  radius?: number;
  /** Capsule half height (cylindrical part). */
  halfHeight?: number;
  position: [number, number, number];
  rotation?: [number, number, number, number];
  friction?: number;
  restitution?: number;
  /** Sensor colliders report overlaps but do not block movement. */
  sensor?: boolean;
}

export interface PhysicsTransform {
  position: [number, number, number];
  rotation: [number, number, number, number];
}

export interface RaycastHit {
  bodyId: string | null;
  distance: number;
  point: [number, number, number];
}

export interface CollisionEvent {
  a: string | null;
  b: string | null;
  started: boolean;
}

export interface PhysicsWorld {
  readonly ready: boolean;
  addBody(desc: PhysicsBodyDesc): void;
  removeBody(id: string): void;
  hasBody(id: string): boolean;
  getTransform(id: string): PhysicsTransform | null;
  setTranslation(id: string, position: [number, number, number]): void;
  setLinearVelocity(id: string, velocity: [number, number, number]): void;
  getLinearVelocity(id: string): [number, number, number];
  applyImpulse(id: string, impulse: [number, number, number]): void;
  step(dt: number): void;
  raycast(origin: [number, number, number], dir: [number, number, number], maxDistance: number, excludeId?: string): RaycastHit | null;
  onCollision(handler: (event: CollisionEvent) => void): () => void;
  dispose(): void;
}

type RapierModule = typeof import('@dimforge/rapier3d-compat');

let rapierPromise: Promise<RapierModule> | null = null;

/** Lazily load + initialize the Rapier WASM module (inlined base64 in -compat). */
export async function loadRapier(): Promise<RapierModule> {
  if (!rapierPromise) {
    rapierPromise = import('@dimforge/rapier3d-compat').then(async (mod) => {
      const R = ((mod as unknown as { default?: RapierModule }).default ?? mod) as RapierModule;
      await R.init();
      return R;
    });
  }
  return rapierPromise;
}

interface BodyRecord {
  body: RigidBody;
  collider: Collider;
}

/**
 * Rapier 3D physics adapter (Phase 6). Core gameplay code depends only on
 * PhysicsWorld; swapping engines only requires another adapter.
 */
export class RapierPhysicsWorld implements PhysicsWorld {
  private R: RapierModule | null = null;
  private world: World | null = null;
  private queue: EventQueue | null = null;
  private bodies = new Map<string, BodyRecord>();
  private colliderToId = new Map<number, string>();
  private handlers = new Set<(event: CollisionEvent) => void>();
  private _ready = false;
  private gravity: [number, number, number];

  constructor(gravity: [number, number, number] = [0, -19.6, 0]) {
    this.gravity = gravity;
  }

  get ready(): boolean {
    return this._ready;
  }

  async init(): Promise<void> {
    if (this._ready) return;
    this.R = await loadRapier();
    this.world = new this.R.World({ x: this.gravity[0], y: this.gravity[1], z: this.gravity[2] });
    this.queue = new this.R.EventQueue(true);
    this._ready = true;
  }

  addBody(desc: PhysicsBodyDesc): void {
    if (!this.R || !this.world || !this.queue) throw new Error('PhysicsWorld not initialized');
    if (this.bodies.has(desc.id)) return;
    const R = this.R;
    let bodyDesc: import('@dimforge/rapier3d-compat').RigidBodyDesc;
    if (desc.type === 'static') bodyDesc = R.RigidBodyDesc.fixed();
    else if (desc.type === 'kinematic') bodyDesc = R.RigidBodyDesc.kinematicPositionBased();
    else bodyDesc = R.RigidBodyDesc.dynamic();
    bodyDesc.setTranslation(desc.position[0], desc.position[1], desc.position[2]);
    if (desc.rotation) bodyDesc.setRotation({ x: desc.rotation[0], y: desc.rotation[1], z: desc.rotation[2], w: desc.rotation[3] });
    const body = this.world.createRigidBody(bodyDesc);

    let colDesc: import('@dimforge/rapier3d-compat').ColliderDesc;
    if (desc.collider === 'sphere') {
      colDesc = R.ColliderDesc.ball(desc.radius ?? 0.5);
    } else if (desc.collider === 'capsule') {
      colDesc = R.ColliderDesc.capsule(desc.halfHeight ?? 0.5, desc.radius ?? 0.3);
    } else {
      const he = desc.halfExtents ?? [0.5, 0.5, 0.5];
      colDesc = R.ColliderDesc.cuboid(he[0], he[1], he[2]);
    }
    colDesc.setFriction(desc.friction ?? 0.7).setRestitution(desc.restitution ?? 0.1);
    if (desc.sensor) {
      colDesc.setSensor(true);
      colDesc.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    }
    const collider = this.world.createCollider(colDesc, body);
    this.bodies.set(desc.id, { body, collider });
    this.colliderToId.set(collider.handle, desc.id);
  }

  removeBody(id: string): void {
    const rec = this.bodies.get(id);
    if (!rec || !this.world) return;
    this.colliderToId.delete(rec.collider.handle);
    this.world.removeRigidBody(rec.body);
    this.bodies.delete(id);
  }

  hasBody(id: string): boolean {
    return this.bodies.has(id);
  }

  getTransform(id: string): PhysicsTransform | null {
    const rec = this.bodies.get(id);
    if (!rec) return null;
    const t = rec.body.translation();
    const r = rec.body.rotation();
    return { position: [t.x, t.y, t.z], rotation: [r.x, r.y, r.z, r.w] };
  }

  setTranslation(id: string, position: [number, number, number]): void {
    const rec = this.bodies.get(id);
    rec?.body.setTranslation({ x: position[0], y: position[1], z: position[2] }, true);
  }

  setLinearVelocity(id: string, velocity: [number, number, number]): void {
    this.bodies.get(id)?.body.setLinvel({ x: velocity[0], y: velocity[1], z: velocity[2] }, true);
  }

  getLinearVelocity(id: string): [number, number, number] {
    const v = this.bodies.get(id)?.body.linvel();
    return v ? [v.x, v.y, v.z] : [0, 0, 0];
  }

  applyImpulse(id: string, impulse: [number, number, number]): void {
    this.bodies.get(id)?.body.applyImpulse({ x: impulse[0], y: impulse[1], z: impulse[2] }, true);
  }

  step(dt: number): void {
    if (!this.world || !this.queue) return;
    this.world.timestep = dt;
    this.world.step(this.queue);
    if (this.handlers.size > 0) {
      this.queue.drainCollisionEvents((h1, h2, started) => {
        const event: CollisionEvent = { a: this.colliderToId.get(h1) ?? null, b: this.colliderToId.get(h2) ?? null, started };
        for (const h of this.handlers) h(event);
      });
    }
  }

  raycast(
    origin: [number, number, number],
    dir: [number, number, number],
    maxDistance: number,
    excludeId?: string,
  ): RaycastHit | null {
    if (!this.world || !this.R) return null;
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const ray = new this.R.Ray({ x: origin[0], y: origin[1], z: origin[2] }, { x: dir[0] / len, y: dir[1] / len, z: dir[2] / len });
    const exclude = excludeId ? this.bodies.get(excludeId) : undefined;
    const hit = this.world.castRay(ray, maxDistance, true, undefined, undefined, exclude?.collider, exclude?.body);
    if (!hit) return null;
    const distance = hit.timeOfImpact;
    return {
      bodyId: this.colliderToId.get(hit.collider.handle) ?? null,
      distance,
      point: [origin[0] + (dir[0] / len) * distance, origin[1] + (dir[1] / len) * distance, origin[2] + (dir[2] / len) * distance],
    };
  }

  onCollision(handler: (event: CollisionEvent) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  dispose(): void {
    this.handlers.clear();
    this.bodies.clear();
    this.colliderToId.clear();
    try {
      this.queue?.free();
      this.world?.free();
    } catch {
      /* ignore double-free */
    }
    this.queue = null;
    this.world = null;
    this._ready = false;
  }
}

export async function createRapierWorld(gravity: [number, number, number] = [0, -19.6, 0]): Promise<RapierPhysicsWorld> {
  const world = new RapierPhysicsWorld(gravity);
  await world.init();
  return world;
}
