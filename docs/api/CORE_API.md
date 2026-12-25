# NEXORA — Core API (Phase 2)

Status: implemented and covered by unit tests. Date: 2026-12-25.

Game creators import only from the SDK surface (`src/engine/index.ts`). Deep imports are for the editor/tooling layers.

---

## 1. Engine lifecycle

```ts
import { NexoraEngine } from '@/engine';

const engine = await NexoraEngine.create({
  config: { renderer: 'auto', fixedStep: 1 / 60, maxDelta: 0.25, pauseOnHidden: true },
  hooks: {
    onStart: () => {},
    onTick: (delta, steps, simTime, frame) => {},
    onPauseStateChange: (paused) => {},
    onDispose: () => {},
  },
  canvas: myCanvas, // optional; defaults to an offscreen canvas
});

engine.state;          // 'created' | 'running' | 'paused' | 'stopped' | 'disposed'
engine.start();
engine.pause();
engine.resume();
engine.stop();
engine.dispose();      // deterministic: services reversed, bus closed
```

Invalid transitions throw and emit `engine:error`. `pauseOnHidden: true` (default) pauses automatically when the document is hidden — required for mobile app lifecycle.

## 2. Events and logging

```ts
const off = engine.onEvent('engine:frame', ({ delta, simTime, frame }) => {});
off(); // safe unsubscribe

engine.logs.getRecent();         // structured entries (bounded buffer)
engine.logs.addSink((entry) => console.log(entry));
```

Event types: `engine:state`, `engine:error`, `engine:frame`.

## 3. Projects

```ts
await engine.listProjects();                     // ProjectIndexEntry[]
await engine.saveProject(entry, bundle);         // validates first; throws on invalid
await engine.loadProject(projectId);             // validates + checks format compatibility + migrates
await engine.deleteProject(projectId);
```

A `ProjectBundle` is `{ manifest, scenes }` — see `../architecture/PROJECT_AND_SCENE_FORMAT.md` for the full schema.

## 4. Scenes and entities

```ts
const scene = engine.createScene('Main');
const box = engine.addEntity(scene, 'Box');          // root entity
const wheel = engine.addEntity(scene, 'Wheel', box.id); // child

scene.data.entities[box.id].transform.position = [1, 2, 3];
scene.validate();   // { valid, errors } — cycles, dangling refs, schema
scene.removeEntity(box.id); // cascades to children
```

## 5. Renderer capabilities

```ts
const status = engine.renderer;
// { backend: 'webgl2' | 'webgpu' | 'none',
//   capabilities: { webgl2, webgpu, active, maxTextureSize, gpuDescription },
//   fallbackReason?: string }
```

Current honest status: WebGL 2 is the only implemented backend; WebGPU capability is detected and reported. `renderer: 'webgpu'` preference throws until that backend ships.

## 6. Lower-level building blocks (editor/tooling use)

```ts
import { Engine, EventBus, Logger, Time, ServiceRegistry,
         validateScene, validateManifest, validateProjectBundle,
         checkCompatibility, detectCapabilities,
         WebStorageAdapter, MemoryStorageAdapter } from '@/engine';
```

- `Engine.create(config?, hooks?, runner?)` — the core lifecycle (the facade wraps it); a custom `runner` replaces rAF for tests.
- `Time` — pure fixed-step accumulator (`tick(nowSeconds)` → `{ delta, steps, simTime, frame }`), `resetClock()` for pause boundaries.
- `EventBus<Events>` — typed pub/sub with isolated handler errors and `dispose()`.
- `ServiceRegistry` — named lazy services, reverse-order deterministic disposal.

## 7. Error handling conventions

- All engine methods throw `Error` with specific messages on contract violations (bad config, invalid transitions, failed validation).
- Runtime hook errors never crash the loop: they are caught, emitted as `engine:error`, and logged.
- Project load/save refuse invalid data rather than tolerating it (silent corruption is worse than a loud failure).
