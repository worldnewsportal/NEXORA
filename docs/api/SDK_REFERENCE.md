# SDK Reference (public exports from `@/engine`)

`src/engine/index.ts` re-exports the SDK. Import in TypeScript: `import { Scene, defineScript, createRapierWorld, ... } from '@/engine';`

## Core
- `Engine`, `createEngine`, `NexoraEngine`, `NexoraEngineOptions` (`hooks: { onTick, onFixedTick?, ... }`, `config`, `canvas?`), `EngineState`, `EngineConfig`, `EngineLogEntry`.
- `NexoraEngine` methods: `start()`, `pause()`, `resume()`, `dispose()`, `state`, `renderer`, `logs`, `recentLogs`, `saveProject(entry, bundle)`, `loadProject(id)`, `listProjects()`, `deleteProject(id)`, `createScene(name)`.
- Time: `Time`/fixed-step accumulator utilities; `EventBus`; `Logger`; `Vec3` helper type/ops.

## Scene, project, archive
- `Scene` (async-ready CRUD, `validate()`, `toJSON()`), `validateScene(sceneData)`, `createEntity`, `cloneEntity`.
- Types: `SceneData`, `SceneEntityData`, `TransformData`, `EntityComponent`, `MeshComponentData`, `MaterialData`, `PhysicsComponentData`, `ModelComponentData`, `ScriptComponentData`, `ComponentType`.
- `PROJECT_FORMAT_VERSION`, `validateProjectBundle`, `validateProjectManifest`, `checkCompatibility`, `migrateProject`, `ProjectStore` (`nexora:projects` + `nexora:project:<id>` localStorage).
- Archive: `buildProjectArchive(bundle, assets, now?)` → `Uint8Array`; `readProjectArchive(zip)` → `{ bundle, assets }`; `ARCHIVE_FORMAT = 'nexora.archive/1'`; limits `MAX_ARCHIVE_ENTRIES = 512`, `MAX_ARCHIVE_BYTES = 160 MB`.

## Rendering / quality
- `QUALITY_TIERS`, `TIER_SETTINGS`, `tierForDevice(maxTextureSize, webgpu, deviceMemoryGB)`, `resolveTierSettings(tier, overrides?)`, `QualityTier`, `TierSettings`, `PartialTierOverrides`.
- `detectCapabilities()`, `createRendererAdapter(mode)` (`webgl2`; WebGPU detected only), `WebGLRendererAdapter`.

## Input
- `InputManager`, `DEFAULT_INPUT_BINDINGS`, `ActionBinding`, `InputSnapshot`; `setVirtualAxis`, `pressVirtual`, `releaseVirtual`, `isDown`, `wasPressed`, `axis`, `look`, `pollGamepad`, `attach(target)`, `endFrame`, `reset`.

## Audio
- `AudioSystem`, `AudioSystemOptions`, `ToneOptions`, `AudioBus`; `unlock`, `suspend`, `resume`, `setVolume`, `setMuted`, `playTone`, `playBuffer`, `setListenerPosition`, `status`.

## Physics (Rapier 3D WASM)
- `createRapierWorld(gravity?)`, `loadRapier()`, `PhysicsWorld` interface: `addBody`, `removeBody`, `hasBody`, `getTransform`, `setTranslation`, `setLinearVelocity`, `getLinearVelocity`, `applyImpulse`, `step`, `raycast`, `onCollision`, `dispose`.
- Body spec: `{ id, type: 'static'|'dynamic'|'kinematic', collider: 'box'|'sphere'|'capsule', position: [x,y,z], rotation?, halfExtents?, radius?, halfHeight?, friction?, restitution?, sensor? }`.

## Navigation & AI
- `NavigationGrid(cols, rows, cellSize, options?)`: `findPath`, `nearestWalkable`, `worldToCell`, `cellToWorld`, `isBlocked`; path result `{ points, expanded, reached }`.
- `StateMachine`, `createSentryBrain(config?)`, `DEFAULT_SENTRY_CONFIG`.

## Scripting
- `defineScript(definition)`, `ScriptSystem`, `NexoraScript`, `ScriptContext`, `ScriptEntityHandle`, `ScriptPhysicsApi`, `ScriptUiApi`; context members `entity, input, audio, physics, ui, elapsed, isFirstUpdate, log, after`.
- Sample scripts: `createPlayerScript()`, `createSentryScript(deps)`, `SCRIPT_LIBRARY` in `src/samples/scripts.ts`.

## Assets & animation
- `MemoryAssetStore`, `IndexedDbAssetStore`, `importAssetFile(input, store, existing?, now?)`, `assetMeta`, `hashBytes`, `kindForFile`, `MAX_ASSET_BYTES`.
- `validateModelBytes(name, data)`, `parseModel(name, data)` → `{ object, animations, stats }`, `disposeModel`, `fitModelToSize(object, size?)`.
- `AnimationController(root, clips)`: `list`, `play`, `pause`, `resume`, `stop`, `setSpeed`, `update`, `dispose`.

## Platform
- `platform/platform.ts`: runtime/browser capability helpers (see file for exact exports).

## Runtime modules (app layer, not in `@/engine`)
- `src/runtime/templates.ts`: `TEMPLATES`, `createSceneForTemplate(id, name?)`, `createManifest`, `createBundle`, `newProjectId`.
- `src/runtime/PlaySession.ts`: `PlaySession` (`start`, `pause`, `resume`, `restart`, `dispose`, `getHud()`, `getReport()`, `setQuality`), `PlaySessionOptions`.
- `src/editor/viewport.ts`: `ViewportRenderer` (`sync`, `frame`, `setTransformMode`, `setQuality`, `focusSelected`, `resetCamera`, `getStats`, `dispose`).
