# Physics (Phase 6)

Status: implemented with **Rapier 3D** (`@dimforge/rapier3d-compat` 0.14.0, WASM inlined/base64 in compat package), lazy-loaded via dynamic `import()` on entering Play or calling `createRapierWorld()`. **Unit-tested in Node** (gravity settle, resting height, raycast, sensor collision event, impulse, body removal). **NOT tested on-device**.

## `PhysicsWorld` interface & adapter (`src/engine/physics/physicsWorld.ts`)

- `addBody({id,type:'static'|'dynamic'|'kinematic',collider:'box'|'sphere'|'capsule', halfExtents?/radius?/halfHeight?, position, rotation?, friction?, restitution?, sensor?})`
- `removeBody(id)`, `hasBody(id)`, `getTransform(id)` → `{position, rotation quaternion}`, `setTranslation`, `setLinearVelocity`, `getLinearVelocity`, `applyImpulse`, `step(dt)`, `raycast(origin,dir,maxDistance,excludeId?)`, `onCollision(handler)` (returns unsubscribe), `dispose()`.
- Static bodies use fixed rigid bodies; kinematic uses position-based kinematic bodies (script/runtime must drive them; no built-in kinematic controller beyond setTranslation/setLinearVelocity where valid).
- Colliders: box (cuboid half-extents), sphere (ball radius), capsule (half-height + radius); friction/restitution set per collider. Sensors report overlaps without blocking. Collision events require `sensor: true` to be enabled on at least one collider in this adapter (non-sensor colliders do not set ActiveEvents).
- `loadRapier()` memoizes dynamic import + `R.init()`; `createRapierWorld(gravity=[0,-19.6,0])` returns initialized world.
- Events drained via `EventQueue.drainCollisionEvents` during `step`; collider handles mapped back to body ids.

## Determinism & stepping

- Fixed step 1/60 s in Play mode; accumulator capped at 5 substeps per frame, remainder dropped if exceeded. Gravity `[0,-19.6,0]` in Play arena runtime.
- Rapier itself is deterministic per build/platform but cross-platform bit-exact determinism is **not claimed**.

## Scene integration (`PhysicsComponentData`)

Entity `physics` component: `{bodyType, collider, size?, friction?, restitution?, sensor?}`. Editor Inspector edits these; `addPhysicsComponent` defaults `dynamic/box/0.55/0.7/0.1/not sensor`.
Play mode binds each enabled physics entity to a Rapier body: box half-extents `size × max(0.2, |scale|)` per axis; sphere/capsule radius `size × max(0.2, max|scale|)`, capsule half-height `size × max(0.2, |scale.y|)`. Non-static bodies get their mesh root synced from the physics transform each frame. Static arena ground/walls and dynamic crates come from scene data; coins/player/sentry are runtime constructs.

## Known gaps
No joints/constraints, no character controller capsule (player is a dynamic sphere with velocity control), no CCD tuning, no collision layers/masks, no triggers beyond collision events, no soft bodies/vehicles; bullets not supported; scene physics is single-world per Play session.
