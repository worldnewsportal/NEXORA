# NEXORA Scripting SDK (Phase 7)

Authoring language: **TypeScript only**. Game logic is written as TypeScript modules importing from `@/engine` (`defineScript`, `NexoraScript`, `ScriptContext`). Scripts are compiled by Vite at build time and bundled. There is no custom NEXORA script language, no runtime `eval`/`new Function`, and no execution of JavaScript shipped inside project files.

## Lifecycle

```ts
import { defineScript, type NexoraScript } from '@/engine';

export const MyScript: NexoraScript = defineScript({
  name: 'MyScript',
  onCreate(ctx) {},        // once when attached
  onStart(ctx) {},         // once when ScriptSystem.start() is called
  onUpdate(ctx, dt) {},    // per rendered frame (PlaySession.tick)
  onFixedUpdate(ctx, dt) {}, // per fixed 1/60 s step (PlaySession.fixedStep)
  onCollision(ctx, otherEntityId, started) {}, // dispatchCollision()
  onDestroy(ctx) {},       // when ScriptSystem.destroy() is called
});
```

`ScriptSystem` (`src/engine/script/scriptSystem.ts`):
- `attach(entityId, script, ctx)` — registers and invokes `onCreate` immediately.
- `start()`, `update(dt)`, `fixedUpdate(dt)`, `dispatchCollision(aId, bId, started)`, `destroy()`.
- Context is a `Proxy` providing `elapsed` (script system simulated time) and `isFirstUpdate` (true only for the first `fixedUpdate`). Timers via `ctx.after(seconds, cb)` are advanced in `update` and cleared on `destroy`.
- **Error isolation**: every hook invocation is wrapped; errors are recorded in `errors[]` (capped 100) and counted in `metrics.errors`. After **5 errors** a script is disabled (an extra error entry is recorded) while other scripts and the engine continue. Logs go through `ctx.log`.
- `metrics` — calls count, updateMs/fixedUpdateMs measured with an injectable clock (default `performance.now`), errors count.
- `scriptNames` lists attached scripts.

## Script context (narrow capability surface)

| Member | Purpose |
|---|---|
| `entity: ScriptEntityHandle` | `id, name, getPosition(): [x,y,z], setPosition(p), translate(dx,dy,dz), setVelocity(v), getVelocity(), applyImpulse(i), setRotationY(rad)` |
| `input: InputManager` | same input API used by engine (`axis()`, `isDown`, `wasPressed`, `look()`) |
| `audio: AudioSystem` | `playTone`, `playBuffer`, etc. |
| `physics: ScriptPhysicsApi` | `raycast(origin, dir, maxDistance, excludeSelf=true)` → `{bodyId, distance, point} | null` |
| `ui: ScriptUiApi` | `emit(type, payload?)` for HUD/game events (rendered by game overlay code) |
| `elapsed` | simulated seconds (read-only via proxy) |
| `isFirstUpdate` | first fixed step flag |
| `log(msg)` | routed through deps.log |
| `after(seconds, cb)` | one-shot timer (advances with `update`, cleared on destroy, exceptions captured) |

Only explicit deps passed to `createContext` are visible; no engine internals, DOM, storage, network or globals are injected. Note: a malicious TypeScript *script author* is a developer with app build access; the security boundary is that **projects/downloaded content cannot inject scripts**.

## Included game scripts (`src/samples/scripts.ts`)

- `createPlayerScript()` — axis movement with acceleration, sprint, jump on grounded raycast + cooldown, facing, out-of-bounds recovery (see GAMEPLAY_SYSTEMS.md).
- `createSentryScript({grid, waypoints, getPlayerPosition, onCaught, onState?})` — patrol/chase/search brain driven by `createSentryBrain`, A* repath with refresh intervals, waypoint following, capture radius; reports state changes.
- `SCRIPT_LIBRARY` — read-only source/description strings displayed in the editor Scripts panel for reference.

## Example

```ts
export const Spin = defineScript({
  name: 'Spin',
  onFixedUpdate(ctx, dt) {
    const p = ctx.entity.getPosition();
    ctx.entity.translate(0, dt * 0.5, 0);
    if (p[1] > 5) ctx.entity.setPosition([p[0], 0, p[2]]);
  },
});
```

## Limitations
- No visual script editor / no script component authoring from the editor UI yet; scripts are compiled into the app bundle. Adding new scripts requires editing TS and rebuilding.
- No cross-script messaging API beyond `ui.emit` and direct closures; timers only in `update`; no async/await awaiting in hooks.
- PlaySession calls scripts with entity handles it constructs (player/sentry); scene-attached script components are validated/stored in data (`script` component type) but not auto-instantiated yet.
- `ctx.ui.emit` in PlaySession currently only logs `jump`.
