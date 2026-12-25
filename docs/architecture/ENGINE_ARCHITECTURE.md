# NEXORA — Engine Architecture

Status: Phase 2 implementation document. Reflects the code as built and tested on 2026-12-25.

---

## 1. Scope

Describes the implemented engine core architecture: module boundaries, lifecycle, frame loop, renderer abstraction, scene/project systems, and platform strategy. Companion docs: `PROJECT_AND_SCENE_FORMAT.md`, `../api/CORE_API.md`.

## 2. Module map (as implemented)

```mermaid
flowchart TD
    SDK[src/engine/index.ts — public SDK surface] --> API[NexoraEngine — facade]
    API --> CORE[core/ — Engine, Time, EventBus, Logger, ServiceRegistry, config, state]
    API --> RENDER[render/ — rendererAdapter, webglAdapter, quality]
    API --> SCENE[scene/ — sceneData, sceneValidate, Scene]
    API --> PROJECT[project/ — projectFormat, projectMigrate, projectStore]
    CORE -->|types only| RENDER
    RENDER -->|three.js| THREE[three]
    SCENE -->|three.js math| THREE
```

Folder responsibilities:

| Folder | Purpose | Depends on |
|---|---|---|
| `src/engine/core/` | Lifecycle, frame scheduler, time, events, logging, DI registry, config validation | nothing internal |
| `src/engine/render/` | Renderer adapter interface, WebGL 2 adapter (Three.js), quality tiers, capability detection | core (types) |
| `src/engine/scene/` | Scene data model, validation, runtime `Scene` wrapper | core (ids) |
| `src/engine/project/` | Manifest format, validation, migrations, storage adapters | core, scene, render (types) |
| `src/engine/NexoraEngine.ts` | Public facade: create/start/pause/resume/dispose, project load/save, scene creation | all above |
| `src/engine/index.ts` | SDK export surface (the only import path game code should use) | all above |

Dependency direction is strictly downward; there are no circular imports (verified by typecheck and by import review).

## 3. Engine core

### 3.1 Lifecycle

`Engine` is an explicit state machine: `created → running ⇄ paused → stopped → disposed`. Invalid transitions throw and emit `engine:error`. There is no global singleton — `Engine.create()` returns an independent instance; the only shared root logger is a documented convenience (`Log.root_`).

```mermaid
stateDiagram-v2
    [*] --> created
    created --> running: start()
    running --> paused: pause() / document hidden
    paused --> running: resume() / document visible
    running --> stopped: stop()
    stopped --> running: start()
    running --> disposed: dispose()
    paused --> disposed: dispose()
    stopped --> disposed: dispose()
```

### 3.2 Frame scheduler

One `requestAnimationFrame` loop owned by the engine. Each frame: wall-clock delta → clamp to `maxDelta` → fixed-step accumulator (default 1/60 s) → `onTick(delta, steps, simTime, frame)` hook → `engine:frame` event. Steps per frame are capped (240) to avoid spiral-of-death. Pause/resume calls `resetClock()` so no catch-up spike occurs. `Time` is a pure class, unit-tested without DOM.

### 3.3 Events, logging, errors

- `EventBus<Events>` — typed publish/subscribe; handler exceptions are isolated and reported; `dispose()` stops delivery and rejects new subscriptions.
- `Logger` — structured entries (level, scope, message, time, data), bounded ring buffer (500) for editor display, pluggable sinks.
- Central error reporting: tick-hook and event-handler exceptions surface as `engine:error` events plus structured log entries; the loop continues.

### 3.4 Services

`ServiceRegistry`: named lazy factories with deterministic reverse-order disposal. Registered today: `renderer`. Not a global — the engine instance owns it.

## 4. Renderer adapter

- `IRendererAdapter` — stable interface: `init/render/resize/pause/resume/dispose`, exposing `RendererCapabilities`.
- `detectCapabilities(canvas)` — real capability detection: creates a WebGL 2 context, reads `MAX_TEXTURE_SIZE`, probes `navigator.gpu` (requesting an adapter for a GPU description). No user-agent sniffing.
- `createRendererAdapter(preference, canvas)` — resolves the backend. Current honest status: **WebGL 2 is the only implemented backend.** WebGPU is detected and reported; the WebGPU adapter is planned, and until then `auto` logs that it falls back to WebGL 2. `preference: 'webgpu'` throws rather than pretending.
- `WebGLRendererAdapter` — Three.js `WebGLRenderer` wrapper: deterministic disposal (traverses scene, disposes geometries/materials, disposes renderer), `webglcontextlost/restored` listeners (rendering skips while context is lost; Three.js reinitializes on restore).
- `quality.ts` — the four tiers (low/balanced/high/experimental) with initial settings and a `tierForDevice()` heuristic (texture size, `navigator.deviceMemory`). Hypotheses pending benchmark data.

## 5. Scene system

- Data model (`sceneData.ts`): serializable `SceneData` — entities with stable IDs, quaternion transforms, parent/children links, enabled state, versioned components. IDs are prefixed, time+counter+random based, format-validated.
- Validation (`sceneValidate.ts`): schema checks, dangling parent/child references, cycle detection (DFS), rootOrder consistency, children/parent symmetry, per-component type/version/data checks.
- Runtime (`scene.ts`): `Scene` wraps `SceneData`, mutates through explicit methods (`addEntity`, `removeEntity` cascades), owns a `THREE.Group` root for later rendering sync. Serialization always reads the data layer, never Three objects.

## 6. Project system

- `ProjectManifest` (format version 1): kind, formatVersion, engine compatibility range, projectId, name, startup scene, scene list, asset registry, input map, quality tier, physics settings, settings bag. Unknown keys from newer formats are preserved (`extra`), never silently discarded.
- Validation: full structural validation of manifest and bundle (scene cross-references, duplicate IDs, input sources, quality tiers, physics shape).
- Migrations: `migrateDocument` with a step table (v1 → current; none needed yet) and `checkCompatibility` which refuses formats newer than the engine, migrating older ones forward.
- Storage: `StorageAdapter` interface with `WebStorageAdapter` (localStorage) and `MemoryStorageAdapter` (tests); `ProjectStore` maintains a project index and per-project JSON bundles. Platform shells (Capacitor) will implement the same interface with native storage.

## 7. Cross-platform constraints — current status

| Requirement | Status |
|---|---|
| No large per-frame allocations in hot paths | Done in `Time` (scalar state, no per-frame objects); scene sync is Phase 3+ and will reuse scratch objects |
| Deterministic GPU disposal | Done in `WebGLRendererAdapter.dispose()` |
| Context loss / recovery | Listeners in place; full recovery flow (UI + re-upload of GPU resources) is later-phase work |
| Editor modules out of runtime bundle | Enforced structurally (engine has zero editor imports); will be verified by build analysis in Phase 7 |
| Lazy-loading optional modules | Renderer adapter dynamically imported; physics will be lazy when added (Phase 6) |
| Android/iOS shell adapters | Not yet implemented (Phase 4 per roadmap) |

## 8. Known limitations

1. WebGPU backend is detected but not implemented — WebGL 2 only (documented, intentional).
2. `Scene` does not yet sync entity transforms into the Three scene graph (editor wiring is Phase 3).
3. Asset system is metadata-only (registry in manifest); binary import/preview arrives with Phase 5.
4. Input and audio systems are format placeholders (input map in manifest) — runtime systems come with editor phases.
5. Storage is localStorage for now — size-limited; IndexedDB/Capacitor Filesystem adapters come with the editor phases.

## 9. Next steps (Prompt 03 input)

1. Editor UI foundation: project list/create/open, scene hierarchy, touch inspector for transforms/components.
2. Wire `Scene` → Three scene-graph sync so edits render live in play mode.
3. IndexedDB storage adapter (browser) behind the same `StorageAdapter` interface.
4. Begin the touch-first UX requirements (48 dp targets, undo/redo, safe areas) from `REQUIREMENTS.md` §7.
